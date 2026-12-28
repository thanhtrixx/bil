#!/usr/bin/env node
/**
 * Generate, verify, or query SYMBOL_CATALOG.md of exported TypeScript symbols across workspace packages.
 * Usage: node scripts/gen-catalog.ts [--check] [--strict-jsdoc] [--find <terms...>] [--pkg <name>] [--out <path>] [roots...]
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import * as ts from 'typescript/ast';
import {
  collectFiles,
  collectNamedExportsFromIndex,
  getLineNumber,
  getNamedExportNames,
  getNodeModifiers,
  PACKAGE_ENTRY_POINTS,
  parseTsFile,
  toPosixRel,
} from '#ast-utils';

type SfCache = Map<string, ts.SourceFile>;
type PkgMap = Map<string, Set<string>>;
type NameSet = Set<string>;
type TypeLikeDecl = ts.InterfaceDeclaration | ts.TypeAliasDeclaration | ts.EnumDeclaration;

const K = ts.SyntaxKind;
const DEFAULT_ROOTS = [
  'packages/shared/src',
  'packages/game-core/src',
  'packages/game-uno/src',
  'packages/game-bau-cua/src',
  'packages/game-lo-to/src',
  'packages/game-tien-len/src',
  'packages/game-xi-dach/src',
  'packages/engine/src',
  'packages/audio/src',
  'packages/scene-3d/src',
  'packages/ui/src',
  'apps/web/src',
  'apps/worker/src',
];
const MAX_RHS = 80;
const MAX_DOC = 160;
const MAX_PREVIEW = 10;
const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.git',
  '__tests__',
  '__mocks__',
]);
const VALID_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts']);
const IGNORED_FILES = [/\.d\.[cm]?ts$/, /\.(test|spec)\.[cm]?tsx?$/, /\.stories\.[cm]?tsx?$/];
const IGNORED_REL = new Set([
  'packages/engine/src/maps/vietnam.ts',
  'packages/engine/src/maps/international.ts',
  'packages/engine/src/maps/cards.ts',
]);

interface CliOptions {
  roots: string[];
  output: string;
  check: boolean;
  strictJsdoc: boolean;
  findMode: boolean;
  findTerms: string[];
  pkgFilter: string | null;
}

interface MissingJsDoc {
  fileRel: string;
  entry: string;
}

interface CatalogResult {
  content: string;
  symbolCount: number;
  fileCount: number;
  missingJsDoc: MissingJsDoc[];
}

function readFlagValue(
  argv: string[],
  i: number,
  arg: string,
  prefix: string,
): { value: string; step: number } {
  if (arg.startsWith(`${prefix}=`)) return { value: arg.slice(prefix.length + 1), step: 0 };
  const next = argv[i + 1];
  if (!next) throw new Error(`Missing value for ${arg}`);
  return { value: next, step: 1 };
}

function applyValueFlag(argv: string[], i: number, opts: CliOptions): number | null {
  const arg = argv[i]!;
  if (arg === '--pkg' || arg.startsWith('--pkg=')) {
    const parsed = readFlagValue(argv, i, arg, '--pkg');
    opts.pkgFilter = parsed.value;
    return parsed.step;
  }
  if (arg === '--out' || arg === '-o' || arg.startsWith('--out=')) {
    const parsed = readFlagValue(argv, i, arg, '--out');
    opts.output = parsed.value;
    return parsed.step;
  }
  return null;
}

function applyCliArg(argv: string[], i: number, opts: CliOptions): number {
  const valStep = applyValueFlag(argv, i, opts);
  if (valStep !== null) return valStep;
  const arg = argv[i]!;
  if (arg === '--check' || arg === '-c') opts.check = true;
  else if (arg === '--strict-jsdoc') opts.strictJsdoc = true;
  else if (arg === '--find' || arg === '-f') opts.findMode = true;
  else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
  else if (opts.findMode) opts.findTerms.push(arg);
  else opts.roots.push(arg);
  return 0;
}

function parseCliArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    roots: [],
    output: 'SYMBOL_CATALOG.md',
    check: false,
    strictJsdoc: false,
    findMode: false,
    findTerms: [],
    pkgFilter: null,
  };
  for (let i = 0; i < argv.length; i++) i += applyCliArg(argv, i, opts);
  if (opts.roots.length === 0) opts.roots = DEFAULT_ROOTS;
  return opts;
}

function collectSourceFiles(roots: string[]): string[] {
  return collectFiles(roots, {
    extensions: VALID_EXTS,
    skipDir: (d) => IGNORED_DIRS.has(d) || d.startsWith('_') || d.startsWith('.'),
    includeFile: (abs, name) =>
      !name.startsWith('_') &&
      !name.startsWith('.') &&
      !IGNORED_FILES.some((p) => p.test(name)) &&
      !IGNORED_REL.has(toPosixRel(abs)),
  });
}

const hasMod = (node: ts.Node, kind: ts.SyntaxKind): boolean =>
  Boolean(getNodeModifiers(node)?.some((m) => m.kind === kind));
const modText = (node: ts.Node, kind: ts.SyntaxKind, label: string): string =>
  hasMod(node, kind) ? `${label} ` : '';
const clean = (t: string): string => t.replace(/\s+/g, ' ').trim();
const trunc = (t: string, max: number): string =>
  t.length <= max ? t : `${t.slice(0, max - 3).trimEnd()}...`;
const fmtTypeParams = (sf: ts.SourceFile, tps?: ts.NodeArray<ts.TypeParameterDeclaration>) =>
  tps?.length ? `<${tps.map((tp) => clean(tp.getText(sf))).join(', ')}>` : '';
const fmtParams = (sf: ts.SourceFile, params: ts.NodeArray<ts.ParameterDeclaration>) =>
  params.map((p) => clean(p.getText(sf))).join(', ');
const fmtRet = (sf: ts.SourceFile, t?: ts.TypeNode) => (t ? `: ${clean(t.getText(sf))}` : '');
const fmtHeritage = (sf: ts.SourceFile, cs?: ts.NodeArray<ts.HeritageClause>) =>
  cs ? ` ${cs.map((c) => clean(c.getText(sf))).join(' ')}` : '';
const isIndexFile = (p: string): boolean => {
  const b = path.basename(p);
  return b === 'index.ts' || b === 'index.tsx';
};

function findLastJsDoc(sf: ts.SourceFile, node: ts.Node): string | undefined {
  const ranges = ts.getLeadingCommentRanges(sf.text, node.getFullStart()) ?? [];
  for (let i = ranges.length - 1; i >= 0; i--) {
    const r = ranges[i]!;
    if (r.kind !== K.MultiLineCommentTrivia) continue;
    const raw = sf.text.slice(r.pos, r.end);
    if (raw.startsWith('/**') && !raw.startsWith('/***')) return raw;
  }
  return undefined;
}

function extractJsDoc(sf: ts.SourceFile, node: ts.Node): string | null {
  const raw = findLastJsDoc(sf, node);
  if (!raw) return null;
  const first = raw
    .slice(3, -2)
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\*\s?/, '').trim())
    .find((l) => l.length > 0);
  if (!first) return null;
  if (first.startsWith('@description ')) return trunc(clean(first.slice(13)), MAX_DOC);
  return first.startsWith('@') ? null : trunc(clean(first), MAX_DOC);
}

function fmtEntry(sf: ts.SourceFile, node: ts.Node, sig: string, indent = ''): string {
  return `${indent}- \`${sig}\` (L${getLineNumber(sf, node)}) — ${extractJsDoc(sf, node) ?? '(no JSDoc)'}`;
}

function matchesTarget(name: string | undefined, targets?: NameSet): boolean {
  if (name?.startsWith('_')) return false;
  return !targets || (Boolean(name) && targets.has(name!));
}

function formatVarSig(
  sf: ts.SourceFile,
  d: ts.VariableDeclaration,
  fn?: ts.ArrowFunction | ts.FunctionExpression,
): string {
  const name = d.name.getText(sf);
  if (d.type) return `export const ${name}: ${trunc(clean(d.type.getText(sf)), MAX_RHS)}`;
  if (fn) {
    const asyncPart = modText(fn, K.AsyncKeyword, 'async');
    const tps = fmtTypeParams(sf, fn.typeParameters);
    return `export const ${name} = ${asyncPart}${tps}(${fmtParams(sf, fn.parameters)})${fmtRet(sf, fn.type)} => ...`;
  }
  return d.initializer
    ? `export const ${name} = ${trunc(clean(d.initializer.getText(sf)), MAX_RHS)}`
    : `export const ${name}`;
}

function publicMemberName(sf: ts.SourceFile, name?: ts.PropertyName): string | null {
  if (!name || ts.isPrivateIdentifier(name)) return null;
  const text = name.getText(sf);
  return text.startsWith('_') ? null : text;
}

function formatMethod(sf: ts.SourceFile, m: ts.MethodDeclaration, ov: NameSet): string | null {
  const name = publicMemberName(sf, m.name);
  if (!name || (m.body && ov.has(name))) return null;
  const mods = `${modText(m, K.StaticKeyword, 'static')}${modText(m, K.AsyncKeyword, 'async')}`;
  const opt = m.postfixToken?.kind === K.QuestionToken ? '?' : '';
  const sig = `${mods}${name}${opt}${fmtTypeParams(sf, m.typeParameters)}(${fmtParams(sf, m.parameters)})${fmtRet(sf, m.type)}`;
  return fmtEntry(sf, m, sig, '  ');
}

function formatMember(sf: ts.SourceFile, m: ts.ClassElement, ov: NameSet): string | null {
  if (hasMod(m, K.PrivateKeyword) || hasMod(m, K.ProtectedKeyword)) return null;
  if (ts.isConstructorDeclaration(m))
    return fmtEntry(sf, m, `constructor(${fmtParams(sf, m.parameters)})`, '  ');
  if (ts.isMethodDeclaration(m)) return formatMethod(sf, m, ov);
  if (ts.isGetAccessorDeclaration(m)) {
    const name = publicMemberName(sf, m.name);
    if (!name) return null;
    return fmtEntry(
      sf,
      m,
      `${modText(m, K.StaticKeyword, 'static')}get ${name}()${fmtRet(sf, m.type)}`,
      '  ',
    );
  }
  return null;
}

function collectClass(sf: ts.SourceFile, stmt: ts.ClassDeclaration, targets?: NameSet): string[] {
  if (!matchesTarget(stmt.name?.getText(sf), targets)) return [];
  const ov: NameSet = new Set();
  for (const m of stmt.members) {
    if (ts.isMethodDeclaration(m) && !m.body && m.name) ov.add(m.name.getText(sf));
  }
  const mods = `${modText(stmt, K.DefaultKeyword, 'default')}${modText(stmt, K.AbstractKeyword, 'abstract')}`;
  const name = stmt.name?.getText(sf) ?? 'default';
  const hdr = `export ${mods}class ${name}${fmtTypeParams(sf, stmt.typeParameters)}${fmtHeritage(sf, stmt.heritageClauses)}`;
  const members = stmt.members
    .map((m) => formatMember(sf, m, ov))
    .filter((e): e is string => e !== null);
  return [fmtEntry(sf, stmt, hdr), ...members];
}

function formatVarDecl(
  sf: ts.SourceFile,
  stmt: ts.VariableStatement,
  decl: ts.VariableDeclaration,
  isConst: boolean,
  hasDoc: boolean,
  targets?: NameSet,
): string | null {
  if (!ts.isIdentifier(decl.name) || !matchesTarget(decl.name.text, targets)) return null;
  const init = decl.initializer;
  if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
    return fmtEntry(sf, stmt, formatVarSig(sf, decl, init));
  }
  if (isConst && (decl.name.text.endsWith('Schema') || hasDoc)) {
    return fmtEntry(sf, stmt, formatVarSig(sf, decl));
  }
  return null;
}

function collectVars(sf: ts.SourceFile, stmt: ts.VariableStatement, targets?: NameSet): string[] {
  const isConst = (stmt.declarationList.flags & ts.NodeFlags.Const) !== 0;
  const hasDoc = extractJsDoc(sf, stmt) !== null;
  return stmt.declarationList.declarations
    .map((d) => formatVarDecl(sf, stmt, d, isConst, hasDoc, targets))
    .filter((e): e is string => e !== null);
}

function collectFn(
  sf: ts.SourceFile,
  s: ts.FunctionDeclaration,
  ov: NameSet,
  targets?: NameSet,
): string[] {
  const name = s.name?.getText(sf);
  if (!matchesTarget(name, targets) || (s.body && name && ov.has(name))) return [];
  const mods = `${modText(s, K.DefaultKeyword, 'default')}${modText(s, K.AsyncKeyword, 'async')}`;
  const sig = `export ${mods}function ${name ?? 'default'}${fmtTypeParams(sf, s.typeParameters)}(${fmtParams(sf, s.parameters)})${fmtRet(sf, s.type)}`;
  return [fmtEntry(sf, s, sig)];
}

function collectTypeLike(sf: ts.SourceFile, s: TypeLikeDecl, targets?: NameSet): string[] {
  const name = s.name.getText(sf);
  if (!matchesTarget(name, targets)) return [];
  if (ts.isInterfaceDeclaration(s)) {
    const sig = `export interface ${name}${fmtTypeParams(sf, s.typeParameters)}${fmtHeritage(sf, s.heritageClauses)}`;
    return [fmtEntry(sf, s, sig)];
  }
  if (ts.isTypeAliasDeclaration(s)) {
    const rhs = trunc(clean(s.type.getText(sf)), MAX_RHS);
    return [fmtEntry(sf, s, `export type ${name}${fmtTypeParams(sf, s.typeParameters)} = ${rhs}`)];
  }
  return [fmtEntry(sf, s, `export ${modText(s, K.ConstKeyword, 'const')}enum ${name}`)];
}

function collectStmt(sf: ts.SourceFile, s: ts.Statement, ov: NameSet, targets?: NameSet): string[] {
  if (!hasMod(s, K.ExportKeyword)) return [];
  if (ts.isFunctionDeclaration(s)) return collectFn(sf, s, ov, targets);
  if (ts.isVariableStatement(s)) return collectVars(sf, s, targets);
  if (ts.isClassDeclaration(s)) return collectClass(sf, s, targets);
  if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEnumDeclaration(s)) {
    return collectTypeLike(sf, s, targets);
  }
  return [];
}

function collectDirectEntries(sf: ts.SourceFile, targets?: NameSet): string[] {
  const ov: NameSet = new Set();
  for (const s of sf.statements) {
    if (ts.isFunctionDeclaration(s) && hasMod(s, K.ExportKeyword) && !s.body && s.name) {
      ov.add(s.name.getText(sf));
    }
  }
  return sf.statements.flatMap((s) => collectStmt(sf, s, ov, targets));
}

function exportModuleSpec(stmt: ts.Statement): string | null {
  if (!ts.isExportDeclaration(stmt) || !stmt.moduleSpecifier) return null;
  return ts.isStringLiteral(stmt.moduleSpecifier) ? stmt.moduleSpecifier.text : null;
}

function resolveRel(fromFile: string, spec: string): string | null {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const cands = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  return cands.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
}

function recordPkgExports(
  entry: string,
  pkg: string,
  cache: SfCache,
  map: PkgMap,
  seen: NameSet,
): void {
  const abs = path.resolve(entry);
  if (seen.has(abs) || !fs.existsSync(abs)) return;
  seen.add(abs);
  for (const stmt of parseTsFile(abs, cache).statements) {
    const spec = exportModuleSpec(stmt);
    const target = spec ? resolveRel(abs, spec) : null;
    if (!target) continue;
    const pkgs = map.get(target) ?? new Set<string>();
    map.set(target, pkgs);
    pkgs.add(pkg);
    if (isIndexFile(target)) recordPkgExports(target, pkg, cache, map, seen);
  }
}

function collectPublicPackageMap(cache: SfCache): PkgMap {
  const map: PkgMap = new Map();
  for (const { pkgName, entryFile } of PACKAGE_ENTRY_POINTS) {
    recordPkgExports(path.resolve(process.cwd(), entryFile), pkgName, cache, map, new Set());
  }
  return map;
}

function resolvePkgLabel(fp: string, fileToPkgs: PkgMap): string {
  const abs = path.resolve(fp);
  const pkgs = fileToPkgs.get(abs);
  if (pkgs?.size) return Array.from(pkgs).sort().join(', ');
  const rel = toPosixRel(abs);
  if (rel.startsWith('packages/') || rel.startsWith('apps/')) {
    const [kind, name] = rel.split('/');
    return `${kind}/${name}`;
  }
  return rel;
}

function formatSectionTag(fp: string, fileToPkgs: PkgMap): string {
  const abs = path.resolve(fp);
  const pkgs = fileToPkgs.get(abs);
  if (pkgs?.size) {
    return ` *(public: ${Array.from(pkgs)
      .sort()
      .map((p) => `\`${p}\``)
      .join(', ')})*`;
  }
  const rel = toPosixRel(abs);
  if (rel.startsWith('packages/') || rel.startsWith('apps/')) {
    return ` *(internal to \`${resolvePkgLabel(fp, fileToPkgs)}\`)*`;
  }
  return '';
}

function buildPackageQuickReference(cache: SfCache): string[] {
  const rows = [
    '## Public Package Quick-Reference',
    '',
    '| Package | Entry Point | Exported Symbols |',
    '| :--- | :--- | ---: |',
  ];
  for (const { pkgName, entryFile } of PACKAGE_ENTRY_POINTS) {
    const count = collectNamedExportsFromIndex(
      path.resolve(process.cwd(), entryFile),
      cache,
    ).length;
    rows.push(`| \`${pkgName}\` | \`${entryFile}\` | ${count} |`);
  }
  rows.push('');
  return rows;
}

function collectReexports(fp: string, sf: ts.SourceFile, cache: SfCache): string[] {
  if (isIndexFile(fp)) return [];
  const entries: string[] = [];
  for (const stmt of sf.statements) {
    const spec = exportModuleSpec(stmt);
    const names = spec ? getNamedExportNames(stmt) : [];
    const target = names.length ? resolveRel(fp, spec!) : null;
    if (target) entries.push(...collectDirectEntries(parseTsFile(target, cache), new Set(names)));
  }
  return entries;
}

function buildCatalogMarkdown(roots: string[]): CatalogResult {
  const files = collectSourceFiles(roots);
  const cache: SfCache = new Map();
  const fileToPkgs = collectPublicPackageMap(cache);
  const sections = [
    '# Symbol Catalog',
    '',
    '> Auto-generated by `scripts/gen-catalog.ts`. Do not edit manually.',
    '> Read this catalog BEFORE creating new helpers, types, schemas, or UI primitives.',
    '> **Fast Lookup**: Run `pnpm run catalog:find <query>` (or `--pkg <pkgName>`) to search symbols in <1s.',
    '',
    ...buildPackageQuickReference(cache),
  ];
  let symbolCount = 0;
  const missingJsDoc: MissingJsDoc[] = [];
  for (const fp of files) {
    const sf = parseTsFile(fp, cache);
    const entries = [...collectDirectEntries(sf), ...collectReexports(fp, sf, cache)];
    if (entries.length === 0) continue;
    const fileRel = toPosixRel(fp);
    symbolCount += entries.length;
    for (const entry of entries)
      if (entry.includes('(no JSDoc)')) missingJsDoc.push({ fileRel, entry });
    sections.push(`## \`${fileRel}\`${formatSectionTag(fp, fileToPkgs)}`, ...entries, '');
  }
  if (symbolCount === 0) sections.push('_No exported symbols found._', '');
  return {
    content: `${sections.join('\n').trimEnd()}\n`,
    symbolCount,
    fileCount: files.length,
    missingJsDoc,
  };
}

function printDriftSection(heading: string, prefix: string, items: string[]): void {
  if (items.length === 0) return;
  console.error(`\n${heading} (${items.length}):`);
  for (const line of items.slice(0, MAX_PREVIEW)) console.error(`  ${prefix} ${line}`);
  if (items.length > MAX_PREVIEW) console.error(`  ... and ${items.length - MAX_PREVIEW} more`);
}

function reportDrift(actual: string, expected: string, outputRel: string): void {
  const actualLines = actual.split('\n');
  const expectedLines = expected.split('\n');
  const actualSet = new Set(actualLines);
  const expectedSet = new Set(expectedLines);
  console.error(`ERROR: ${outputRel} is out of date with the current AST.`);
  printDriftSection(
    'Missing or updated entries',
    '+',
    expectedLines.filter((l) => l.startsWith('- ') && !actualSet.has(l)),
  );
  printDriftSection(
    `Stale entries in ${outputRel}`,
    '-',
    actualLines.filter((l) => l.startsWith('- ') && !expectedSet.has(l)),
  );
  console.error('\nFix by running: pnpm run catalog');
}

function reportMissingJsDoc(missing: MissingJsDoc[]): boolean {
  if (missing.length === 0) return false;
  console.error(`\nERROR: ${missing.length} exported symbol(s) are missing JSDoc:`);
  for (const item of missing) console.error(`  - [${item.fileRel}] ${item.entry}`);
  return true;
}

function verifyCatalog(
  outPath: string,
  outRel: string,
  res: CatalogResult,
  strictJsdoc: boolean,
): void {
  if (!fs.existsSync(outPath)) {
    console.error(`ERROR: ${outRel} does not exist. Run catalog generation first.`);
    process.exit(1);
  }
  const actual = fs.readFileSync(outPath, 'utf-8').replace(/\r\n/g, '\n');
  const hasDrift = actual !== res.content;
  if (hasDrift) reportDrift(actual, res.content, outRel);
  const hasMissing = strictJsdoc && reportMissingJsDoc(res.missingJsDoc);
  if (hasDrift || hasMissing) process.exit(1);
  console.log(
    `OK: ${outRel} is up to date (${res.symbolCount} entries across ${res.fileCount} files).`,
  );
}

function parseEntryLine(entry: string): { sig: string; line: string; doc: string } | null {
  const m = /^\s*- `(.+)` \(L(\d+)\) — (.+)$/.exec(entry);
  if (!m) return null;
  return { sig: m[1]!, line: m[2]!, doc: m[3]! };
}

function collectFileMatches(
  fp: string,
  pkgLabel: string,
  terms: string[],
  cache: SfCache,
): string[] {
  const sf = parseTsFile(fp, cache);
  const fileRel = toPosixRel(fp);
  const matches: string[] = [];
  for (const raw of [...collectDirectEntries(sf), ...collectReexports(fp, sf, cache)]) {
    const parsed = parseEntryLine(raw);
    if (!parsed) continue;
    const haystack = `${pkgLabel} ${fileRel} ${parsed.sig} ${parsed.doc}`.toLowerCase();
    if (terms.every((t) => haystack.includes(t))) {
      matches.push(`[${pkgLabel}] ${fileRel}:${parsed.line} — ${parsed.sig} — ${parsed.doc}`);
    }
  }
  return matches;
}

function queryCatalog(opts: CliOptions): void {
  const terms = opts.findTerms.flatMap((t) => t.trim().toLowerCase().split(/\s+/)).filter(Boolean);
  const pkgFilter = opts.pkgFilter?.toLowerCase() ?? null;
  if (terms.length === 0 && !pkgFilter) {
    console.error('Usage: pnpm run catalog:find <terms...> [--pkg <pkgName>]');
    process.exit(1);
  }
  const cache: SfCache = new Map();
  const fileToPkgs = collectPublicPackageMap(cache);
  const matches: string[] = [];
  for (const fp of collectSourceFiles(opts.roots)) {
    const pkgLabel = resolvePkgLabel(fp, fileToPkgs);
    if (pkgFilter && !pkgLabel.toLowerCase().includes(pkgFilter)) continue;
    matches.push(...collectFileMatches(fp, pkgLabel, terms, cache));
  }
  if (matches.length === 0) {
    console.log('No matching symbols found.');
    return;
  }
  for (const m of matches) console.log(m);
}

function run(opts: CliOptions): void {
  if (opts.findMode || opts.pkgFilter !== null) {
    queryCatalog(opts);
    return;
  }
  const outPath = path.resolve(process.cwd(), opts.output);
  const outRel = toPosixRel(outPath);
  const res = buildCatalogMarkdown(opts.roots);
  if (opts.check) {
    verifyCatalog(outPath, outRel, res, opts.strictJsdoc);
    return;
  }
  fs.writeFileSync(outPath, res.content, 'utf-8');
  console.log(
    `Generated ${outRel} (${res.symbolCount} entries across ${res.fileCount} scanned files).`,
  );
  if (opts.strictJsdoc && reportMissingJsDoc(res.missingJsDoc)) process.exit(1);
}

run(parseCliArgs(process.argv.slice(2)));

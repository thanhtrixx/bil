#!/usr/bin/env node
/**
 * Generate or verify a compact SYMBOL_CATALOG.md of exported TypeScript symbols
 * across all workspace packages using only the TypeScript Compiler API and Node built-ins.
 *
 * Usage:
 *   node scripts/gen-catalog.ts
 *   node scripts/gen-catalog.ts --check
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import ts from 'typescript';

const DEFAULT_ROOTS = [
  'packages/shared/src',
  'packages/engine/src',
  'packages/audio/src',
  'packages/scene-3d/src',
  'packages/ui/src',
  'apps/web/src',
];
const DEFAULT_OUTPUT = 'SYMBOL_CATALOG.md';
const MAX_TYPE_RHS_LENGTH = 80;
const MAX_DOC_LENGTH = 160;
const MAX_DRIFT_PREVIEW = 10;

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.git',
  '__tests__',
  '__mocks__',
]);

const VALID_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts']);
const IGNORED_FILE_PATTERNS = [
  /\.d\.[cm]?ts$/,
  /\.(test|spec)\.[cm]?tsx?$/,
  /\.stories\.[cm]?tsx?$/,
];
const IGNORED_REL_PATHS = new Set([
  'packages/engine/src/maps/vietnam.ts',
  'packages/engine/src/maps/international.ts',
  'packages/engine/src/maps/cards.ts',
]);

interface CliOptions {
  roots: string[];
  output: string;
  check: boolean;
}

function consumeOutArg(
  argv: string[],
  index: number,
  arg: string,
): { output: string; step: number } {
  if (arg.startsWith('--out=')) {
    return { output: arg.slice('--out='.length), step: 0 };
  }
  const next = argv[index + 1];
  if (!next) {
    throw new Error(`Missing value for ${arg}`);
  }
  return { output: next, step: 1 };
}

function isOutFlag(arg: string): boolean {
  return arg === '--out' || arg === '-o' || arg.startsWith('--out=');
}

function parseCliArgs(argv: string[]): CliOptions {
  const roots: string[] = [];
  let output = DEFAULT_OUTPUT;
  let check = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--check' || arg === '-c') {
      check = true;
    } else if (isOutFlag(arg)) {
      const parsed = consumeOutArg(argv, i, arg);
      output = parsed.output;
      i += parsed.step;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      roots.push(arg);
    }
  }

  return { roots: roots.length > 0 ? roots : DEFAULT_ROOTS, output, check };
}

function toPosixRelative(filePath: string): string {
  return path.relative(process.cwd(), filePath).split(path.sep).join('/');
}

function shouldSkipDir(dirName: string): boolean {
  return IGNORED_DIRS.has(dirName) || dirName.startsWith('_') || dirName.startsWith('.');
}

function shouldIncludeFile(filePath: string): boolean {
  const fileName = path.basename(filePath);
  if (fileName.startsWith('_') || fileName.startsWith('.')) return false;
  if (!VALID_EXTENSIONS.has(path.extname(fileName))) return false;
  if (IGNORED_FILE_PATTERNS.some((pattern) => pattern.test(fileName))) return false;
  return !IGNORED_REL_PATHS.has(toPosixRelative(filePath));
}

function visitDirEntry(dirPath: string, entry: fs.Dirent, discovered: Set<string>): void {
  const fullPath = path.join(dirPath, entry.name);
  if (entry.isDirectory()) {
    if (!shouldSkipDir(entry.name)) walkPath(fullPath, discovered);
    return;
  }
  if (entry.isFile() && shouldIncludeFile(fullPath)) {
    discovered.add(path.resolve(fullPath));
  }
}

function walkPath(currentPath: string, discovered: Set<string>): void {
  if (!fs.existsSync(currentPath)) return;
  if (fs.statSync(currentPath).isFile()) {
    if (shouldIncludeFile(currentPath)) discovered.add(path.resolve(currentPath));
    return;
  }
  for (const entry of fs.readdirSync(currentPath, { withFileTypes: true })) {
    visitDirEntry(currentPath, entry, discovered);
  }
}

function collectSourceFiles(roots: string[]): string[] {
  const discovered = new Set<string>();
  for (const root of roots) {
    walkPath(path.resolve(process.cwd(), root), discovered);
  }
  return Array.from(discovered).sort((a, b) =>
    toPosixRelative(a).localeCompare(toPosixRelative(b)),
  );
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  return Boolean(ts.getModifiers(node)?.some((m) => m.kind === kind));
}

function isExported(node: ts.Node): boolean {
  return hasModifier(node, ts.SyntaxKind.ExportKeyword);
}

function isPrivateOrProtected(node: ts.Node): boolean {
  return (
    hasModifier(node, ts.SyntaxKind.PrivateKeyword) ||
    hasModifier(node, ts.SyntaxKind.ProtectedKeyword)
  );
}

function cleanWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 3).trimEnd()}...`;
}

function getLineNumber(sourceFile: ts.SourceFile, node: ts.Node): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function findLastJsDocRaw(sourceFile: ts.SourceFile, node: ts.Node): string | undefined {
  const ranges = ts.getLeadingCommentRanges(sourceFile.text, node.getFullStart());
  if (!ranges) return undefined;
  for (let i = ranges.length - 1; i >= 0; i--) {
    const range = ranges[i]!;
    if (range.kind !== ts.SyntaxKind.MultiLineCommentTrivia) continue;
    const raw = sourceFile.text.slice(range.pos, range.end);
    if (raw.startsWith('/**') && !raw.startsWith('/***')) return raw;
  }
  return undefined;
}

function extractExplicitJsDocLine(sourceFile: ts.SourceFile, node: ts.Node): string | null {
  const jsDocRaw = findLastJsDocRaw(sourceFile, node);
  if (!jsDocRaw) return null;

  const lines = jsDocRaw
    .slice(3, -2)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\*\s?/, '').trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    if (line.startsWith('@description ')) {
      return truncate(cleanWhitespace(line.slice('@description '.length)), MAX_DOC_LENGTH);
    }
    if (line.startsWith('@')) break;
    return truncate(cleanWhitespace(line), MAX_DOC_LENGTH);
  }
  return null;
}

function formatDocOrFallback(doc: string | null): string {
  return doc ?? '(no JSDoc)';
}

function formatTypeParams(
  sourceFile: ts.SourceFile,
  typeParams?: ts.NodeArray<ts.TypeParameterDeclaration>,
): string {
  if (!typeParams || typeParams.length === 0) return '';
  return `<${typeParams.map((tp) => cleanWhitespace(tp.getText(sourceFile))).join(', ')}>`;
}

function formatParams(
  sourceFile: ts.SourceFile,
  params: ts.NodeArray<ts.ParameterDeclaration>,
): string {
  return params.map((param) => cleanWhitespace(param.getText(sourceFile))).join(', ');
}

function formatReturnType(sourceFile: ts.SourceFile, typeNode?: ts.TypeNode): string {
  return typeNode ? `: ${cleanWhitespace(typeNode.getText(sourceFile))}` : '';
}

function formatHeritage(
  sourceFile: ts.SourceFile,
  clauses?: ts.NodeArray<ts.HeritageClause>,
): string {
  if (!clauses) return '';
  return ` ${clauses.map((c) => cleanWhitespace(c.getText(sourceFile))).join(' ')}`;
}

function formatFunctionDecl(sourceFile: ts.SourceFile, node: ts.FunctionDeclaration): string {
  const defaultPart = hasModifier(node, ts.SyntaxKind.DefaultKeyword) ? 'default ' : '';
  const asyncPart = hasModifier(node, ts.SyntaxKind.AsyncKeyword) ? 'async ' : '';
  const name = node.name ? node.name.getText(sourceFile) : 'default';
  const typeParams = formatTypeParams(sourceFile, node.typeParameters);
  const params = formatParams(sourceFile, node.parameters);
  const returnType = formatReturnType(sourceFile, node.type);
  return `export ${defaultPart}${asyncPart}function ${name}${typeParams}(${params})${returnType}`;
}

function formatExportedArrowOrFnVar(
  sourceFile: ts.SourceFile,
  decl: ts.VariableDeclaration,
  fn: ts.ArrowFunction | ts.FunctionExpression,
): string {
  const name = decl.name.getText(sourceFile);
  if (decl.type) {
    return `export const ${name}: ${truncate(cleanWhitespace(decl.type.getText(sourceFile)), MAX_TYPE_RHS_LENGTH)}`;
  }
  const asyncPart = hasModifier(fn, ts.SyntaxKind.AsyncKeyword) ? 'async ' : '';
  const typeParams = formatTypeParams(sourceFile, fn.typeParameters);
  const params = formatParams(sourceFile, fn.parameters);
  const returnType = formatReturnType(sourceFile, fn.type);
  return `export const ${name} = ${asyncPart}${typeParams}(${params})${returnType} => ...`;
}

function formatExportedConstVar(sourceFile: ts.SourceFile, decl: ts.VariableDeclaration): string {
  const name = decl.name.getText(sourceFile);
  if (decl.type) {
    return `export const ${name}: ${truncate(cleanWhitespace(decl.type.getText(sourceFile)), MAX_TYPE_RHS_LENGTH)}`;
  }
  if (decl.initializer) {
    return `export const ${name} = ${truncate(cleanWhitespace(decl.initializer.getText(sourceFile)), MAX_TYPE_RHS_LENGTH)}`;
  }
  return `export const ${name}`;
}

function formatClassHeader(sourceFile: ts.SourceFile, node: ts.ClassDeclaration): string {
  const defaultPart = hasModifier(node, ts.SyntaxKind.DefaultKeyword) ? 'default ' : '';
  const abstractPart = hasModifier(node, ts.SyntaxKind.AbstractKeyword) ? 'abstract ' : '';
  const name = node.name ? node.name.getText(sourceFile) : 'default';
  const typeParams = formatTypeParams(sourceFile, node.typeParameters);
  return `export ${defaultPart}${abstractPart}class ${name}${typeParams}${formatHeritage(sourceFile, node.heritageClauses)}`;
}

function getPublicMemberName(sourceFile: ts.SourceFile, name?: ts.PropertyName): string | null {
  if (!name || ts.isPrivateIdentifier(name)) return null;
  const text = name.getText(sourceFile);
  return text.startsWith('_') ? null : text;
}

function formatMethodMember(
  sourceFile: ts.SourceFile,
  member: ts.MethodDeclaration,
  overloadedMethods: Set<string>,
): string | null {
  const methodName = getPublicMemberName(sourceFile, member.name);
  if (!methodName || (member.body && overloadedMethods.has(methodName))) return null;

  const staticPart = hasModifier(member, ts.SyntaxKind.StaticKeyword) ? 'static ' : '';
  const asyncPart = hasModifier(member, ts.SyntaxKind.AsyncKeyword) ? 'async ' : '';
  const optionalPart = member.questionToken ? '?' : '';
  const typeParams = formatTypeParams(sourceFile, member.typeParameters);
  const params = formatParams(sourceFile, member.parameters);
  const returnType = formatReturnType(sourceFile, member.type);
  const line = getLineNumber(sourceFile, member);
  const doc = formatDocOrFallback(extractExplicitJsDocLine(sourceFile, member));
  return `  - \`${staticPart}${asyncPart}${methodName}${optionalPart}${typeParams}(${params})${returnType}\` (L${line}) — ${doc}`;
}

function formatGetterMember(
  sourceFile: ts.SourceFile,
  member: ts.GetAccessorDeclaration,
): string | null {
  const propName = getPublicMemberName(sourceFile, member.name);
  if (!propName) return null;

  const staticPart = hasModifier(member, ts.SyntaxKind.StaticKeyword) ? 'static ' : '';
  const returnType = formatReturnType(sourceFile, member.type);
  const line = getLineNumber(sourceFile, member);
  const doc = formatDocOrFallback(extractExplicitJsDocLine(sourceFile, member));
  return `  - \`${staticPart}get ${propName}()${returnType}\` (L${line}) — ${doc}`;
}

function formatClassMember(
  sourceFile: ts.SourceFile,
  member: ts.ClassElement,
  overloadedMethods: Set<string>,
): string | null {
  if (isPrivateOrProtected(member)) return null;

  if (ts.isConstructorDeclaration(member)) {
    const params = formatParams(sourceFile, member.parameters);
    const line = getLineNumber(sourceFile, member);
    const doc = formatDocOrFallback(extractExplicitJsDocLine(sourceFile, member));
    return `  - \`constructor(${params})\` (L${line}) — ${doc}`;
  }
  if (ts.isMethodDeclaration(member)) {
    return formatMethodMember(sourceFile, member, overloadedMethods);
  }
  if (ts.isGetAccessorDeclaration(member)) {
    return formatGetterMember(sourceFile, member);
  }
  return null;
}

function extractClassMemberEntries(sourceFile: ts.SourceFile, node: ts.ClassDeclaration): string[] {
  const overloadedMethods = new Set<string>();
  for (const member of node.members) {
    if (ts.isMethodDeclaration(member) && !member.body && member.name) {
      overloadedMethods.add(member.name.getText(sourceFile));
    }
  }

  const memberEntries: string[] = [];
  for (const member of node.members) {
    const entry = formatClassMember(sourceFile, member, overloadedMethods);
    if (entry) memberEntries.push(entry);
  }
  return memberEntries;
}

function formatVariableDeclEntry(
  sourceFile: ts.SourceFile,
  decl: ts.VariableDeclaration,
  isConst: boolean,
  hasExplicitDoc: boolean,
  line: number,
  doc: string,
): string | null {
  if (!ts.isIdentifier(decl.name) || decl.name.text.startsWith('_')) return null;

  const init = decl.initializer;
  if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
    return `- \`${formatExportedArrowOrFnVar(sourceFile, decl, init)}\` (L${line}) — ${doc}`;
  }
  if (isConst && (decl.name.text.endsWith('Schema') || hasExplicitDoc)) {
    return `- \`${formatExportedConstVar(sourceFile, decl)}\` (L${line}) — ${doc}`;
  }
  return null;
}

function collectVariableEntries(sourceFile: ts.SourceFile, stmt: ts.VariableStatement): string[] {
  const isConst = (stmt.declarationList.flags & ts.NodeFlags.Const) !== 0;
  const explicitDoc = extractExplicitJsDocLine(sourceFile, stmt);
  const doc = formatDocOrFallback(explicitDoc);
  const line = getLineNumber(sourceFile, stmt);

  const entries: string[] = [];
  for (const decl of stmt.declarationList.declarations) {
    const entry = formatVariableDeclEntry(
      sourceFile,
      decl,
      isConst,
      explicitDoc !== null,
      line,
      doc,
    );
    if (entry) entries.push(entry);
  }
  return entries;
}

function collectFunctionEntry(
  sourceFile: ts.SourceFile,
  stmt: ts.FunctionDeclaration,
  overloadedFunctions: Set<string>,
): string[] {
  const fnName = stmt.name?.getText(sourceFile);
  if (fnName?.startsWith('_') || (stmt.body && fnName && overloadedFunctions.has(fnName))) {
    return [];
  }
  const line = getLineNumber(sourceFile, stmt);
  const doc = formatDocOrFallback(extractExplicitJsDocLine(sourceFile, stmt));
  return [`- \`${formatFunctionDecl(sourceFile, stmt)}\` (L${line}) — ${doc}`];
}

function collectTypeLikeEntry(
  sourceFile: ts.SourceFile,
  stmt: ts.InterfaceDeclaration | ts.TypeAliasDeclaration | ts.EnumDeclaration,
): string[] {
  const name = stmt.name.getText(sourceFile);
  if (name.startsWith('_')) return [];
  const line = getLineNumber(sourceFile, stmt);
  const doc = formatDocOrFallback(extractExplicitJsDocLine(sourceFile, stmt));

  if (ts.isInterfaceDeclaration(stmt)) {
    const typeParams = formatTypeParams(sourceFile, stmt.typeParameters);
    const heritage = formatHeritage(sourceFile, stmt.heritageClauses);
    return [`- \`export interface ${name}${typeParams}${heritage}\` (L${line}) — ${doc}`];
  }
  if (ts.isTypeAliasDeclaration(stmt)) {
    const typeParams = formatTypeParams(sourceFile, stmt.typeParameters);
    const rhs = truncate(cleanWhitespace(stmt.type.getText(sourceFile)), MAX_TYPE_RHS_LENGTH);
    return [`- \`export type ${name}${typeParams} = ${rhs}\` (L${line}) — ${doc}`];
  }
  const constPart = hasModifier(stmt, ts.SyntaxKind.ConstKeyword) ? 'const ' : '';
  return [`- \`export ${constPart}enum ${name}\` (L${line}) — ${doc}`];
}

function collectStatementEntries(
  sourceFile: ts.SourceFile,
  stmt: ts.Statement,
  overloadedFunctions: Set<string>,
): string[] {
  if (!isExported(stmt)) return [];
  if (ts.isFunctionDeclaration(stmt))
    return collectFunctionEntry(sourceFile, stmt, overloadedFunctions);
  if (ts.isVariableStatement(stmt)) return collectVariableEntries(sourceFile, stmt);

  if (ts.isClassDeclaration(stmt)) {
    if (stmt.name?.getText(sourceFile).startsWith('_')) return [];
    const line = getLineNumber(sourceFile, stmt);
    const doc = formatDocOrFallback(extractExplicitJsDocLine(sourceFile, stmt));
    return [
      `- \`${formatClassHeader(sourceFile, stmt)}\` (L${line}) — ${doc}`,
      ...extractClassMemberEntries(sourceFile, stmt),
    ];
  }

  if (
    ts.isInterfaceDeclaration(stmt) ||
    ts.isTypeAliasDeclaration(stmt) ||
    ts.isEnumDeclaration(stmt)
  ) {
    return collectTypeLikeEntry(sourceFile, stmt);
  }
  return [];
}

function collectFileEntries(filePath: string): string[] {
  const sourceText = fs.readFileSync(filePath, 'utf-8');
  const scriptKind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );

  const overloadedFunctions = new Set<string>();
  for (const stmt of sourceFile.statements) {
    if (ts.isFunctionDeclaration(stmt) && isExported(stmt) && !stmt.body && stmt.name) {
      overloadedFunctions.add(stmt.name.getText(sourceFile));
    }
  }

  const entries: string[] = [];
  for (const stmt of sourceFile.statements) {
    entries.push(...collectStatementEntries(sourceFile, stmt, overloadedFunctions));
  }
  return entries;
}

function buildCatalogMarkdown(roots: string[]): {
  content: string;
  symbolCount: number;
  fileCount: number;
} {
  const files = collectSourceFiles(roots);
  const sections: string[] = [
    '# Symbol Catalog',
    '',
    '> Auto-generated by `scripts/gen-catalog.ts`. Do not edit manually.',
    '> Read this catalog BEFORE creating new helpers, types, schemas, or UI primitives.',
    '',
  ];

  let symbolCount = 0;
  for (const filePath of files) {
    const entries = collectFileEntries(filePath);
    if (entries.length === 0) continue;
    symbolCount += entries.length;
    sections.push(`## \`${toPosixRelative(filePath)}\``, ...entries, '');
  }

  if (symbolCount === 0) {
    sections.push('_No exported symbols found._', '');
  }

  return {
    content: `${sections.join('\n').trimEnd()}\n`,
    symbolCount,
    fileCount: files.length,
  };
}

function printDriftSection(heading: string, prefix: string, items: string[]): void {
  if (items.length === 0) return;
  console.error(`\n${heading} (${items.length}):`);
  for (const line of items.slice(0, MAX_DRIFT_PREVIEW)) {
    console.error(`  ${prefix} ${line}`);
  }
  if (items.length > MAX_DRIFT_PREVIEW) {
    console.error(`  ... and ${items.length - MAX_DRIFT_PREVIEW} more`);
  }
}

function reportDrift(actual: string, expected: string, outputRel: string): void {
  const actualLines = actual.split('\n');
  const expectedLines = expected.split('\n');
  const actualSet = new Set(actualLines);
  const expectedSet = new Set(expectedLines);

  const missingInFile = expectedLines.filter(
    (line) => line.startsWith('- ') && !actualSet.has(line),
  );
  const staleInFile = actualLines.filter((line) => line.startsWith('- ') && !expectedSet.has(line));

  console.error(`ERROR: ${outputRel} is out of date with the current AST.`);
  printDriftSection('Missing or updated entries', '+', missingInFile);
  printDriftSection(`Stale entries in ${outputRel}`, '-', staleInFile);
  console.error('\nFix by running: pnpm run catalog');
}

function run(options: CliOptions): void {
  const outputPath = path.resolve(process.cwd(), options.output);
  const outputRel = toPosixRelative(outputPath);
  const { content, symbolCount, fileCount } = buildCatalogMarkdown(options.roots);

  if (options.check) {
    if (!fs.existsSync(outputPath)) {
      console.error(`ERROR: ${outputRel} does not exist. Run catalog generation first.`);
      process.exit(1);
    }
    const actualNormalized = fs.readFileSync(outputPath, 'utf-8').replace(/\r\n/g, '\n');
    if (actualNormalized !== content) {
      reportDrift(actualNormalized, content, outputRel);
      process.exit(1);
    }
    console.log(
      `OK: ${outputRel} is up to date (${symbolCount} entries across ${fileCount} files).`,
    );
    return;
  }

  fs.writeFileSync(outputPath, content, 'utf-8');
  console.log(`Generated ${outputRel} (${symbolCount} entries across ${fileCount} scanned files).`);
}

run(parseCliArgs(process.argv.slice(2)));

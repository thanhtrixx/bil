#!/usr/bin/env node
/**
 * Generate or verify a compact SYMBOL_CATALOG.md of exported TypeScript symbols
 * across all workspace packages using only the TypeScript Compiler API and Node built-ins.
 *
 * Usage:
 *   node scripts/gen-catalog.ts
 *   node scripts/gen-catalog.ts --check
 *   node scripts/gen-catalog.ts --check --strict-jsdoc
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
  'apps/worker/src',
];

const PACKAGE_ENTRY_POINTS: Array<{ pkgName: string; entryFile: string }> = [
  { pkgName: '@bil/shared', entryFile: 'packages/shared/src/index.ts' },
  { pkgName: '@bil/engine', entryFile: 'packages/engine/src/index.ts' },
  { pkgName: '@bil/audio', entryFile: 'packages/audio/src/index.ts' },
  { pkgName: '@bil/scene-3d', entryFile: 'packages/scene-3d/src/index.ts' },
  { pkgName: '@bil/ui', entryFile: 'packages/ui/src/index.ts' },
  { pkgName: '@bil/ui/primitives', entryFile: 'packages/ui/src/primitives/index.ts' },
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
  strictJsdoc: boolean;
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

function applyCliArg(argv: string[], index: number, options: CliOptions): number {
  const arg = argv[index]!;
  if (arg === '--check' || arg === '-c') {
    options.check = true;
    return 0;
  }
  if (arg === '--strict-jsdoc') {
    options.strictJsdoc = true;
    return 0;
  }
  if (isOutFlag(arg)) {
    const parsed = consumeOutArg(argv, index, arg);
    options.output = parsed.output;
    return parsed.step;
  }
  if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
  options.roots.push(arg);
  return 0;
}

function parseCliArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    roots: [],
    output: DEFAULT_OUTPUT,
    check: false,
    strictJsdoc: false,
  };

  for (let i = 0; i < argv.length; i++) {
    i += applyCliArg(argv, i, options);
  }
  if (options.roots.length === 0) options.roots = DEFAULT_ROOTS;
  return options;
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

function getSourceFile(filePath: string, sourceCache: Map<string, ts.SourceFile>): ts.SourceFile {
  const absPath = path.resolve(filePath);
  const cached = sourceCache.get(absPath);
  if (cached) return cached;

  const sourceText = fs.readFileSync(absPath, 'utf-8');
  const scriptKind = absPath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(
    absPath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  sourceCache.set(absPath, sourceFile);
  return sourceFile;
}

function resolveRelativeImport(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) return null;
  const basePath = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    path.join(basePath, 'index.ts'),
    path.join(basePath, 'index.tsx'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

function processExportStmtForPackage(
  stmt: ts.Statement,
  absEntry: string,
  pkgName: string,
  sourceCache: Map<string, ts.SourceFile>,
  fileToPackages: Map<string, Set<string>>,
  visited: Set<string>,
): void {
  if (!ts.isExportDeclaration(stmt) || !stmt.moduleSpecifier) return;
  if (!ts.isStringLiteral(stmt.moduleSpecifier)) return;
  const target = resolveRelativeImport(absEntry, stmt.moduleSpecifier.text);
  if (!target) return;

  let pkgSet = fileToPackages.get(target);
  if (!pkgSet) {
    pkgSet = new Set<string>();
    fileToPackages.set(target, pkgSet);
  }
  pkgSet.add(pkgName);

  const base = path.basename(target);
  if (base === 'index.ts' || base === 'index.tsx') {
    recordPackageExportsFromFile(target, pkgName, sourceCache, fileToPackages, visited);
  }
}

function recordPackageExportsFromFile(
  entryPath: string,
  pkgName: string,
  sourceCache: Map<string, ts.SourceFile>,
  fileToPackages: Map<string, Set<string>>,
  visited: Set<string>,
): void {
  const absEntry = path.resolve(entryPath);
  if (visited.has(absEntry) || !fs.existsSync(absEntry)) return;
  visited.add(absEntry);

  const sourceFile = getSourceFile(absEntry, sourceCache);
  for (const stmt of sourceFile.statements) {
    processExportStmtForPackage(stmt, absEntry, pkgName, sourceCache, fileToPackages, visited);
  }
}

function collectPublicPackageMap(
  sourceCache: Map<string, ts.SourceFile>,
): Map<string, Set<string>> {
  const fileToPackages = new Map<string, Set<string>>();
  for (const { pkgName, entryFile } of PACKAGE_ENTRY_POINTS) {
    const absEntry = path.resolve(process.cwd(), entryFile);
    recordPackageExportsFromFile(absEntry, pkgName, sourceCache, fileToPackages, new Set());
  }
  return fileToPackages;
}

function formatSectionTag(filePath: string, fileToPackages: Map<string, Set<string>>): string {
  const absPath = path.resolve(filePath);
  const pkgs = fileToPackages.get(absPath);
  if (pkgs && pkgs.size > 0) {
    const pkgList = Array.from(pkgs)
      .sort()
      .map((p) => `\`${p}\``)
      .join(', ');
    return ` *(public: ${pkgList})*`;
  }

  const rel = toPosixRelative(absPath);
  if (rel.startsWith('packages/') || rel.startsWith('apps/')) {
    const [kind, name] = rel.split('/');
    return ` *(internal to \`${kind}/${name}\`)*`;
  }
  return '';
}

function formatVariableDeclEntry(
  sourceFile: ts.SourceFile,
  decl: ts.VariableDeclaration,
  isConst: boolean,
  hasExplicitDoc: boolean,
  line: number,
  doc: string,
  targetNames?: Set<string>,
): string | null {
  if (!ts.isIdentifier(decl.name) || decl.name.text.startsWith('_')) return null;
  if (targetNames && !targetNames.has(decl.name.text)) return null;

  const init = decl.initializer;
  if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
    return `- \`${formatExportedArrowOrFnVar(sourceFile, decl, init)}\` (L${line}) — ${doc}`;
  }
  if (isConst && (decl.name.text.endsWith('Schema') || hasExplicitDoc)) {
    return `- \`${formatExportedConstVar(sourceFile, decl)}\` (L${line}) — ${doc}`;
  }
  return null;
}

function collectVariableEntries(
  sourceFile: ts.SourceFile,
  stmt: ts.VariableStatement,
  targetNames?: Set<string>,
): string[] {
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
      targetNames,
    );
    if (entry) entries.push(entry);
  }
  return entries;
}

function collectFunctionEntry(
  sourceFile: ts.SourceFile,
  stmt: ts.FunctionDeclaration,
  overloadedFunctions: Set<string>,
  targetNames?: Set<string>,
): string[] {
  const fnName = stmt.name?.getText(sourceFile);
  if (fnName?.startsWith('_') || (stmt.body && fnName && overloadedFunctions.has(fnName))) {
    return [];
  }
  if (targetNames && (!fnName || !targetNames.has(fnName))) return [];
  const line = getLineNumber(sourceFile, stmt);
  const doc = formatDocOrFallback(extractExplicitJsDocLine(sourceFile, stmt));
  return [`- \`${formatFunctionDecl(sourceFile, stmt)}\` (L${line}) — ${doc}`];
}

function collectTypeLikeEntry(
  sourceFile: ts.SourceFile,
  stmt: ts.InterfaceDeclaration | ts.TypeAliasDeclaration | ts.EnumDeclaration,
  targetNames?: Set<string>,
): string[] {
  const name = stmt.name.getText(sourceFile);
  if (name.startsWith('_')) return [];
  if (targetNames && !targetNames.has(name)) return [];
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

function collectClassEntry(
  sourceFile: ts.SourceFile,
  stmt: ts.ClassDeclaration,
  targetNames?: Set<string>,
): string[] {
  const className = stmt.name?.getText(sourceFile);
  if (className?.startsWith('_')) return [];
  if (targetNames && (!className || !targetNames.has(className))) return [];
  const line = getLineNumber(sourceFile, stmt);
  const doc = formatDocOrFallback(extractExplicitJsDocLine(sourceFile, stmt));
  return [
    `- \`${formatClassHeader(sourceFile, stmt)}\` (L${line}) — ${doc}`,
    ...extractClassMemberEntries(sourceFile, stmt),
  ];
}

function collectStatementEntries(
  sourceFile: ts.SourceFile,
  stmt: ts.Statement,
  overloadedFunctions: Set<string>,
  targetNames?: Set<string>,
): string[] {
  if (!isExported(stmt)) return [];
  if (ts.isFunctionDeclaration(stmt)) {
    return collectFunctionEntry(sourceFile, stmt, overloadedFunctions, targetNames);
  }
  if (ts.isVariableStatement(stmt)) return collectVariableEntries(sourceFile, stmt, targetNames);
  if (ts.isClassDeclaration(stmt)) return collectClassEntry(sourceFile, stmt, targetNames);

  if (
    ts.isInterfaceDeclaration(stmt) ||
    ts.isTypeAliasDeclaration(stmt) ||
    ts.isEnumDeclaration(stmt)
  ) {
    return collectTypeLikeEntry(sourceFile, stmt, targetNames);
  }
  return [];
}

function collectOverloadedFunctions(sourceFile: ts.SourceFile): Set<string> {
  const overloaded = new Set<string>();
  for (const stmt of sourceFile.statements) {
    if (ts.isFunctionDeclaration(stmt) && isExported(stmt) && !stmt.body && stmt.name) {
      overloaded.add(stmt.name.getText(sourceFile));
    }
  }
  return overloaded;
}

function collectFileDirectEntries(sourceFile: ts.SourceFile, targetNames?: Set<string>): string[] {
  const overloadedFunctions = collectOverloadedFunctions(sourceFile);
  const entries: string[] = [];
  for (const stmt of sourceFile.statements) {
    entries.push(...collectStatementEntries(sourceFile, stmt, overloadedFunctions, targetNames));
  }
  return entries;
}

function collectSingleReexport(
  filePath: string,
  stmt: ts.Statement,
  sourceCache: Map<string, ts.SourceFile>,
): string[] {
  if (!ts.isExportDeclaration(stmt) || !stmt.moduleSpecifier) return [];
  if (!ts.isStringLiteral(stmt.moduleSpecifier)) return [];
  if (!stmt.exportClause || !ts.isNamedExports(stmt.exportClause)) return [];

  const targetPath = resolveRelativeImport(filePath, stmt.moduleSpecifier.text);
  if (!targetPath) return [];

  const targetNames = new Set(
    stmt.exportClause.elements.map((el) => (el.propertyName ? el.propertyName.text : el.name.text)),
  );
  const targetSource = getSourceFile(targetPath, sourceCache);
  return collectFileDirectEntries(targetSource, targetNames);
}

function collectReexportEntries(
  filePath: string,
  sourceFile: ts.SourceFile,
  sourceCache: Map<string, ts.SourceFile>,
): string[] {
  const baseName = path.basename(filePath);
  if (baseName === 'index.ts' || baseName === 'index.tsx') return [];

  const entries: string[] = [];
  for (const stmt of sourceFile.statements) {
    entries.push(...collectSingleReexport(filePath, stmt, sourceCache));
  }
  return entries;
}

function collectFileEntries(filePath: string, sourceCache: Map<string, ts.SourceFile>): string[] {
  const sourceFile = getSourceFile(filePath, sourceCache);
  return [
    ...collectFileDirectEntries(sourceFile),
    ...collectReexportEntries(filePath, sourceFile, sourceCache),
  ];
}

interface MissingJsDocItem {
  fileRel: string;
  entry: string;
}

function buildCatalogMarkdown(roots: string[]): {
  content: string;
  symbolCount: number;
  fileCount: number;
  missingJsDoc: MissingJsDocItem[];
} {
  const files = collectSourceFiles(roots);
  const sourceCache = new Map<string, ts.SourceFile>();
  const fileToPackages = collectPublicPackageMap(sourceCache);
  const sections: string[] = [
    '# Symbol Catalog',
    '',
    '> Auto-generated by `scripts/gen-catalog.ts`. Do not edit manually.',
    '> Read this catalog BEFORE creating new helpers, types, schemas, or UI primitives.',
    '',
  ];

  let symbolCount = 0;
  const missingJsDoc: MissingJsDocItem[] = [];
  for (const filePath of files) {
    const entries = collectFileEntries(filePath, sourceCache);
    if (entries.length === 0) continue;
    const fileRel = toPosixRelative(filePath);
    const tag = formatSectionTag(filePath, fileToPackages);
    symbolCount += entries.length;
    for (const entry of entries) {
      if (entry.includes('(no JSDoc)')) {
        missingJsDoc.push({ fileRel, entry });
      }
    }
    sections.push(`## \`${fileRel}\`${tag}`, ...entries, '');
  }

  if (symbolCount === 0) {
    sections.push('_No exported symbols found._', '');
  }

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

function reportMissingJsDoc(missingJsDoc: MissingJsDocItem[]): boolean {
  if (missingJsDoc.length === 0) return false;
  console.error(`\nERROR: ${missingJsDoc.length} exported symbol(s) are missing JSDoc:`);
  for (const item of missingJsDoc) {
    console.error(`  - [${item.fileRel}] ${item.entry}`);
  }
  return true;
}

function runCheckMode(
  outputPath: string,
  outputRel: string,
  content: string,
  symbolCount: number,
  fileCount: number,
  missingJsDoc: MissingJsDocItem[],
  strictJsdoc: boolean,
): void {
  if (!fs.existsSync(outputPath)) {
    console.error(`ERROR: ${outputRel} does not exist. Run catalog generation first.`);
    process.exit(1);
  }
  const actualNormalized = fs.readFileSync(outputPath, 'utf-8').replace(/\r\n/g, '\n');
  const hasDrift = actualNormalized !== content;
  if (hasDrift) {
    reportDrift(actualNormalized, content, outputRel);
  }
  const hasMissingJsDoc = strictJsdoc && reportMissingJsDoc(missingJsDoc);
  if (hasDrift || hasMissingJsDoc) {
    process.exit(1);
  }
  console.log(`OK: ${outputRel} is up to date (${symbolCount} entries across ${fileCount} files).`);
}

function run(options: CliOptions): void {
  const outputPath = path.resolve(process.cwd(), options.output);
  const outputRel = toPosixRelative(outputPath);
  const { content, symbolCount, fileCount, missingJsDoc } = buildCatalogMarkdown(options.roots);

  if (options.check) {
    runCheckMode(
      outputPath,
      outputRel,
      content,
      symbolCount,
      fileCount,
      missingJsDoc,
      options.strictJsdoc,
    );
    return;
  }

  fs.writeFileSync(outputPath, content, 'utf-8');
  console.log(`Generated ${outputRel} (${symbolCount} entries across ${fileCount} scanned files).`);
  if (options.strictJsdoc && reportMissingJsDoc(missingJsDoc)) {
    process.exit(1);
  }
}

run(parseCliArgs(process.argv.slice(2)));

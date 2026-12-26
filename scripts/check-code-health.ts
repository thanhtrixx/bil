#!/usr/bin/env node
/**
 * Standalone TypeScript AST + static code-health checker for BIL.
 *
 * Checks:
 *   1. i18n parity between `vi` and `en` in UI_COPY
 *   2. Engine purity (no `Math.random` in packages/engine/src)
 *   3. Scene-3D GPU hygiene (no React useState setter or `.setState(` inside `useFrame`)
 *   4. Public catalog coverage (all `packages/<pkg>/src/index.ts` exports appear in SYMBOL_CATALOG.md)
 *   5. File-size ratchet (450-line default cap + explicit temporary ratchet for legacy large files)
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import ts from 'typescript';

const DEFAULT_MAX_LINES = 450;

const FILE_SIZE_RATCHET: Record<string, number> = {
  'packages/ui/src/components/_internal/AuctionParts.tsx': 786,
  'packages/ui/src/components/_internal/TradeParts.tsx': 750,
  'packages/ui/src/components/_internal/HudActionDock.tsx': 657,
  'packages/scene-3d/src/board/CenterDiorama.tsx': 639,
  'packages/ui/src/components/LobbyScreen.tsx': 574,
  'packages/ui/src/components/_internal/PropertyManagerParts.tsx': 596,
  'packages/ui/src/components/TradeModal.tsx': 569,
  'packages/engine/src/rules/trade.ts': 545,
  'packages/ui/src/components/OnlineLobbyPanel.tsx': 472,
  'packages/engine/src/reducer/_internal/handlers.ts': 486,
  'packages/ui/src/components/_internal/eventFormatters.ts': 467,
  'packages/scene-3d/src/board/_internal/landmarkBatcherGen2.ts': 464,
  'apps/worker/src/GameRoomDO.ts': 459,
  'packages/ui/src/components/_internal/HudTopBar.tsx': 453,
};

const FILE_SIZE_EXCLUDED_REL = new Set([
  'packages/ui/src/i18n/translations.ts',
  'packages/engine/src/maps/vietnam.ts',
  'packages/engine/src/maps/international.ts',
  'packages/engine/src/maps/cards.ts',
]);

const FILE_SIZE_EXCLUDED_BASENAMES = new Set([
  'worker-configuration.d.ts',
  'vietnamLandmarksGen2.ts',
  'worldLandmarksGen2.ts',
  'landmarkMaterialsGen2.ts',
]);

function toPosixRel(filePath: string): string {
  return path.relative(process.cwd(), filePath).split(path.sep).join('/');
}

function parseTsFile(filePath: string): ts.SourceFile {
  const text = fs.readFileSync(filePath, 'utf-8');
  const kind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  return ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, kind);
}

function visitDirEntry(
  full: string,
  entry: fs.Dirent,
  extensions: Set<string>,
  skipTests: boolean,
  out: string[],
): void {
  if (entry.isDirectory()) {
    if (entry.name === 'node_modules' || entry.name === 'dist') return;
    if (skipTests && entry.name === '__tests__') return;
    collectFiles(full, extensions, skipTests, out);
    return;
  }
  if (entry.isFile() && extensions.has(path.extname(entry.name))) {
    out.push(full);
  }
}

function collectFiles(
  dirPath: string,
  extensions: Set<string>,
  skipTests: boolean,
  out: string[] = [],
): string[] {
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    visitDirEntry(path.join(dirPath, entry.name), entry, extensions, skipTests, out);
  }
  return out;
}

function unwrapExpression(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isParenthesizedExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function getPropertyKeyName(name: ts.PropertyName): string | null {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return null;
}

function visitObjectProperty(
  prop: ts.ObjectLiteralElementLike,
  prefix: string,
  out: Map<string, string>,
): void {
  if (!ts.isPropertyAssignment(prop)) return;
  const key = getPropertyKeyName(prop.name);
  if (!key) return;
  const fullKey = prefix ? `${prefix}.${key}` : key;
  const init = unwrapExpression(prop.initializer);
  if (ts.isObjectLiteralExpression(init)) {
    flattenObjectLiteral(init, fullKey, out);
  } else if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) {
    out.set(fullKey, init.text);
  }
}

function flattenObjectLiteral(
  obj: ts.ObjectLiteralExpression,
  prefix: string,
  out: Map<string, string>,
): void {
  for (const prop of obj.properties) {
    visitObjectProperty(prop, prefix, out);
  }
}

function extractUiCopyFromStmt(stmt: ts.Statement): ts.ObjectLiteralExpression | null {
  if (!ts.isVariableStatement(stmt)) return null;
  for (const decl of stmt.declarationList.declarations) {
    if (ts.isIdentifier(decl.name) && decl.name.text === 'UI_COPY' && decl.initializer) {
      const unwrapped = unwrapExpression(decl.initializer);
      if (ts.isObjectLiteralExpression(unwrapped)) return unwrapped;
    }
  }
  return null;
}

function findUiCopyObject(sourceFile: ts.SourceFile): ts.ObjectLiteralExpression | null {
  for (const stmt of sourceFile.statements) {
    const found = extractUiCopyFromStmt(stmt);
    if (found) return found;
  }
  return null;
}

function getLanguageDict(
  uiCopy: ts.ObjectLiteralExpression,
  lang: string,
): Map<string, string> | null {
  for (const prop of uiCopy.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    if (getPropertyKeyName(prop.name) !== lang) continue;
    const init = unwrapExpression(prop.initializer);
    if (!ts.isObjectLiteralExpression(init)) return null;
    const map = new Map<string, string>();
    flattenObjectLiteral(init, '', map);
    return map;
  }
  return null;
}

function diffLangDict(
  source: Map<string, string>,
  other: Map<string, string>,
  sourceLang: string,
  otherLang: string,
): string[] {
  const errors: string[] = [];
  for (const [key, val] of source) {
    if (!other.has(key)) {
      errors.push(`[i18n] Key "${key}" exists in ${sourceLang} but is missing in ${otherLang}`);
    }
    if (val.trim().length === 0) {
      errors.push(`[i18n] Key "${key}" in ${sourceLang} has an empty string`);
    }
  }
  return errors;
}

function checkI18nParity(): string[] {
  const filePath = path.resolve(process.cwd(), 'packages/ui/src/i18n/translations.ts');
  const sourceFile = parseTsFile(filePath);
  const uiCopy = findUiCopyObject(sourceFile);
  if (!uiCopy) return ['[i18n] Could not locate UI_COPY object literal in translations.ts'];

  const viMap = getLanguageDict(uiCopy, 'vi');
  const enMap = getLanguageDict(uiCopy, 'en');
  if (!viMap || !enMap) return ['[i18n] UI_COPY must define both `vi` and `en` object literals'];

  return [...diffLangDict(viMap, enMap, 'vi', 'en'), ...diffLangDict(enMap, viMap, 'en', 'vi')];
}

function isMathRandomNode(node: ts.Node): boolean {
  if (ts.isPropertyAccessExpression(node)) {
    return (
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'Math' &&
      node.name.text === 'random'
    );
  }
  if (ts.isElementAccessExpression(node)) {
    return (
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'Math' &&
      ts.isStringLiteral(node.argumentExpression) &&
      node.argumentExpression.text === 'random'
    );
  }
  return false;
}

function checkEnginePurity(): string[] {
  const engineRoot = path.resolve(process.cwd(), 'packages/engine/src');
  const files = collectFiles(engineRoot, new Set(['.ts']), true);
  const errors: string[] = [];

  for (const filePath of files) {
    const sourceFile = parseTsFile(filePath);
    const visit = (node: ts.Node): void => {
      if (isMathRandomNode(node)) {
        const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
        errors.push(`[engine-purity] Math.random found at ${toPosixRel(filePath)}:${line}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
  return errors;
}

function isUseStateCall(expr: ts.Expression): boolean {
  if (!ts.isCallExpression(expr)) return false;
  if (ts.isIdentifier(expr.expression)) return expr.expression.text === 'useState';
  if (ts.isPropertyAccessExpression(expr.expression)) {
    return expr.expression.name.text === 'useState';
  }
  return false;
}

function collectUseStateSetters(sourceFile: ts.SourceFile): Set<string> {
  const setters = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      isUseStateCall(node.initializer) &&
      ts.isArrayBindingPattern(node.name)
    ) {
      const setterEl = node.name.elements[1];
      if (setterEl && ts.isBindingElement(setterEl) && ts.isIdentifier(setterEl.name)) {
        setters.add(setterEl.name.text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return setters;
}

function isUseFrameCall(node: ts.CallExpression): boolean {
  if (ts.isIdentifier(node.expression)) return node.expression.text === 'useFrame';
  if (ts.isPropertyAccessExpression(node.expression)) {
    return node.expression.name.text === 'useFrame';
  }
  return false;
}

function getForbiddenStateCallName(call: ts.CallExpression, setters: Set<string>): string | null {
  if (ts.isIdentifier(call.expression) && setters.has(call.expression.text)) {
    return call.expression.text;
  }
  if (ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'setState') {
    return `${call.expression.getText()}.setState`;
  }
  return null;
}

function scanUseFrameCallbacks(
  sourceFile: ts.SourceFile,
  setters: Set<string>,
  fileRel: string,
): string[] {
  const errors: string[] = [];
  const scanInsideCallback = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const badName = getForbiddenStateCallName(node, setters);
      if (badName) {
        const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
        errors.push(`[gpu-hygiene] ${badName}() called inside useFrame at ${fileRel}:${line}`);
      }
    }
    ts.forEachChild(node, scanInsideCallback);
  };

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && isUseFrameCall(node)) {
      for (const arg of node.arguments) {
        scanInsideCallback(arg);
      }
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return errors;
}

function checkScene3dGpuHygiene(): string[] {
  const sceneRoot = path.resolve(process.cwd(), 'packages/scene-3d/src');
  const files = collectFiles(sceneRoot, new Set(['.ts', '.tsx']), true);
  const errors: string[] = [];

  for (const filePath of files) {
    const sourceFile = parseTsFile(filePath);
    const setters = collectUseStateSetters(sourceFile);
    errors.push(...scanUseFrameCallbacks(sourceFile, setters, toPosixRel(filePath)));
  }
  return errors;
}

function extractNamedExportNames(stmt: ts.Statement): string[] {
  if (!ts.isExportDeclaration(stmt) || !stmt.exportClause) return [];
  if (!ts.isNamedExports(stmt.exportClause)) return [];
  return stmt.exportClause.elements.map((el) =>
    el.propertyName ? el.propertyName.text : el.name.text,
  );
}

function collectPublicIndexExports(indexPath: string): string[] {
  if (!fs.existsSync(indexPath)) return [];
  const sourceFile = parseTsFile(indexPath);
  const names: string[] = [];
  for (const stmt of sourceFile.statements) {
    names.push(...extractNamedExportNames(stmt));
  }
  return names;
}

function findPackageIndexFiles(): string[] {
  const packagesDir = path.resolve(process.cwd(), 'packages');
  const indexFiles: string[] = [];
  for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(packagesDir, entry.name, 'src', 'index.ts');
    if (fs.existsSync(candidate)) indexFiles.push(candidate);
  }
  const primitivesIndex = path.join(packagesDir, 'ui', 'src', 'primitives', 'index.ts');
  if (fs.existsSync(primitivesIndex)) indexFiles.push(primitivesIndex);
  return indexFiles;
}

function checkIndexExportsInCatalog(indexFile: string, catalogText: string): string[] {
  const rel = toPosixRel(indexFile);
  const errors: string[] = [];
  for (const symbolName of collectPublicIndexExports(indexFile)) {
    const pattern = new RegExp(`\\b${symbolName}\\b`);
    if (!pattern.test(catalogText)) {
      errors.push(
        `[catalog-coverage] Public export "${symbolName}" from ${rel} missing in SYMBOL_CATALOG.md`,
      );
    }
  }
  return errors;
}

function checkPublicCatalogCoverage(): string[] {
  const catalogPath = path.resolve(process.cwd(), 'SYMBOL_CATALOG.md');
  if (!fs.existsSync(catalogPath)) {
    return ['[catalog-coverage] SYMBOL_CATALOG.md does not exist'];
  }
  const catalogText = fs
    .readFileSync(catalogPath, 'utf-8')
    .split('\n')
    .filter((line) => line.startsWith('- `'))
    .join('\n');

  const errors: string[] = [];
  for (const indexFile of findPackageIndexFiles()) {
    errors.push(...checkIndexExportsInCatalog(indexFile, catalogText));
  }
  return errors;
}

function countFileLines(filePath: string): number {
  const content = fs.readFileSync(filePath, 'utf-8');
  if (content.length === 0) return 0;
  return content.split('\n').length - (content.endsWith('\n') ? 1 : 0);
}

function collectWorkspaceSourceFiles(): string[] {
  const roots: string[] = [];
  for (const parent of ['packages', 'apps']) {
    const parentDir = path.resolve(process.cwd(), parent);
    if (!fs.existsSync(parentDir)) continue;
    for (const entry of fs.readdirSync(parentDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        roots.push(path.join(parentDir, entry.name, 'src'));
      }
    }
  }
  const files: string[] = [];
  for (const root of roots) {
    collectFiles(root, new Set(['.ts', '.tsx']), true, files);
  }
  return files;
}

function checkFileSizeRatchet(): string[] {
  const files = collectWorkspaceSourceFiles();
  const errors: string[] = [];

  for (const filePath of files) {
    const rel = toPosixRel(filePath);
    const base = path.basename(filePath);
    if (FILE_SIZE_EXCLUDED_REL.has(rel) || FILE_SIZE_EXCLUDED_BASENAMES.has(base)) {
      continue;
    }
    const maxLines = FILE_SIZE_RATCHET[rel] ?? DEFAULT_MAX_LINES;
    const actualLines = countFileLines(filePath);
    if (actualLines > maxLines) {
      errors.push(`[file-size] ${rel} has ${actualLines} lines (limit: ${maxLines})`);
    }
  }
  return errors;
}

function main(): void {
  const allErrors = [
    ...checkI18nParity(),
    ...checkEnginePurity(),
    ...checkScene3dGpuHygiene(),
    ...checkPublicCatalogCoverage(),
    ...checkFileSizeRatchet(),
  ];

  if (allErrors.length > 0) {
    console.error(`ERROR: Code health check failed with ${allErrors.length} issue(s):`);
    for (const err of allErrors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    'OK: All code health checks passed (i18n, engine purity, GPU hygiene, catalog coverage, file-size ratchet).',
  );
}

main();

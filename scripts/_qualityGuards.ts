import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import * as ts from 'typescript/ast';
import {
  collectFiles,
  collectWorkspaceDirs,
  getNodeModifiers,
  PACKAGE_ENTRY_POINTS,
  parseTsFile,
  toPosixRel,
  walkAst,
} from '#ast-utils';

type SfCache = Map<string, ts.SourceFile>;
type ForwardMap = Map<string, Map<string, { pkgName: string; symbol: string }[]>>;
type StarForwardMap = Map<string, Set<string>>;
type ForwardGraph = { named: ForwardMap; star: StarForwardMap };
type UsageMap = Map<string, Set<string>>;
type BarrelLookups = {
  pkgToAbs: Map<string, string>;
  absToPkg: Map<string, string>;
  pkgToRel: Map<string, string>;
};
type PackageRef = { pkgName: string; symbol: string };

const TS_AND_TSX = new Set(['.ts', '.tsx']);
const TSX_ONLY = new Set(['.tsx']);
const SKIP_TEST_FILE = /\.(test|spec|d)\.[cm]?tsx?$/;

const ENFORCED_BARRELS = new Set(['@bil/shared', '@bil/audio', '@bil/scene-3d/tabletop']);
const BARREL_EXTERNAL_ALLOWLIST: Record<string, ReadonlySet<string>> = {};

const SHARED_GAMES_DIR = 'apps/web/src/games/shared';
const SHARED_TEST_ALLOWLIST: ReadonlySet<string> = new Set();

const DEFAULT_MAX_TSX_COMPLEXITY = 90;
const MAX_COMPLEXITY_SLACK = 15;

const TSX_COMPLEXITY_RATCHET: Record<string, number> = {};

const HOOK_NAME_RE = /^use[A-Z]/;

const BRANCH_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ConditionalExpression,
  ts.SyntaxKind.CaseClause,
  ts.SyntaxKind.CatchClause,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
]);

const LOGICAL_OPS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

function hasExportModifier(node: ts.Node): boolean {
  return Boolean(getNodeModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
}

function resolveLocalModule(fromAbs: string, spec: string): string | null {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return null;
  const base = path.resolve(path.dirname(fromAbs), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  return candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
}

function getValueNamedImport(stmt: ts.Statement): { spec: string; clause: ts.ImportClause } | null {
  if (
    !ts.isImportDeclaration(stmt) ||
    !stmt.importClause ||
    stmt.importClause.phaseModifier === ts.SyntaxKind.TypeKeyword
  ) {
    return null;
  }
  if (!ts.isStringLiteral(stmt.moduleSpecifier)) return null;
  return { spec: stmt.moduleSpecifier.text, clause: stmt.importClause };
}

function getValueNamedExport(
  stmt: ts.Statement,
): { spec: string | null; elements: readonly ts.ExportSpecifier[] } | null {
  if (!ts.isExportDeclaration(stmt) || stmt.isTypeOnly) return null;
  if (!stmt.exportClause || !ts.isNamedExports(stmt.exportClause)) return null;
  const spec =
    stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)
      ? stmt.moduleSpecifier.text
      : null;
  return { spec, elements: stmt.exportClause.elements.filter((el) => !el.isTypeOnly) };
}

function getStarExportSpec(stmt: ts.Statement): string | null {
  if (!ts.isExportDeclaration(stmt) || stmt.isTypeOnly || stmt.exportClause) return null;
  return stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)
    ? stmt.moduleSpecifier.text
    : null;
}

function origSpecName(el: ts.ImportSpecifier | ts.ExportSpecifier): string {
  return el.propertyName ? el.propertyName.text : el.name.text;
}

function collectDeclValueNames(stmt: ts.Statement): string[] {
  if (!hasExportModifier(stmt)) return [];
  if (
    (ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt) || ts.isEnumDeclaration(stmt)) &&
    stmt.name
  ) {
    return [stmt.name.text];
  }
  if (!ts.isVariableStatement(stmt)) return [];
  return stmt.declarationList.declarations
    .filter((d) => ts.isIdentifier(d.name))
    .map((d) => (d.name as ts.Identifier).text);
}

function collectStmtValueExports(
  stmt: ts.Statement,
  fromAbs: string,
  cache?: SfCache,
  visited?: Set<string>,
): string[] {
  const starSpec = getStarExportSpec(stmt);
  if (starSpec) {
    const local = resolveLocalModule(fromAbs, starSpec);
    if (!local || visited?.has(local)) return [];
    return collectValueExports(parseTsFile(local, cache), cache, visited);
  }
  const named = getValueNamedExport(stmt);
  if (named) return named.elements.map((el) => el.name.text);
  return collectDeclValueNames(stmt);
}

function collectValueExports(
  sf: ts.SourceFile,
  cache?: SfCache,
  visited = new Set<string>(),
): string[] {
  const abs = path.resolve(sf.fileName);
  if (visited.has(abs)) return [];
  visited.add(abs);
  return Array.from(
    new Set(sf.statements.flatMap((stmt) => collectStmtValueExports(stmt, abs, cache, visited))),
  );
}

function buildBarrelLookups(): BarrelLookups {
  const pkgToAbs = new Map<string, string>();
  const absToPkg = new Map<string, string>();
  const pkgToRel = new Map<string, string>();
  for (const { pkgName, entryFile } of PACKAGE_ENTRY_POINTS) {
    const abs = path.resolve(process.cwd(), entryFile);
    pkgToAbs.set(pkgName, abs);
    absToPkg.set(abs, pkgName);
    pkgToRel.set(pkgName, entryFile);
  }
  return { pkgToAbs, absToPkg, pkgToRel };
}

function resolveBarrelTarget(
  fromAbs: string,
  spec: string,
  pkgToAbs: Map<string, string>,
  absToPkg: Map<string, string>,
): string | null {
  if (pkgToAbs.has(spec)) return spec;
  const resolved = resolveLocalModule(fromAbs, spec);
  return resolved ? (absToPkg.get(resolved) ?? null) : null;
}

function addUsedSymbol(used: UsageMap, pkgName: string, sym: string): void {
  const set = used.get(pkgName) ?? new Set<string>();
  set.add(sym);
  used.set(pkgName, set);
}

function addForwardEdge(
  forwards: ForwardMap,
  srcPkg: string,
  exportedSym: string,
  dstPkg: string,
  origSym: string,
): void {
  const bySym = forwards.get(srcPkg) ?? new Map<string, { pkgName: string; symbol: string }[]>();
  const list = bySym.get(exportedSym) ?? [];
  list.push({ pkgName: dstPkg, symbol: origSym });
  bySym.set(exportedSym, list);
  forwards.set(srcPkg, bySym);
}

function addStarForward(star: StarForwardMap, srcPkg: string, dstPkg: string): void {
  const set = star.get(srcPkg) ?? new Set<string>();
  set.add(dstPkg);
  star.set(srcPkg, set);
}

function recordStarForward(
  srcPkg: string,
  entryAbs: string,
  starSpec: string,
  lookups: BarrelLookups,
  graph: ForwardGraph,
  cache: SfCache,
  visited: Set<string>,
): void {
  const dstPkg = resolveBarrelTarget(entryAbs, starSpec, lookups.pkgToAbs, lookups.absToPkg);
  if (dstPkg) {
    addStarForward(graph.star, srcPkg, dstPkg);
    return;
  }
  const local = resolveLocalModule(entryAbs, starSpec);
  if (local && !visited.has(local)) {
    recordBarrelForwardsForFile(srcPkg, local, lookups, graph, cache, visited);
  }
}

function recordNamedForward(
  srcPkg: string,
  abs: string,
  exp: { spec: string; elements: readonly ts.ExportSpecifier[] },
  lookups: BarrelLookups,
  named: ForwardMap,
): void {
  const dstPkg = resolveBarrelTarget(abs, exp.spec, lookups.pkgToAbs, lookups.absToPkg);
  if (!dstPkg) return;
  for (const el of exp.elements) {
    addForwardEdge(named, srcPkg, el.name.text, dstPkg, origSpecName(el));
  }
}

function recordBarrelForwardsForFile(
  srcPkg: string,
  entryAbs: string,
  lookups: BarrelLookups,
  graph: ForwardGraph,
  cache: SfCache,
  visited: Set<string>,
): void {
  const abs = path.resolve(entryAbs);
  if (visited.has(abs) || !fs.existsSync(abs)) return;
  visited.add(abs);
  for (const stmt of parseTsFile(abs, cache).statements) {
    const starSpec = getStarExportSpec(stmt);
    if (starSpec) {
      recordStarForward(srcPkg, abs, starSpec, lookups, graph, cache, visited);
      continue;
    }
    const exp = getValueNamedExport(stmt);
    if (exp?.spec) {
      recordNamedForward(
        srcPkg,
        abs,
        { spec: exp.spec, elements: exp.elements },
        lookups,
        graph.named,
      );
    }
  }
}

function collectBarrelForwards(lookups: BarrelLookups, cache: SfCache): ForwardGraph {
  const graph: ForwardGraph = { named: new Map(), star: new Map() };
  for (const [srcPkg, entryAbs] of lookups.pkgToAbs) {
    recordBarrelForwardsForFile(srcPkg, entryAbs, lookups, graph, cache, new Set());
  }
  return graph;
}

function recordNamedImport(named: ts.NamedImports, targetPkg: string, used: UsageMap): void {
  for (const el of named.elements) {
    if (!el.isTypeOnly) addUsedSymbol(used, targetPkg, origSpecName(el));
  }
}

function recordDestructuredNamespace(
  node: ts.Node,
  nsTargets: Map<string, string>,
  used: UsageMap,
): void {
  if (!ts.isVariableDeclaration(node) || !ts.isObjectBindingPattern(node.name)) return;
  if (!node.initializer || !ts.isIdentifier(node.initializer)) return;
  const pkg = nsTargets.get(node.initializer.text);
  if (!pkg) return;
  for (const el of node.name.elements) {
    const key = el.propertyName ?? el.name;
    if (key && ts.isIdentifier(key)) addUsedSymbol(used, pkg, key.text);
  }
}

function visitNamespaceNode(node: ts.Node, nsTargets: Map<string, string>, used: UsageMap): void {
  if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
    const pkg = nsTargets.get(node.expression.text);
    if (pkg) addUsedSymbol(used, pkg, node.name.text);
  }
  recordDestructuredNamespace(node, nsTargets, used);
}

function collectNamespaceUsages(
  sf: ts.SourceFile,
  nsTargets: Map<string, string>,
  used: UsageMap,
): void {
  if (nsTargets.size === 0) return;
  walkAst(sf, (n) => {
    visitNamespaceNode(n, nsTargets, used);
    return undefined;
  });
}

function isInsideBarrelDir(absFile: string, entryAbs: string): boolean {
  const dir = path.dirname(entryAbs);
  return absFile === entryAbs || absFile.startsWith(`${dir}${path.sep}`);
}

function recordImportBindings(
  clause: ts.ImportClause,
  targetPkg: string,
  used: UsageMap,
  nsTargets: Map<string, string>,
): void {
  const bindings = clause.namedBindings;
  if (!bindings) return;
  if (ts.isNamedImports(bindings)) recordNamedImport(bindings, targetPkg, used);
  else nsTargets.set(bindings.name.text, targetPkg);
}

function resolveExternalBarrelTarget(
  absFile: string,
  spec: string,
  lookups: BarrelLookups,
): string | null {
  const targetPkg = resolveBarrelTarget(absFile, spec, lookups.pkgToAbs, lookups.absToPkg);
  if (!targetPkg) return null;
  const entryAbs = lookups.pkgToAbs.get(targetPkg);
  return entryAbs && !isInsideBarrelDir(absFile, entryAbs) ? targetPkg : null;
}

function recordNamedReExport(
  stmt: ts.Statement,
  absFile: string,
  lookups: BarrelLookups,
  used: UsageMap,
): void {
  const exp = getValueNamedExport(stmt);
  if (!exp?.spec) return;
  const targetPkg = resolveExternalBarrelTarget(absFile, exp.spec, lookups);
  if (!targetPkg) return;
  for (const el of exp.elements) addUsedSymbol(used, targetPkg, origSpecName(el));
}

function recordReExportStatement(
  stmt: ts.Statement,
  absFile: string,
  lookups: BarrelLookups,
  used: UsageMap,
  cache: SfCache,
): void {
  const starSpec = getStarExportSpec(stmt);
  if (!starSpec) {
    recordNamedReExport(stmt, absFile, lookups, used);
    return;
  }
  const targetPkg = resolveExternalBarrelTarget(absFile, starSpec, lookups);
  const entryAbs = targetPkg ? lookups.pkgToAbs.get(targetPkg) : undefined;
  if (!targetPkg || !entryAbs) return;
  for (const sym of collectValueExports(parseTsFile(entryAbs, cache), cache)) {
    addUsedSymbol(used, targetPkg, sym);
  }
}

function scanFileBarrelImports(
  sf: ts.SourceFile,
  absFile: string,
  lookups: BarrelLookups,
  used: UsageMap,
  cache: SfCache,
): void {
  const nsTargets = new Map<string, string>();
  for (const stmt of sf.statements) {
    const imp = getValueNamedImport(stmt);
    if (!imp) {
      if (!lookups.absToPkg.has(absFile)) {
        recordReExportStatement(stmt, absFile, lookups, used, cache);
      }
      continue;
    }
    const targetPkg = resolveExternalBarrelTarget(absFile, imp.spec, lookups);
    if (targetPkg) recordImportBindings(imp.clause, targetPkg, used, nsTargets);
  }
  collectNamespaceUsages(sf, nsTargets, used);
}

function enqueueForwardTarget(
  used: UsageMap,
  queue: PackageRef[],
  pkgName: string,
  symbol: string,
): void {
  if (used.get(pkgName)?.has(symbol)) return;
  addUsedSymbol(used, pkgName, symbol);
  queue.push({ pkgName, symbol });
}

function propagateStep(
  cur: PackageRef,
  graph: ForwardGraph,
  used: UsageMap,
  queue: PackageRef[],
): void {
  for (const target of graph.named.get(cur.pkgName)?.get(cur.symbol) ?? []) {
    enqueueForwardTarget(used, queue, target.pkgName, target.symbol);
  }
  for (const dstPkg of graph.star.get(cur.pkgName) ?? []) {
    enqueueForwardTarget(used, queue, dstPkg, cur.symbol);
  }
}

function propagateForwards(used: UsageMap, graph: ForwardGraph): void {
  const queue: PackageRef[] = [];
  for (const [pkgName, syms] of used) {
    for (const symbol of syms) queue.push({ pkgName, symbol });
  }
  while (queue.length > 0) {
    propagateStep(queue.pop()!, graph, used, queue);
  }
}

function findUnusedBarrelExports(
  pkgName: string,
  lookups: BarrelLookups,
  used: UsageMap,
  cache: SfCache,
): string[] {
  const entryAbs = lookups.pkgToAbs.get(pkgName);
  if (!entryAbs || !fs.existsSync(entryAbs)) return [];
  const allow = BARREL_EXTERNAL_ALLOWLIST[pkgName];
  const usedSyms = used.get(pkgName);
  const rel = lookups.pkgToRel.get(pkgName);
  return collectValueExports(parseTsFile(entryAbs, cache), cache)
    .filter((sym) => !allow?.has(sym) && !usedSyms?.has(sym))
    .map(
      (sym) =>
        `[barrel-surface] ${rel} exports "${sym}" from ${pkgName} with no external value import`,
    );
}

/** Verify enforced public barrels have zero unimported external value exports. */
export function checkBarrelSurface(): string[] {
  const lookups = buildBarrelLookups();
  const cache: SfCache = new Map();
  const graph = collectBarrelForwards(lookups, cache);
  const used: UsageMap = new Map();
  const files = collectFiles(
    collectWorkspaceDirs().map((dir) => `${dir}/src`),
    {
      extensions: TS_AND_TSX,
      includeFile: (_abs, name) => !SKIP_TEST_FILE.test(name),
    },
  );
  for (const fp of files) {
    scanFileBarrelImports(parseTsFile(fp, cache), path.resolve(fp), lookups, used, cache);
  }
  propagateForwards(used, graph);
  return Array.from(ENFORCED_BARRELS).flatMap((pkgName) =>
    findUnusedBarrelExports(pkgName, lookups, used, cache),
  );
}

function hasRuntimeImportBinding(clause: ts.ImportClause | undefined): boolean {
  if (!clause) return true;
  if (clause.phaseModifier === ts.SyntaxKind.TypeKeyword) return false;
  if (clause.name) return true;
  const bindings = clause.namedBindings;
  if (!bindings) return false;
  return ts.isNamespaceImport(bindings) || bindings.elements.some((el) => !el.isTypeOnly);
}

function importsReact(sf: ts.SourceFile): boolean {
  return sf.statements.some(
    (s) =>
      ts.isImportDeclaration(s) &&
      ts.isStringLiteral(s.moduleSpecifier) &&
      s.moduleSpecifier.text === 'react' &&
      hasRuntimeImportBinding(s.importClause),
  );
}

function recordTestStatement(
  stmt: ts.Statement,
  testAbs: string,
  sharedIndexAbs: string,
  directFiles: Set<string>,
  sharedUsed: UsageMap,
  nsTargets: Map<string, string>,
): void {
  const imp = getValueNamedImport(stmt);
  if (!imp) return;
  const target = resolveLocalModule(testAbs, imp.spec);
  if (!target) return;
  if (!hasRuntimeImportBinding(imp.clause)) return;
  directFiles.add(target);
  if (target === sharedIndexAbs) {
    recordImportBindings(imp.clause, SHARED_GAMES_DIR, sharedUsed, nsTargets);
  }
}

function collectWebTestImports(
  testFiles: readonly string[],
  sharedIndexAbs: string,
  cache: SfCache,
): { directFiles: Set<string>; sharedSymbols: Set<string> } {
  const directFiles = new Set<string>();
  const sharedUsed: UsageMap = new Map();
  for (const fp of testFiles) {
    const abs = path.resolve(fp);
    const sf = parseTsFile(fp, cache);
    const nsTargets = new Map<string, string>();
    for (const stmt of sf.statements) {
      recordTestStatement(stmt, abs, sharedIndexAbs, directFiles, sharedUsed, nsTargets);
    }
    collectNamespaceUsages(sf, nsTargets, sharedUsed);
  }
  return { directFiles, sharedSymbols: sharedUsed.get(SHARED_GAMES_DIR) ?? new Set<string>() };
}

function checkSharedModuleFile(
  abs: string,
  directFiles: Set<string>,
  sharedSymbols: Set<string>,
  cache: SfCache,
): string | null {
  const rel = toPosixRel(abs);
  if (SHARED_TEST_ALLOWLIST.has(rel)) return null;
  const sf = parseTsFile(abs, cache);
  if (importsReact(sf)) return null;
  const exports = collectValueExports(sf, cache);
  if (exports.length === 0) return null;
  if (directFiles.has(abs) || exports.some((sym) => sharedSymbols.has(sym))) return null;
  return `[shared-test-gate] ${rel} has value export(s) (${exports.join(', ')}) with no unit test in apps/web/src/**/__tests__/*.test.{ts,tsx}`;
}

/** Require every non-React shared game helper module in apps/web/src/games/shared/*.ts to have a unit test. */
export function checkSharedTestGate(): string[] {
  const sharedDirAbs = path.resolve(process.cwd(), SHARED_GAMES_DIR);
  if (!fs.existsSync(sharedDirAbs)) return [];
  const cache: SfCache = new Map();
  const testFiles = collectFiles(['apps/web/src'], {
    extensions: TS_AND_TSX,
    skipDir: (n) => n === 'node_modules' || n === 'dist',
    includeFile: (abs, name) =>
      abs.includes(`${path.sep}__tests__${path.sep}`) && /\.test\.tsx?$/.test(name),
  });
  const { directFiles, sharedSymbols } = collectWebTestImports(
    testFiles,
    path.join(sharedDirAbs, 'index.ts'),
    cache,
  );
  const errors: string[] = [];
  for (const entry of fs.readdirSync(sharedDirAbs, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.ts')) continue;
    if (entry.name === 'index.ts' || SKIP_TEST_FILE.test(entry.name)) continue;
    const err = checkSharedModuleFile(
      path.join(sharedDirAbs, entry.name),
      directFiles,
      sharedSymbols,
      cache,
    );
    if (err) errors.push(err);
  }
  return errors;
}

function isHookCall(node: ts.Node): boolean {
  if (!ts.isCallExpression(node)) return false;
  const expr = node.expression;
  if (ts.isIdentifier(expr)) return HOOK_NAME_RE.test(expr.text);
  return (
    ts.isPropertyAccessExpression(expr) &&
    ts.isIdentifier(expr.expression) &&
    expr.expression.text === 'React' &&
    HOOK_NAME_RE.test(expr.name.text)
  );
}

function isBranchNode(node: ts.Node): boolean {
  if (BRANCH_KINDS.has(node.kind)) return true;
  return ts.isBinaryExpression(node) && LOGICAL_OPS.has(node.operatorToken.kind);
}

function scoreTsxFile(absPath: string): number {
  const sf = parseTsFile(absPath);
  let hooks = 0;
  let branches = 0;
  let jsxElems = 0;
  walkAst(sf, (n) => {
    if (isHookCall(n)) hooks += 1;
    if (isBranchNode(n)) branches += 1;
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) jsxElems += 1;
    return undefined;
  });
  return hooks * 3 + branches + Math.floor(jsxElems / 5);
}

/** Verify every numeric ratchet entry still exists, stays above defaultMax, and has at most maxSlack slack. */
export function checkNumericRatchetTight(
  ratchet: Record<string, number>,
  defaultMax: number,
  maxSlack: number,
  tag: string,
  measureFn: (absPath: string) => number,
  label = 'ratchet',
  unit = 'lines',
): string[] {
  const errors: string[] = [];
  for (const [rel, limit] of Object.entries(ratchet)) {
    const abs = path.resolve(process.cwd(), rel);
    if (!fs.existsSync(abs)) {
      errors.push(`[${tag}] ${rel} no longer exists; remove it from ${label}`);
      continue;
    }
    const actual = measureFn(abs);
    if (limit <= defaultMax || actual <= defaultMax) {
      errors.push(
        `[${tag}] ${rel} has ${actual} ${unit} (<= ${defaultMax}); remove it from ${label}`,
      );
    } else if (limit - actual > maxSlack) {
      errors.push(
        `[${tag}] ${rel} has ${limit - actual} ${unit} of slack (limit: ${limit}, actual: ${actual}); tighten ${label}`,
      );
    }
  }
  return errors;
}

/** Enforce TSX component complexity budget and ratchet tightness across workspace src/ trees. */
export function checkTsxComplexityRatchet(): string[] {
  const roots = collectWorkspaceDirs().map((dir) => `${dir}/src`);
  const files = collectFiles(roots, {
    extensions: TSX_ONLY,
    includeFile: (_abs, name) => !SKIP_TEST_FILE.test(name),
  });
  const errors: string[] = [];
  for (const fp of files) {
    const rel = toPosixRel(fp);
    const limit = TSX_COMPLEXITY_RATCHET[rel] ?? DEFAULT_MAX_TSX_COMPLEXITY;
    const score = scoreTsxFile(fp);
    if (score > limit) {
      errors.push(`[tsx-complexity] ${rel} has complexity ${score} (limit: ${limit})`);
    }
  }
  return [
    ...errors,
    ...checkNumericRatchetTight(
      TSX_COMPLEXITY_RATCHET,
      DEFAULT_MAX_TSX_COMPLEXITY,
      MAX_COMPLEXITY_SLACK,
      'tsx-complexity',
      scoreTsxFile,
      'TSX_COMPLEXITY_RATCHET',
      'score',
    ),
  ];
}

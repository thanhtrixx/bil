import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import * as ts from 'typescript/ast';
import { API } from 'typescript/sync';

/** Public package entry point metadata used for catalog tagging and coverage verification. */
export interface PackageEntryPoint {
  pkgName: string;
  entryFile: string;
}

type ExportTarget = string | { import?: string; default?: string; types?: string };
interface RawPackageJson {
  name?: string;
  exports?: string | Record<string, ExportTarget>;
}

const ENTRY_ORDER: readonly string[] = [
  '@bil/shared',
  '@bil/game-core',
  '@bil/game-uno',
  '@bil/game-bau-cua',
  '@bil/game-lo-to',
  '@bil/game-tien-len',
  '@bil/game-xi-dach',
  '@bil/engine',
  '@bil/audio',
  '@bil/scene-3d',
  '@bil/scene-3d/tabletop',
  '@bil/ui',
  '@bil/ui/primitives',
];

/** Return sorted relative POSIX paths for existing workspace directories under packages/ and apps/. */
export function collectWorkspaceDirs(): string[] {
  const dirs: string[] = [];
  for (const parent of ['packages', 'apps']) {
    const absParent = path.resolve(process.cwd(), parent);
    if (!fs.existsSync(absParent)) continue;
    const children = fs
      .readdirSync(absParent, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => `${parent}/${e.name}`)
      .sort((a, b) => a.localeCompare(b));
    dirs.push(...children);
  }
  return dirs;
}

function resolveExportTarget(target: ExportTarget): string | null {
  if (typeof target === 'string') return target;
  return target.import ?? target.default ?? target.types ?? null;
}

function readPackageEntryPoints(dir: string): PackageEntryPoint[] {
  const pkgPath = path.resolve(process.cwd(), dir, 'package.json');
  if (!fs.existsSync(pkgPath)) return [];
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as RawPackageJson;
  if (!pkg.name || !pkg.exports) return [];
  const rawExports = typeof pkg.exports === 'string' ? { '.': pkg.exports } : pkg.exports;
  const out: PackageEntryPoint[] = [];
  for (const [subpath, target] of Object.entries(rawExports)) {
    const rel = resolveExportTarget(target);
    if (!rel) continue;
    const pkgName = subpath === '.' ? pkg.name : `${pkg.name}/${subpath.replace(/^\.\//, '')}`;
    out.push({ pkgName, entryFile: path.posix.join(dir, rel.replace(/^\.\//, '')) });
  }
  return out;
}

function compareEntryPoints(a: PackageEntryPoint, b: PackageEntryPoint): number {
  const idxA = ENTRY_ORDER.indexOf(a.pkgName);
  const idxB = ENTRY_ORDER.indexOf(b.pkgName);
  if (idxA !== -1 && idxB !== -1) return idxA - idxB;
  if (idxA !== -1) return -1;
  if (idxB !== -1) return 1;
  return a.pkgName.localeCompare(b.pkgName);
}

/** Public package entry points derived dynamically from workspace package.json exports. */
export const PACKAGE_ENTRY_POINTS: readonly PackageEntryPoint[] = collectWorkspaceDirs()
  .filter((dir) => dir.startsWith('packages/'))
  .flatMap(readPackageEntryPoints)
  .sort(compareEntryPoints);

type SfCache = Map<string, ts.SourceFile>;
type SkipDirFn = (dirName: string) => boolean;

interface CollectFilesOptions {
  extensions: ReadonlySet<string>;
  skipDir?: SkipDirFn;
  includeFile?: (absPath: string, fileName: string) => boolean;
}

const DEFAULT_SKIP_DIR: SkipDirFn = (n) =>
  n === 'node_modules' || n === 'dist' || n === '__tests__';

/** Convert an absolute or relative path to a POSIX path relative to cwd. */
export function toPosixRel(filePath: string): string {
  return path.relative(process.cwd(), filePath).split(path.sep).join('/');
}

let sharedTsApi: API | null = null;
function getTsApi(): API {
  if (!sharedTsApi) {
    sharedTsApi = new API();
    process.once('beforeExit', () => {
      sharedTsApi?.close();
      sharedTsApi = null;
    });
  }
  return sharedTsApi;
}

/** Return modifiers attached to a TS 7 AST node when supported, or undefined. */
export function getNodeModifiers(node: ts.Node): readonly ts.ModifierLike[] | undefined {
  if (!ts.canHaveModifiers(node)) return undefined;
  return (node as { modifiers?: readonly ts.ModifierLike[] }).modifiers;
}

/** Parse a TypeScript/TSX file into a ts.SourceFile, using an optional path cache. */
export function parseTsFile(filePath: string, cache?: SfCache): ts.SourceFile {
  const abs = path.resolve(filePath);
  const cached = cache?.get(abs);
  if (cached) return cached;
  const scriptKind = abs.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const retained = getTsApi().createSourceFile(abs, fs.readFileSync(abs, 'utf-8'), {
    scriptKind,
  });
  const sf = retained.sourceFile;
  cache?.set(abs, sf);
  return sf;
}

/** Return the 1-based starting line number of an AST node within its source file. */
export function getLineNumber(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

/** Recursively walk a TypeScript AST; returning false from visit skips descending into children. */
export function walkAst(node: ts.Node, visit: (n: ts.Node) => boolean | undefined): void {
  if (visit(node) === false) return;
  node.forEachChild((child) => {
    walkAst(child, visit);
  });
}

function matchesFile(full: string, name: string, opts: CollectFilesOptions): boolean {
  if (!opts.extensions.has(path.extname(name))) return false;
  return !opts.includeFile || opts.includeFile(full, name);
}

function walkDir(
  dir: string,
  opts: CollectFilesOptions,
  skipDir: SkipDirFn,
  out: Set<string>,
): void {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!skipDir(e.name)) walkDir(full, opts, skipDir, out);
    } else if (e.isFile() && matchesFile(full, e.name, opts)) out.add(full);
  }
}

function collectRoot(
  root: string,
  opts: CollectFilesOptions,
  skipDir: SkipDirFn,
  out: Set<string>,
): void {
  const abs = path.resolve(process.cwd(), root);
  if (!fs.existsSync(abs)) return;
  if (fs.statSync(abs).isFile()) {
    if (matchesFile(abs, path.basename(abs), opts)) out.add(abs);
  } else walkDir(abs, opts, skipDir, out);
}

/** Recursively collect sorted absolute file paths matching options from one or more roots. */
export function collectFiles(roots: readonly string[], options: CollectFilesOptions): string[] {
  const out = new Set<string>();
  const skipDir = options.skipDir ?? DEFAULT_SKIP_DIR;
  for (const root of roots) collectRoot(root, options, skipDir, out);
  return Array.from(out).sort((a, b) => toPosixRel(a).localeCompare(toPosixRel(b)));
}

/** Return original exported symbol names from a named `export { ... }` declaration. */
export function getNamedExportNames(stmt: ts.Statement): string[] {
  if (!ts.isExportDeclaration(stmt) || !stmt.exportClause) return [];
  if (!ts.isNamedExports(stmt.exportClause)) return [];
  return stmt.exportClause.elements.map((el) =>
    el.propertyName ? el.propertyName.text : el.name.text,
  );
}

/** Collect all named export identifiers from a package index barrel file. */
export function collectNamedExportsFromIndex(indexPath: string, cache?: SfCache): string[] {
  if (!fs.existsSync(indexPath)) return [];
  return parseTsFile(indexPath, cache).statements.flatMap(getNamedExportNames);
}

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import ts from 'typescript';

/** Public package entry points used for catalog tagging and coverage verification. */
export const PACKAGE_ENTRY_POINTS: readonly { pkgName: string; entryFile: string }[] = [
  { pkgName: '@bil/shared', entryFile: 'packages/shared/src/index.ts' },
  { pkgName: '@bil/game-core', entryFile: 'packages/game-core/src/index.ts' },
  { pkgName: '@bil/game-uno', entryFile: 'packages/game-uno/src/index.ts' },
  { pkgName: '@bil/game-bau-cua', entryFile: 'packages/game-bau-cua/src/index.ts' },
  { pkgName: '@bil/game-lo-to', entryFile: 'packages/game-lo-to/src/index.ts' },
  { pkgName: '@bil/game-tien-len', entryFile: 'packages/game-tien-len/src/index.ts' },
  { pkgName: '@bil/game-xi-dach', entryFile: 'packages/game-xi-dach/src/index.ts' },
  { pkgName: '@bil/engine', entryFile: 'packages/engine/src/index.ts' },
  { pkgName: '@bil/audio', entryFile: 'packages/audio/src/index.ts' },
  { pkgName: '@bil/scene-3d', entryFile: 'packages/scene-3d/src/index.ts' },
  { pkgName: '@bil/scene-3d/tabletop', entryFile: 'packages/scene-3d/src/tabletop/index.ts' },
  { pkgName: '@bil/ui', entryFile: 'packages/ui/src/index.ts' },
  { pkgName: '@bil/ui/primitives', entryFile: 'packages/ui/src/primitives/index.ts' },
];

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

/** Parse a TypeScript/TSX file into a ts.SourceFile, using an optional path cache. */
export function parseTsFile(filePath: string, cache?: SfCache): ts.SourceFile {
  const abs = path.resolve(filePath);
  const cached = cache?.get(abs);
  if (cached) return cached;
  const kind = abs.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(
    abs,
    fs.readFileSync(abs, 'utf-8'),
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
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
  ts.forEachChild(node, (child) => walkAst(child, visit));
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

import path from 'node:path';
import process from 'node:process';
import * as ts from 'typescript/ast';
import {
  collectFiles,
  collectNamedExportsFromIndex,
  getLineNumber,
  PACKAGE_ENTRY_POINTS,
  parseTsFile,
  toPosixRel,
  walkAst,
} from '#ast-utils';

const TS_AND_TSX = new Set(['.ts', '.tsx']);
const PUBLIC_SHADOW_PKGS = new Set([
  '@bil/shared',
  '@bil/game-core',
  '@bil/game-uno',
  '@bil/game-bau-cua',
  '@bil/game-lo-to',
  '@bil/game-tien-len',
  '@bil/game-xi-dach',
  '@bil/engine',
  '@bil/ui/primitives',
]);
const SKIP_SOURCE_FILE = /\.(test|spec|d)\.[cm]?tsx?$/;

interface FnDeclInfo {
  name: string;
  pkg: string;
  rel: string;
  line: number;
}

function getWorkspacePkg(rel: string): string {
  const parts = rel.split('/');
  return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : rel;
}

function isTopLevelArrowDecl(stmt: ts.Statement): ts.VariableDeclaration[] {
  if (!ts.isVariableStatement(stmt)) return [];
  return stmt.declarationList.declarations.filter(
    (d) =>
      ts.isIdentifier(d.name) &&
      Boolean(d.initializer) &&
      (ts.isArrowFunction(d.initializer!) || ts.isFunctionExpression(d.initializer!)),
  );
}

function collectFileFns(sf: ts.SourceFile, rel: string): FnDeclInfo[] {
  const pkg = getWorkspacePkg(rel);
  const out: FnDeclInfo[] = [];
  for (const stmt of sf.statements) {
    if (ts.isFunctionDeclaration(stmt) && stmt.name && stmt.body) {
      out.push({ name: stmt.name.text, pkg, rel, line: getLineNumber(sf, stmt) });
    }
    for (const d of isTopLevelArrowDecl(stmt)) {
      if (ts.isIdentifier(d.name)) {
        out.push({ name: d.name.text, pkg, rel, line: getLineNumber(sf, d) });
      }
    }
  }
  return out;
}

function collectPublicShadowTargets(): Map<string, string> {
  const map = new Map<string, string>();
  for (const { pkgName, entryFile } of PACKAGE_ENTRY_POINTS) {
    if (!PUBLIC_SHADOW_PKGS.has(pkgName)) continue;
    const pkgDir = pkgName.startsWith('@bil/ui') ? 'packages/ui' : `packages/${pkgName.slice(5)}`;
    for (const sym of collectNamedExportsFromIndex(path.resolve(process.cwd(), entryFile))) {
      map.set(sym, pkgDir);
    }
  }
  return map;
}

function collectDupErrors(byName: Map<string, FnDeclInfo[]>): string[] {
  const errors: string[] = [];
  for (const [name, list] of byName) {
    if (list.length < 2) continue;
    const locs = list.map((x) => `${x.rel}:${x.line}`).join(', ');
    errors.push(
      `[dup-fn] Function "${name}" is defined ${list.length} times (${locs}); extract or reuse a single canonical helper`,
    );
  }
  return errors;
}

/** Check for duplicate top-level function names and shadowing of public package exports. */
export function checkDupAndShadowFns(workspaceRoots: readonly string[]): string[] {
  const files = collectFiles(workspaceRoots, {
    extensions: TS_AND_TSX,
    includeFile: (_abs, name) => !SKIP_SOURCE_FILE.test(name),
  });
  const byName = new Map<string, FnDeclInfo[]>();
  const publicTargets = collectPublicShadowTargets();
  const errors: string[] = [];

  for (const fp of files) {
    const rel = toPosixRel(fp);
    for (const fn of collectFileFns(parseTsFile(fp), rel)) {
      const list = byName.get(fn.name) ?? [];
      list.push(fn);
      byName.set(fn.name, list);
      const ownerPkg = publicTargets.get(fn.name);
      if (ownerPkg && fn.pkg !== ownerPkg) {
        errors.push(
          `[shadow-public] ${fn.rel}:${fn.line} defines "${fn.name}" which shadows public export from ${ownerPkg}; import it from @bil/* instead`,
        );
      }
    }
  }
  return [...errors, ...collectDupErrors(byName)];
}

function getCalleeText(expr: ts.Expression): string | null {
  if (ts.isIdentifier(expr)) return expr.text;
  if (ts.isPropertyAccessExpression(expr)) return expr.getText();
  return null;
}

function isNestedClampCall(node: ts.Node): boolean {
  if (!ts.isCallExpression(node)) return false;
  const callee = getCalleeText(node.expression);
  if (callee !== 'Math.max' && callee !== 'Math.min') return false;
  const other = callee === 'Math.max' ? 'Math.min' : 'Math.max';
  return node.arguments.some(
    (arg) => ts.isCallExpression(arg) && getCalleeText(arg.expression) === other,
  );
}

function isRawToLocaleString(node: ts.Node): boolean {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return false;
  if (node.expression.name.text !== 'toLocaleString') return false;
  const target = node.expression.expression;
  if (
    ts.isNewExpression(target) &&
    ts.isIdentifier(target.expression) &&
    target.expression.text === 'Date'
  ) {
    return false;
  }
  return true;
}

const DOLLAR_DIGIT_RE = /(?:^|[+\-\s(])\$\d/;
const GLOBAL_RECEIVERS = new Set(['window', 'globalThis', 'self']);

function hasDollarCurrencyLiteral(node: ts.Node): boolean {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return DOLLAR_DIGIT_RE.test(node.text);
  }
  if (ts.isTemplateExpression(node)) {
    if (node.head.text.endsWith('$') || DOLLAR_DIGIT_RE.test(node.head.text)) return true;
    return node.templateSpans.some(
      (s) => s.literal.text.endsWith('$') || DOLLAR_DIGIT_RE.test(s.literal.text),
    );
  }
  if (ts.isJsxText(node)) {
    const t = node.text.trim();
    return t === '$' || /^\$\d/.test(t);
  }
  return false;
}

function isRawLocalStorage(node: ts.Node): boolean {
  if (!ts.isIdentifier(node) || node.text !== 'localStorage') return false;
  const p = node.parent;
  if (
    ts.isPropertyAssignment(p) ||
    ts.isPropertyDeclaration(p) ||
    ts.isPropertySignatureDeclaration(p)
  ) {
    return p.name !== node;
  }
  if (ts.isPropertyAccessExpression(p) && p.name === node) {
    return ts.isIdentifier(p.expression) && GLOBAL_RECEIVERS.has(p.expression.text);
  }
  return true;
}

function isRawCreateCanvas(node: ts.Node): boolean {
  if (!ts.isCallExpression(node) || getCalleeText(node.expression) !== 'document.createElement') {
    return false;
  }
  const arg = node.arguments[0];
  return Boolean(arg && ts.isStringLiteral(arg) && arg.text === 'canvas');
}

function isManualRotationTrig(node: ts.Node): boolean {
  if (!ts.isCallExpression(node)) return false;
  const callee = getCalleeText(node.expression);
  if (callee !== 'Math.cos' && callee !== 'Math.sin') return false;
  return node.arguments.some((arg) => /\brotationY\b/.test(arg.getText()));
}

function isBinaryMapIdCheck(node: ts.Node): boolean {
  if (!ts.isBinaryExpression(node)) return false;
  const op = node.operatorToken.kind;
  const isEq =
    op === ts.SyntaxKind.EqualsEqualsEqualsToken ||
    op === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
    op === ts.SyntaxKind.EqualsEqualsToken ||
    op === ts.SyntaxKind.ExclamationEqualsToken;
  if (!isEq) return false;
  const left = node.left.getText();
  const right = node.right.getText();
  const hasMapId = /\bmapId\b/.test(left) || /\bmapId\b/.test(right);
  const hasMapLit =
    (ts.isStringLiteral(node.left) &&
      (node.left.text === 'vietnam' || node.left.text === 'international')) ||
    (ts.isStringLiteral(node.right) &&
      (node.right.text === 'vietnam' || node.right.text === 'international'));
  return hasMapId && hasMapLit;
}

function getJsxTagName(el: ts.JsxOpeningElement | ts.JsxSelfClosingElement): string {
  return el.tagName.getText();
}

function isMedallionContainer(opening: ts.JsxOpeningElement): boolean {
  if (getJsxTagName(opening) === 'button') return false;
  for (const attr of opening.attributes.properties) {
    if (
      !ts.isJsxAttribute(attr) ||
      !ts.isIdentifier(attr.name) ||
      attr.name.text !== 'className' ||
      !attr.initializer
    ) {
      continue;
    }
    const text = attr.initializer.getText();
    if (text.includes('rounded-full') && !text.includes('px-')) return true;
  }
  return false;
}

function containsTokenIcon(el: ts.JsxElement): boolean {
  let found = false;
  for (const child of el.children) {
    walkAst(child, (n) => {
      if (
        (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) &&
        getJsxTagName(n) === 'TokenIcon'
      ) {
        found = true;
        return false;
      }
      return undefined;
    });
    if (found) return true;
  }
  return false;
}

interface CanonicalRule {
  enabled: boolean;
  match: (node: ts.Node) => boolean;
  msg: string;
}

function buildCanonicalRules(rel: string): CanonicalRule[] {
  const inUiOrWeb = rel.startsWith('packages/ui/src/') || rel.startsWith('apps/web/src/');
  const checkMoney =
    (rel.startsWith('packages/ui/src/') && rel !== 'packages/ui/src/i18n/translations.ts') ||
    rel.startsWith('packages/scene-3d/src/director/');
  const inScene3d = rel.startsWith('packages/scene-3d/src/');
  const skipMapCheck =
    rel.includes('/maps/') || rel.endsWith('/scenarios.ts') || rel.endsWith('/translations.ts');

  return [
    {
      enabled: rel !== 'packages/shared/src/math.ts',
      match: isNestedClampCall,
      msg: 'uses inline Math.min/Math.max; import clamp() from @bil/shared',
    },
    {
      enabled: inUiOrWeb,
      match: isRawToLocaleString,
      msg: 'uses raw .toLocaleString(); import formatMoney() from @bil/shared',
    },
    {
      enabled: checkMoney,
      match: hasDollarCurrencyLiteral,
      msg: 'hardcodes "$" currency; import formatMoney() from @bil/shared',
    },
    {
      enabled: rel !== 'packages/shared/src/storage.ts',
      match: isRawLocalStorage,
      msg: 'accesses raw localStorage; use readStoredJson/writeStoredJson/removeStoredKey from @bil/shared',
    },
    {
      enabled: inScene3d && !rel.endsWith('proceduralTextureFactory.ts'),
      match: isRawCreateCanvas,
      msg: "calls document.createElement('canvas'); use makeCanvas() from proceduralTextureFactory",
    },
    {
      enabled: inScene3d && !rel.endsWith('boardLayout.ts'),
      match: isManualRotationTrig,
      msg: 'computes manual cos/sin on rotationY; use tileLocalToWorld() from boardLayout',
    },
    {
      enabled: rel.startsWith('packages/') && !skipMapCheck,
      match: isBinaryMapIdCheck,
      msg: "branches on mapId === 'vietnam'|'international'; use a Record<MapId, ...> lookup",
    },
    {
      enabled: rel.startsWith('packages/ui/src/') && !rel.endsWith('PlayerMedallion.tsx'),
      match: (n) =>
        ts.isJsxElement(n) && isMedallionContainer(n.openingElement) && containsTokenIcon(n),
      msg: 'wraps <TokenIcon> in rounded-full; use <PlayerMedallion /> from @bil/ui/primitives',
    },
  ];
}

function scanCanonicalInFile(sf: ts.SourceFile, rel: string): string[] {
  const rules = buildCanonicalRules(rel).filter((r) => r.enabled);
  const errors: string[] = [];
  walkAst(sf, (node) => {
    for (const r of rules) {
      if (r.match(node)) {
        errors.push(`[canonical-api] ${rel}:${getLineNumber(sf, node)} ${r.msg}`);
      }
    }
    return undefined;
  });
  return errors;
}

/** Enforce canonical shared/engine/scene-3d/UI helpers across all workspace source files. */
export function checkCanonicalApis(workspaceRoots: readonly string[]): string[] {
  const files = collectFiles(workspaceRoots, {
    extensions: TS_AND_TSX,
    includeFile: (_abs, name) => !SKIP_SOURCE_FILE.test(name),
  });
  return files.flatMap((fp) => scanCanonicalInFile(parseTsFile(fp), toPosixRel(fp)));
}

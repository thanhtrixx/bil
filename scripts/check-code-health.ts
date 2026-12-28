#!/usr/bin/env node
/**
 * Standalone TypeScript AST + static code-health checker for BIL.
 * Checks: i18n parity, engine purity, scene-3d GPU hygiene, catalog coverage, file-size ratchet.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import ts from 'typescript';
import {
  collectFiles,
  collectNamedExportsFromIndex,
  getLineNumber,
  PACKAGE_ENTRY_POINTS,
  parseTsFile,
  toPosixRel,
  walkAst,
} from '#ast-utils';
import { checkDocDrift } from '#doc-drift';
import { checkCanonicalApis, checkDupAndShadowFns } from '#health-guards';

type StrMap = Map<string, string>;

const DEFAULT_MAX_LINES = 450;
const TS_ONLY = new Set(['.ts']);
const TS_AND_TSX = new Set(['.ts', '.tsx']);

const FILE_SIZE_RATCHET: Record<string, number> = {
  'packages/ui/src/components/_internal/AuctionParts.tsx': 760,
  'packages/ui/src/components/_internal/TradeParts.tsx': 735,
  'packages/ui/src/components/_internal/HudActionDock.tsx': 666,
  'packages/scene-3d/src/board/CenterDiorama.tsx': 658,
  'packages/ui/src/components/LobbyScreen.tsx': 578,
  'packages/ui/src/components/_internal/PropertyManagerParts.tsx': 473,
  'packages/ui/src/components/TradeModal.tsx': 564,
  'packages/engine/src/rules/trade.ts': 545,
  'packages/ui/src/components/OnlineLobbyPanel.tsx': 471,
  'packages/engine/src/reducer/_internal/handlers.ts': 486,
  'packages/ui/src/components/_internal/eventFormatters.ts': 458,
  'packages/scene-3d/src/board/_internal/landmarkBatcherGen2.ts': 464,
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

const MAX_RATCHET_SLACK = 15;

function unwrapExpr(expr: ts.Expression): ts.Expression {
  let cur = expr;
  while (
    ts.isAsExpression(cur) ||
    ts.isSatisfiesExpression(cur) ||
    ts.isParenthesizedExpression(cur)
  ) {
    cur = cur.expression;
  }
  return cur;
}

function propKey(name: ts.PropertyName): string | null {
  const ok = ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name);
  return ok ? name.text : null;
}

function visitProp(prop: ts.ObjectLiteralElementLike, pfx: string, out: StrMap): void {
  if (!ts.isPropertyAssignment(prop)) return;
  const key = propKey(prop.name);
  if (!key) return;
  const full = pfx ? `${pfx}.${key}` : key;
  const init = unwrapExpr(prop.initializer);
  if (ts.isObjectLiteralExpression(init)) {
    for (const p of init.properties) visitProp(p, full, out);
  } else if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) {
    out.set(full, init.text);
  }
}

function getUiCopyDecl(stmt: ts.Statement): ts.ObjectLiteralExpression | null {
  if (!ts.isVariableStatement(stmt)) return null;
  const decl = stmt.declarationList.declarations.find(
    (d) => ts.isIdentifier(d.name) && d.name.text === 'UI_COPY' && d.initializer,
  );
  const init = decl?.initializer ? unwrapExpr(decl.initializer) : null;
  return init && ts.isObjectLiteralExpression(init) ? init : null;
}

function getLangDict(uiCopy: ts.ObjectLiteralExpression, lang: string): StrMap | null {
  for (const prop of uiCopy.properties) {
    if (!ts.isPropertyAssignment(prop) || propKey(prop.name) !== lang) continue;
    const init = unwrapExpr(prop.initializer);
    if (!ts.isObjectLiteralExpression(init)) return null;
    const map: StrMap = new Map();
    for (const p of init.properties) visitProp(p, '', map);
    return map;
  }
  return null;
}

function diffLangDict(src: StrMap, other: StrMap, srcLang: string, otherLang: string): string[] {
  const errors: string[] = [];
  for (const [key, val] of src) {
    if (!other.has(key)) {
      errors.push(`[i18n] Key "${key}" exists in ${srcLang} but is missing in ${otherLang}`);
    }
    if (!val.trim()) errors.push(`[i18n] Key "${key}" in ${srcLang} has an empty string`);
  }
  return errors;
}

function checkI18nParity(): string[] {
  const sf = parseTsFile(path.resolve(process.cwd(), 'packages/ui/src/i18n/translations.ts'));
  const uiCopy = sf.statements.map(getUiCopyDecl).find((x) => x !== null) ?? null;
  if (!uiCopy) return ['[i18n] Could not locate UI_COPY object literal in translations.ts'];
  const vi = getLangDict(uiCopy, 'vi');
  const en = getLangDict(uiCopy, 'en');
  if (!vi || !en) return ['[i18n] UI_COPY must define both `vi` and `en` object literals'];
  return [...diffLangDict(vi, en, 'vi', 'en'), ...diffLangDict(en, vi, 'en', 'vi')];
}

function isMathRandomNode(n: ts.Node): boolean {
  if (ts.isPropertyAccessExpression(n)) {
    return (
      ts.isIdentifier(n.expression) && n.expression.text === 'Math' && n.name.text === 'random'
    );
  }
  if (!ts.isElementAccessExpression(n)) return false;
  const arg = n.argumentExpression;
  return (
    ts.isIdentifier(n.expression) &&
    n.expression.text === 'Math' &&
    ts.isStringLiteral(arg) &&
    arg.text === 'random'
  );
}

function checkEnginePurity(): string[] {
  const errors: string[] = [];
  for (const fp of collectFiles(
    [
      'packages/game-core/src',
      'packages/game-uno/src',
      'packages/game-bau-cua/src',
      'packages/game-lo-to/src',
      'packages/game-tien-len/src',
      'packages/game-xi-dach/src',
      'packages/engine/src',
      'apps/worker/src',
    ],
    {
      extensions: TS_ONLY,
    },
  )) {
    const sf = parseTsFile(fp);
    const rel = toPosixRel(fp);
    walkAst(sf, (node) => {
      if (isMathRandomNode(node)) {
        errors.push(`[engine-purity] Math.random found at ${rel}:${getLineNumber(sf, node)}`);
      }
      return undefined;
    });
  }
  return errors;
}

function isNamedCall(node: ts.Node, name: string): node is ts.CallExpression {
  if (!ts.isCallExpression(node)) return false;
  const c = node.expression;
  return (
    (ts.isIdentifier(c) && c.text === name) ||
    (ts.isPropertyAccessExpression(c) && c.name.text === name)
  );
}

function extractUseStateSetter(node: ts.Node): string | null {
  if (
    !ts.isVariableDeclaration(node) ||
    !node.initializer ||
    !isNamedCall(node.initializer, 'useState') ||
    !ts.isArrayBindingPattern(node.name)
  ) {
    return null;
  }
  const el = node.name.elements[1];
  return el && ts.isBindingElement(el) && ts.isIdentifier(el.name) ? el.name.text : null;
}

function getForbiddenStateCall(call: ts.CallExpression, setters: Set<string>): string | null {
  const c = call.expression;
  if (ts.isIdentifier(c) && setters.has(c.text)) return c.text;
  if (ts.isPropertyAccessExpression(c) && c.name.text === 'setState')
    return `${c.getText()}.setState`;
  return null;
}

function scanUseFrameCallbacks(sf: ts.SourceFile, setters: Set<string>, rel: string): string[] {
  const errors: string[] = [];
  const checkInner = (n: ts.Node): undefined => {
    const bad = ts.isCallExpression(n) ? getForbiddenStateCall(n, setters) : null;
    if (bad)
      errors.push(
        `[gpu-hygiene] ${bad}() called inside useFrame at ${rel}:${getLineNumber(sf, n)}`,
      );
    return undefined;
  };
  walkAst(sf, (node) => {
    if (!isNamedCall(node, 'useFrame')) return undefined;
    for (const arg of node.arguments) walkAst(arg, checkInner);
    return false;
  });
  return errors;
}

function checkScene3dGpuHygiene(): string[] {
  const errors: string[] = [];
  for (const fp of collectFiles(['packages/scene-3d/src'], { extensions: TS_AND_TSX })) {
    const sf = parseTsFile(fp);
    const setters = new Set<string>();
    walkAst(sf, (n) => {
      const s = extractUseStateSetter(n);
      if (s) setters.add(s);
      return undefined;
    });
    errors.push(...scanUseFrameCallbacks(sf, setters, toPosixRel(fp)));
  }
  return errors;
}

function checkPublicCatalogCoverage(): string[] {
  const catalogPath = path.resolve(process.cwd(), 'SYMBOL_CATALOG.md');
  if (!fs.existsSync(catalogPath)) return ['[catalog-coverage] SYMBOL_CATALOG.md does not exist'];
  const catalogText = fs
    .readFileSync(catalogPath, 'utf-8')
    .split('\n')
    .filter((l) => l.startsWith('- `'))
    .join('\n');

  const errors: string[] = [];
  for (const { entryFile } of PACKAGE_ENTRY_POINTS) {
    for (const sym of collectNamedExportsFromIndex(path.resolve(process.cwd(), entryFile))) {
      if (!new RegExp(`\\b${sym}\\b`).test(catalogText)) {
        errors.push(
          `[catalog-coverage] Public export "${sym}" from ${entryFile} missing in SYMBOL_CATALOG.md`,
        );
      }
    }
  }
  return errors;
}

function collectWorkspaceSrcRoots(): string[] {
  return ['packages', 'apps'].flatMap((parent) => {
    const dir = path.resolve(process.cwd(), parent);
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(parent, e.name, 'src'));
  });
}

function countLines(fp: string): number {
  const raw = fs.readFileSync(fp, 'utf-8');
  return raw ? raw.split('\n').length - (raw.endsWith('\n') ? 1 : 0) : 0;
}

function checkFileSizeRatchet(): string[] {
  const errors: string[] = [];
  for (const fp of collectFiles(collectWorkspaceSrcRoots(), { extensions: TS_AND_TSX })) {
    const rel = toPosixRel(fp);
    const base = path.basename(fp);
    if (FILE_SIZE_EXCLUDED_REL.has(rel) || FILE_SIZE_EXCLUDED_BASENAMES.has(base)) continue;
    const limit = FILE_SIZE_RATCHET[rel] ?? DEFAULT_MAX_LINES;
    const lines = countLines(fp);
    if (lines > limit) errors.push(`[file-size] ${rel} has ${lines} lines (limit: ${limit})`);
  }
  return errors;
}

function checkRatchetTight(): string[] {
  const errors: string[] = [];
  for (const [rel, limit] of Object.entries(FILE_SIZE_RATCHET)) {
    const abs = path.resolve(process.cwd(), rel);
    if (!fs.existsSync(abs)) {
      errors.push(`[ratchet-tight] ${rel} no longer exists; remove it from FILE_SIZE_RATCHET`);
      continue;
    }
    const actual = countLines(abs);
    if (limit <= DEFAULT_MAX_LINES || actual <= DEFAULT_MAX_LINES) {
      errors.push(
        `[ratchet-tight] ${rel} has ${actual} lines (<= ${DEFAULT_MAX_LINES}); remove it from FILE_SIZE_RATCHET`,
      );
    } else if (limit - actual > MAX_RATCHET_SLACK) {
      errors.push(
        `[ratchet-tight] ${rel} has ${limit - actual} lines of slack (limit: ${limit}, actual: ${actual}); tighten FILE_SIZE_RATCHET`,
      );
    }
  }
  return errors;
}

function main(): void {
  const workspaceRoots = collectWorkspaceSrcRoots();
  const allErrors = [
    ...checkI18nParity(),
    ...checkEnginePurity(),
    ...checkScene3dGpuHygiene(),
    ...checkPublicCatalogCoverage(),
    ...checkFileSizeRatchet(),
    ...checkRatchetTight(),
    ...checkDupAndShadowFns(workspaceRoots),
    ...checkCanonicalApis(workspaceRoots),
    ...checkDocDrift(workspaceRoots),
  ];
  if (allErrors.length > 0) {
    console.error(`ERROR: Code health check failed with ${allErrors.length} issue(s):`);
    for (const err of allErrors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    'OK: All code health checks passed (i18n, engine purity, GPU hygiene, catalog coverage, file-size ratchet, dup/shadow, canonical-api, doc-drift).',
  );
}

main();

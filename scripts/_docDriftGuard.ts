import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import * as ts from 'typescript/ast';
import { collectFiles, collectWorkspaceDirs, parseTsFile, toPosixRel, walkAst } from '#ast-utils';

const TS_AND_TSX = new Set(['.ts', '.tsx']);

const DOC_EXTERNAL_SYMBOLS = new Set([
  'Math',
  'random',
  'ceil',
  'GameRoomDO',
  'GAME_ROOM',
  'getByName',
  'acceptWebSocket',
  'serializeAttachment',
  'room_state',
  'localStorage',
  'useFrame',
  'InstancedMesh',
  'CanvasTexture',
  'BufferGeometry',
  'drawCalls',
  'triangles',
  '__BIL_DEBUG__',
  'loadScenario',
  'setCamera',
  'setQuality',
  'setLanguage',
  'getPerfStats',
  'waitForIdle',
  'applyCommand',
  'getLegalCommandTypes',
  'enqueueEvents',
  'playForEvents',
  'redactStateForClient',
  'rngState',
  'seed',
  'commandLog',
  'chanceDeck',
  'chestDeck',
  'seatToken',
  'playerId',
  'nextState',
  'state',
  'cmd',
  'events',
  'vi',
  'en',
  'vietnam',
  'international',
  'low',
  'medium',
  'high',
  'PRE_ROLL',
  'AWAITING_BUY_DECISION',
  'AUCTION',
  'DEBT_RESOLUTION',
  'SETTLE_DEBT',
  'DECLARE_BANKRUPTCY',
  'GAME_OVER',
  'PlayerMedallion',
  'clamp',
  'nextMulberry32',
  'COLOR_GROUPS',
  'formatMoney',
  'downloadJsonFile',
  'ColorGroupDot',
  'BuildingBadge',
  'CashInputGroup',
  'PropertyRowItem',
  'GameState',
  'GameCommand',
  'DomainEvent',
  'BoardConfig',
  'GameTransport',
  'LocalGameSession',
  'QualityTier',
  'AudioSettings',
  'AnimationSpeed',
  'AnimationDirector',
  'SoundEngine',
  'Record',
  'MapId',
  'DebugScenarioId',
  'find_references',
  'rename_symbol',
  'setState',
  'useExhaustiveDependencies',
  '__media__',
  'protected_paths',
  'snapshot_paths',
]);

function collectKnownSymbols(workspaceRoots: readonly string[]): Set<string> {
  const symbols = new Set<string>(DOC_EXTERNAL_SYMBOLS);
  for (const fp of collectFiles(workspaceRoots, { extensions: TS_AND_TSX })) {
    const sf = parseTsFile(fp);
    walkAst(sf, (n) => {
      if (
        (ts.isFunctionDeclaration(n) ||
          ts.isInterfaceDeclaration(n) ||
          ts.isTypeAliasDeclaration(n) ||
          ts.isEnumDeclaration(n) ||
          ts.isClassDeclaration(n) ||
          ts.isMethodDeclaration(n)) &&
        n.name
      ) {
        symbols.add(n.name.getText(sf));
      } else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) {
        symbols.add(n.name.text);
      }
      return undefined;
    });
  }
  return symbols;
}

function checkMarkdownLinks(docRel: string, text: string): string[] {
  const errors: string[] = [];
  const docDir = path.dirname(path.resolve(process.cwd(), docRel));
  for (const m of text.matchAll(/\[[^\]]+\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    const target = m[1]!;
    if (/^https?:\/\//.test(target)) continue;
    const exists =
      fs.existsSync(path.resolve(docDir, target)) ||
      fs.existsSync(path.resolve(process.cwd(), target));
    if (!exists) errors.push(`[doc-drift] ${docRel} links to missing path "${target}"`);
  }
  return errors;
}

function checkDocPaths(docRel: string, text: string): string[] {
  const errors = checkMarkdownLinks(docRel, text);
  const pathTickRe =
    /`((?:packages|apps|scripts|docs|\.githooks)\/[A-Za-z0-9_./-]+|AGENTS\.md|SYMBOL_CATALOG\.md)`/g;
  for (const m of text.matchAll(pathTickRe)) {
    const p = m[1]!.replace(/\/\*.*$/, '');
    if (!p.includes('<') && !p.includes('*') && !fs.existsSync(path.resolve(process.cwd(), p))) {
      errors.push(`[doc-drift] ${docRel} references missing workspace path \`${m[1]}\``);
    }
  }
  return errors;
}

function checkDocScripts(docRel: string, text: string, scripts: Record<string, string>): string[] {
  const errors: string[] = [];
  for (const m of text.matchAll(/pnpm run ([a-zA-Z0-9:_-]+)/g)) {
    const name = m[1]!;
    if (!(name in scripts)) {
      errors.push(`[doc-drift] ${docRel} references unknown script "pnpm run ${name}"`);
    }
  }
  if (docRel === 'AGENTS.md' && scripts['check:ci']) {
    for (const m of scripts['check:ci'].matchAll(/pnpm run ([a-zA-Z0-9:_-]+)/g)) {
      const gate = m[1]!;
      if (!text.includes(`\`${gate}\``)) {
        errors.push(`[doc-drift] AGENTS.md Verification Gate is missing \`${gate}\` from check:ci`);
      }
    }
  }
  return errors;
}

function checkDocBacktickSymbols(docRel: string, text: string, known: Set<string>): string[] {
  const errors: string[] = [];
  for (const m of text.matchAll(/`([A-Za-z_][A-Za-z0-9_]{2,})`/g)) {
    const ident = m[1]!;
    if (/^[A-Z0-9_]+$/.test(ident) && !ident.includes('_')) continue;
    if (!/[A-Z_]/.test(ident)) continue;
    if (!known.has(ident)) {
      errors.push(`[doc-drift] ${docRel} references unknown identifier \`${ident}\``);
    }
  }
  return errors;
}

function checkScenarioListDrift(agentsText: string): string[] {
  const sf = parseTsFile(path.resolve(process.cwd(), 'packages/scene-3d/src/harness/scenarios.ts'));
  const ids: string[] = [];
  for (const stmt of sf.statements) {
    if (!ts.isTypeAliasDeclaration(stmt) || stmt.name.text !== 'DebugScenarioId') continue;
    walkAst(stmt.type, (n) => {
      if (ts.isLiteralTypeNode(n) && ts.isStringLiteral(n.literal)) ids.push(n.literal.text);
      return undefined;
    });
  }
  const errors: string[] = [];
  for (const id of ids) {
    if (!agentsText.includes(`\`${id}\``)) {
      errors.push(
        `[doc-drift] DebugScenarioId '${id}' from scenarios.ts is missing in AGENTS.md section 6`,
      );
    }
  }
  return errors;
}

function expandTestScripts(
  scriptName: string,
  scripts: Record<string, string>,
  seen: Set<string>,
  out: Set<string>,
  missing: string[],
): void {
  if (seen.has(scriptName)) return;
  seen.add(scriptName);
  const cmd = scripts[scriptName];
  if (!cmd) {
    missing.push(scriptName);
    return;
  }
  for (const m of cmd.matchAll(/pnpm run (test:[a-zA-Z0-9:_-]+)/g)) {
    const sub = m[1]!;
    out.add(sub);
    expandTestScripts(sub, scripts, seen, out, missing);
  }
}

function checkTestUnitScripts(agentsText: string, scripts: Record<string, string>): string[] {
  if (!scripts['test:unit']) return [];
  const subScripts = new Set<string>();
  const missing: string[] = [];
  expandTestScripts('test:unit', scripts, new Set(), subScripts, missing);
  const errors: string[] = [];
  for (const name of missing) {
    errors.push(`[doc-drift] package.json test:unit references missing script "${name}"`);
  }
  for (const name of subScripts) {
    if (scripts[name] && !agentsText.includes(`\`${name}\``)) {
      errors.push(`[doc-drift] AGENTS.md Verification Gate is missing \`${name}\` from test:unit`);
    }
  }
  return errors;
}

function countTestedWorkspaces(): number {
  let count = 0;
  for (const dir of collectWorkspaceDirs()) {
    const pkgPath = path.resolve(process.cwd(), dir, 'package.json');
    if (!fs.existsSync(pkgPath)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {
      scripts?: Record<string, string>;
    };
    if (pkg.scripts?.test) count += 1;
  }
  return count;
}

function checkWorkspaceCountDrift(agentsText: string): string[] {
  const actual = countTestedWorkspaces();
  const errors: string[] = [];
  for (const m of agentsText.matchAll(/\ball (\d+) workspaces\b/g)) {
    const documented = Number(m[1]);
    if (documented !== actual) {
      errors.push(
        `[doc-drift] AGENTS.md says "all ${documented} workspaces" but ${actual} workspaces define scripts.test`,
      );
    }
  }
  return errors;
}

/** Verify AGENTS.md and docs/*.md against AST symbols, workspace paths, package.json scripts, and DebugScenarioId. */
export function checkDocDrift(workspaceRoots: readonly string[]): string[] {
  const pkgJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8'),
  ) as { scripts?: Record<string, string> };
  const scripts = pkgJson.scripts ?? {};
  const known = collectKnownSymbols(workspaceRoots);
  const docs = [
    'AGENTS.md',
    ...collectFiles(['docs'], { extensions: new Set(['.md']) }).map(toPosixRel),
  ];
  const errors: string[] = [];
  for (const docRel of docs) {
    const abs = path.resolve(process.cwd(), docRel);
    if (!fs.existsSync(abs)) continue;
    const text = fs.readFileSync(abs, 'utf-8');
    errors.push(
      ...checkDocPaths(docRel, text),
      ...checkDocScripts(docRel, text, scripts),
      ...checkDocBacktickSymbols(docRel, text, known),
    );
    if (docRel === 'AGENTS.md') {
      errors.push(
        ...checkScenarioListDrift(text),
        ...checkTestUnitScripts(text, scripts),
        ...checkWorkspaceCountDrift(text),
      );
    }
  }
  return errors;
}

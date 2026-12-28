#!/usr/bin/env node
/**
 * Bundle size & asset hygiene budget guard for apps/web/dist/assets.
 * Run after `pnpm run build` to prevent accidental chunk bloat or unused font subsets.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

interface BudgetRule {
  label: string;
  pattern: RegExp;
  maxKiB: number;
}

const ASSETS_DIR = path.resolve(process.cwd(), 'apps/web/dist/assets');

const CHUNK_BUDGETS: BudgetRule[] = [
  {
    label: 'TabletopStage/3D vendor chunk',
    pattern: /^(TabletopStage|tabletopLighting)-.*\.js$/,
    maxKiB: 1050,
  },
  { label: 'App entry chunk', pattern: /^index-.*\.js$/, maxKiB: 720 },
  { label: 'MonopolyGameApp chunk', pattern: /^MonopolyGameApp-.*\.js$/, maxKiB: 400 },
  { label: 'Shared tabletop chunk', pattern: /^tabletop-.*\.js$/, maxKiB: 120 },
  { label: 'Stylesheet bundle', pattern: /^index-.*\.css$/, maxKiB: 240 },
  {
    label: 'Mini-game lazy chunk',
    pattern: /^(BauCua|LoTo|TienLen|Uno|XiDach)GameApp-.*\.js$/,
    maxKiB: 80,
  },
];

const FORBIDDEN_ASSET_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Unused devanagari font subset', pattern: /devanagari/i },
];

function checkRule(files: string[], rule: BudgetRule): string[] {
  const errors: string[] = [];
  for (const file of files) {
    if (!rule.pattern.test(file)) continue;
    const bytes = fs.statSync(path.join(ASSETS_DIR, file)).size;
    const kib = bytes / 1024;
    if (kib > rule.maxKiB) {
      errors.push(
        `[bundle-budget] ${rule.label} (${file}) is ${kib.toFixed(1)} KiB (limit: ${rule.maxKiB} KiB)`,
      );
    }
  }
  return errors;
}

function checkForbiddenAssets(files: string[]): string[] {
  const errors: string[] = [];
  for (const banned of FORBIDDEN_ASSET_PATTERNS) {
    for (const file of files) {
      if (banned.pattern.test(file)) {
        errors.push(`[bundle-budget] ${banned.label} emitted: ${file}`);
      }
    }
  }
  return errors;
}

function main(): void {
  if (!fs.existsSync(ASSETS_DIR)) {
    throw new Error(`Missing build output directory: ${ASSETS_DIR}. Run "pnpm run build" first.`);
  }
  const files = fs.readdirSync(ASSETS_DIR);
  const errors = [
    ...CHUNK_BUDGETS.flatMap((rule) => checkRule(files, rule)),
    ...checkForbiddenAssets(files),
  ];

  if (errors.length > 0) {
    console.error(`ERROR: Bundle budget check failed with ${errors.length} issue(s):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(`OK: Bundle budget passed across ${files.length} dist asset(s).`);
}

main();

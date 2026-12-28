#!/usr/bin/env node
/**
 * Local manual deploy, smoke-check, and rollback runner for @bil/worker + @bil/web.
 * Never reads .env; relies on the human's pre-authenticated `npx wrangler login` session.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

type DeployMode = 'staging' | 'prod' | 'rollback';

interface ParsedArgs {
  mode: DeployMode;
  versionId?: string;
  url?: string;
  dryRun: boolean;
}

const WORKER_DIR = path.resolve(process.cwd(), 'apps/worker');

const DEPLOY_MODES = new Set<DeployMode>(['staging', 'prod', 'rollback']);

function parseDeployMode(raw: string | undefined): DeployMode {
  if (!raw || !DEPLOY_MODES.has(raw as DeployMode)) {
    throw new Error(
      'Usage: node scripts/deploy.ts <staging|prod|rollback> [version-id] [--url <url>] [--dry-run]',
    );
  }
  return raw as DeployMode;
}

function parseArgs(argv: string[]): ParsedArgs {
  const mode = parseDeployMode(argv[0]);
  const rest = argv.slice(1).filter((a) => a !== '--');
  let url: string | undefined;
  let versionId: string | undefined;
  let dryRun = false;

  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--url' && rest[i + 1]) {
      url = rest[++i]!.replace(/\/+$/, '');
    } else if (mode === 'rollback' && !arg.startsWith('--') && !versionId) {
      versionId = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { mode, versionId, url, dryRun };
}

function capture(cmd: string, args: string[], cwd = process.cwd()): string {
  return execFileSync(cmd, args, { cwd, encoding: 'utf-8' }).trim();
}

function runInherit(cmd: string, args: string[], cwd = process.cwd()): void {
  execFileSync(cmd, args, { cwd, stdio: 'inherit' });
}

function readAppVersion(): string {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf-8')) as {
    version?: string;
  };
  return pkg.version ?? '0.0.0';
}

function getGitMeta(): { fullSha: string; shortSha: string; subject: string } {
  const fullSha = capture('git', ['rev-parse', 'HEAD']);
  const shortSha = fullSha.slice(0, 7);
  const subject = capture('git', ['log', '-1', '--pretty=%s']).slice(0, 80);
  return { fullSha, shortSha, subject };
}

function assertGreenMainCi(fullSha: string): void {
  const raw = capture('gh', [
    'run',
    'list',
    '--branch',
    'main',
    '--commit',
    fullSha,
    '--workflow',
    'CI',
    '--json',
    'conclusion,status,databaseId',
    '-L',
    '5',
  ]);
  const runs = JSON.parse(raw) as Array<{
    conclusion: string;
    status: string;
    databaseId: number;
  }>;
  const passed = runs.some((r) => r.status === 'completed' && r.conclusion === 'success');
  if (!passed) {
    throw new Error(
      `Pre-flight failed: no passing GitHub CI run found for commit ${fullSha.slice(0, 7)} on main.`,
    );
  }
  console.log(`OK: GitHub CI green on main for ${fullSha.slice(0, 7)}.`);
}

function assertProdPreflight(fullSha: string): void {
  const branch = capture('git', ['branch', '--show-current']);
  if (branch !== 'main') {
    throw new Error(`Pre-flight failed: prod deploy requires branch "main" (got "${branch}").`);
  }
  const dirty = capture('git', ['status', '--porcelain']);
  if (dirty) {
    throw new Error('Pre-flight failed: working tree is dirty. Commit or stash changes first.');
  }
  runInherit('git', ['fetch', 'origin', 'main']);
  const remoteSha = capture('git', ['rev-parse', 'origin/main']);
  if (remoteSha !== fullSha) {
    throw new Error(
      `Pre-flight failed: HEAD (${fullSha.slice(0, 7)}) != origin/main (${remoteSha.slice(0, 7)}). Sync main via PR merge first.`,
    );
  }
  assertGreenMainCi(fullSha);
}

function assertWranglerAuth(): void {
  try {
    runInherit('pnpm', ['exec', 'wrangler', 'whoami'], WORKER_DIR);
  } catch {
    throw new Error(
      'Wrangler is not authenticated. Run `npx wrangler login` in your personal terminal (outside agent sessions) and retry.',
    );
  }
}

function resolveSmokeUrl(args: ParsedArgs): string | undefined {
  if (args.url) return args.url;
  const envKey = args.mode === 'staging' ? 'STAGING_URL' : 'PROD_URL';
  const fromEnv = process.env[envKey];
  return fromEnv ? fromEnv.replace(/\/+$/, '') : undefined;
}

function buildVarArgs(envName: 'staging' | 'production', version: string, sha: string): string[] {
  return [
    '--var',
    `APP_ENV:${envName}`,
    '--var',
    `APP_VERSION:${version}`,
    '--var',
    `COMMIT_SHA:${sha}`,
  ];
}

async function tryFetchJson(
  url: string,
  check: (data: Record<string, unknown>) => boolean,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; reason: string }> {
  try {
    const res = await fetch(url);
    const data = (await res.json()) as Record<string, unknown>;
    if (res.ok && check(data)) return { ok: true, data };
    return { ok: false, reason: `status=${res.status} body=${JSON.stringify(data)}` };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

async function fetchJsonWithRetry(
  url: string,
  attempts: number,
  check: (data: Record<string, unknown>) => boolean,
): Promise<Record<string, unknown>> {
  let lastErr = 'no response';
  for (let i = 1; i <= attempts; i++) {
    const result = await tryFetchJson(url, check);
    if (result.ok) return result.data;
    lastErr = result.reason;
    if (i < attempts) await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error(`Smoke check failed for ${url}: ${lastErr}`);
}

async function smokeCheckHealth(baseUrl: string, expectedSha?: string): Promise<void> {
  const health = await fetchJsonWithRetry(
    `${baseUrl}/api/health`,
    5,
    (data) => data.ok === true && (!expectedSha || data.commitSha === expectedSha),
  );
  console.log(`OK: /api/health -> ${JSON.stringify(health)}`);
}

async function smokeCheckRoomAndSpa(baseUrl: string): Promise<void> {
  const rootRes = await fetch(`${baseUrl}/`);
  if (!rootRes.ok) {
    throw new Error(`Smoke check failed: GET ${baseUrl}/ returned HTTP ${rootRes.status}.`);
  }
  const createRes = await fetch(`${baseUrl}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gameId: 'monopoly', hostName: 'SmokeTest' }),
  });
  if (createRes.status !== 201) {
    throw new Error(`Smoke check failed: POST /api/rooms returned HTTP ${createRes.status}.`);
  }
  const created = (await createRes.json()) as { roomCode?: string };
  if (!created.roomCode) {
    throw new Error('Smoke check failed: POST /api/rooms returned no roomCode.');
  }
  const previewRes = await fetch(`${baseUrl}/api/rooms/${created.roomCode}`);
  if (!previewRes.ok) {
    throw new Error(
      `Smoke check failed: GET /api/rooms/${created.roomCode} returned HTTP ${previewRes.status}.`,
    );
  }
  console.log(`OK: SPA (200) and room round-trip (${created.roomCode}) verified.`);
}

async function runSmoke(baseUrl: string | undefined, expectedSha?: string): Promise<void> {
  if (!baseUrl) {
    console.log('SKIP: No --url (or STAGING_URL/PROD_URL) provided; skipping HTTP smoke checks.');
    return;
  }
  await smokeCheckHealth(baseUrl, expectedSha);
  await smokeCheckRoomAndSpa(baseUrl);
}

async function deployStaging(args: ParsedArgs): Promise<void> {
  const { shortSha } = getGitMeta();
  const version = readAppVersion();
  const varArgs = buildVarArgs('staging', version, shortSha);
  if (!args.dryRun) assertWranglerAuth();
  runInherit('pnpm', ['run', 'build']);
  const deployArgs = ['exec', 'wrangler', 'deploy', '--env', 'staging', ...varArgs];
  if (args.dryRun) deployArgs.push('--dry-run');
  runInherit('pnpm', deployArgs, WORKER_DIR);
  if (!args.dryRun) await runSmoke(resolveSmokeUrl(args), shortSha);
  console.log(`DONE: staging deploy ${args.dryRun ? '(dry-run) ' : ''}complete (${shortSha}).`);
}

async function deployProd(args: ParsedArgs): Promise<void> {
  const { fullSha, shortSha, subject } = getGitMeta();
  const version = readAppVersion();
  const varArgs = buildVarArgs('production', version, shortSha);
  if (!args.dryRun) {
    assertProdPreflight(fullSha);
    assertWranglerAuth();
  } else {
    console.log(`DRY-RUN: would enforce prod pre-flight on main @ ${shortSha}.`);
  }
  runInherit('pnpm', ['run', 'build']);
  if (!args.dryRun) {
    runInherit(
      'pnpm',
      [
        'exec',
        'wrangler',
        'versions',
        'upload',
        '--env=',
        '--tag',
        shortSha,
        '--message',
        subject,
        ...varArgs,
      ],
      WORKER_DIR,
    );
  }
  const deployArgs = ['exec', 'wrangler', 'deploy', '--env=', ...varArgs];
  if (args.dryRun) deployArgs.push('--dry-run');
  runInherit('pnpm', deployArgs, WORKER_DIR);
  if (!args.dryRun) await runSmoke(resolveSmokeUrl(args), shortSha);
  console.log(
    `DONE: prod deploy ${args.dryRun ? '(dry-run) ' : ''}complete (v${version} @ ${shortSha}).`,
  );
}

async function rollbackProd(args: ParsedArgs): Promise<void> {
  const rollbackArgs = ['exec', 'wrangler', 'rollback', '--env='];
  if (args.versionId) rollbackArgs.push(args.versionId);
  console.log(
    'NOTE: wrangler rollback reverts Worker code only; SQLite GameRoomDO data is NOT rolled back.',
  );
  if (args.dryRun) {
    console.log(`DRY-RUN: would run pnpm ${rollbackArgs.join(' ')} in ${WORKER_DIR}`);
    return;
  }
  assertWranglerAuth();
  runInherit('pnpm', rollbackArgs, WORKER_DIR);
  const smokeUrl = resolveSmokeUrl(args);
  if (smokeUrl) await smokeCheckHealth(smokeUrl);
  console.log('DONE: prod rollback complete.');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode === 'staging') {
    await deployStaging(args);
  } else if (args.mode === 'prod') {
    await deployProd(args);
  } else {
    await rollbackProd(args);
  }
}

main().catch((err: unknown) => {
  console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

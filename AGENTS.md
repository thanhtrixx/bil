# AGENTS.md — Agent-Native Engineering Contract for BIL (3D Monopoly)

## 1. Environment & Tooling
- Use **`pnpm`** exclusively (never mix lockfiles).
- Never edit `SYMBOL_CATALOG.md` manually; regenerate it with `pnpm run catalog`.

## 2. Discovery-First & Reuse Gate (Mandatory Before Writing Code)
Before writing any new helper, constant, validation schema, domain rule, or UI component:
1. **Run `pnpm run catalog:find <query>`** (or `node scripts/gen-catalog.ts --pkg @bil/shared`) to search existing exported symbols in <1s, or read `SYMBOL_CATALOG.md` (`@bil/shared`, `@bil/engine`, `@bil/ui/primitives`).
2. If LSP MCP tools are available, use `find_references`, `hover`, and `rename_symbol` instead of broad `grep` scans.
3. Follow the strict **Reuse Hierarchy**:
   - **Reuse as-is** if an existing symbol matches the intent (e.g., `COLOR_GROUPS`, `formatMoney`, `clamp`, `nextMulberry32`, `downloadJsonFile`, `ColorGroupDot`, `BuildingBadge`, `CashInputGroup`, `PlayerMedallion`, `PropertyRowItem`).
   - **Extend parameters/options** (backwards-compatibly) if an existing symbol is >80% aligned.
   - **Extract** shared pure logic into `@bil/shared` (cross-package contracts/formatters), `@bil/engine` (pure Monopoly domain), or `@bil/ui/primitives` (reusable React UI atoms) whenever two modules need the same logic.
   - **Create new** only when no existing symbol covers the intent.

## 3. Package Boundaries & Public Surface (Enforced by `dependency-cruiser` & `exports`)
- `@bil/shared` (`packages/shared`): **100% Pure TypeScript, zero dependencies**. Cross-package contracts (`QualityTier`, `AudioSettings`, `AnimationSpeed`) and shared format/utility helpers (`formatMoney`, `downloadJsonFile`).
- `@bil/game-core` (`packages/game-core`): **100% Pure TypeScript + Zod**. Multi-game platform contracts (`GameDefinition`, `GameRegistry`), reusable deterministic mechanics kits (`TurnRingState`, `SimultaneousCollector`, RNG), generic room protocol schemas, and `verifyGameDefinition` compliance verifier. No React, DOM, Three.js, or `Math.random()`.
- `@bil/engine` (`packages/engine`): **100% Pure TypeScript + Zod**. No React, no DOM, no Three.js, no `Math.random()`. All randomness uses `rngState` in `GameState`.
- `@bil/audio` (`packages/audio`): Standalone Web Audio procedural SFX & BGM synthesizer. No React, Three.js, `@bil/scene-3d`, or `@bil/ui`.
- `@bil/scene-3d` (`packages/scene-3d`): Three.js / R3F 3D board, tokens, dice, instanced buildings, animation director, and debug harness. Cannot import `@bil/ui`.
- `@bil/ui` (`packages/ui`): Responsive React + Tailwind HUD, native `<dialog>` modals, reusable `primitives/`, and bilingual (`vi`/`en`) copy. Cannot import Three.js or `@bil/scene-3d`.
- `apps/web`: Composition root wiring `@bil/shared`, `@bil/engine`, `@bil/scene-3d`, `@bil/ui`, and `@bil/audio`.
- **Public vs. Internal**: Import cross-package APIs **only** from package entry points (`@bil/*`). Never import another package's or sibling module's `_internal/` directory.
- **Intent-First JSDoc**: Every public exported function, schema, constant, or UI primitive MUST declare explicit types and a concise 1-line JSDoc describing **when to use it and key constraints** (feeds directly into `SYMBOL_CATALOG.md`).

## 4. Standard Feature & Impact-First Refactoring Workflow
1. **Impact Check**: Before modifying a shared signature, list all callers via LSP or targeted symbol search.
2. **Schema & Types**: Update `packages/engine/src/types.ts`, `commands.ts`, or `events.ts` (or `packages/shared` for presentation contracts).
3. **Pure Rule + Tests**: Implement in `packages/engine/src/rules/`, wire into `applyCommand.ts`, and add unit + invariant checks in `packages/engine/src/__tests__/`.
4. **3D / Audio Reaction**: Handle new `DomainEvent`s in `packages/scene-3d/src/director/` and `packages/audio/src/soundEngine.ts`.
5. **UI**: Reuse `packages/ui/src/primitives/` and bind legal commands via `getLegalCommandTypes` in `packages/ui`.
6. **Zero Dead Code**: Immediately delete obsolete helpers, files, and exports after migrating callers.

## 5. Performance & GPU Hygiene Rules
- **Zero React `setState` in `useFrame`**: Read from Zustand `.getState()` or refs inside `useFrame`.
- **InstancedMesh**: Keep houses, hotels, ownership markers, and repeating props instanced.
- **Dispose GPU resources**: Any dynamic `CanvasTexture` or `BufferGeometry` must be disposed on map/language switch and unmount.
- **Playwright Budget**: `drawCalls <= 90`, `triangles <= 160000`, 0 console/WebGL errors.

## 6. Debug Harness (`window.__BIL_DEBUG__`)
Available in browser & Playwright tests:
- `loadScenario(id)` (`overview-vietnam`, `overview-international`, `midgame-hotels`, `auction-active`, `trade-modal`, `bankruptcy-debt`, `gameover-summary`)
- `setCamera(preset | { pos, target })`
- `setQuality('low' | 'medium' | 'high')`
- `setLanguage('vi' | 'en')`
- `getPerfStats()`
- `waitForIdle()`

## 7. Verification Gate (Definition of Done)
A task is **NOT complete** until `pnpm run check` exits with code `0` (and `pnpm run verify:all` passes for UI/3D/build changes). Local `.githooks/pre-commit` runs `pnpm run precommit`, and `.githooks/pre-push` runs `pnpm run check:ci`:
- `catalog` / `catalog:check` / `catalog:find`: `SYMBOL_CATALOG.md` matches the AST, enforces `--strict-jsdoc`, and supports fast `<1s` symbol lookup.
- `lint` / `lint:ci`: Zero Biome lint, format, `useExhaustiveDependencies`, or cognitive complexity (`<= 10`) errors across `packages`, `apps`, `scripts`, and `tests`.
- `types`: Zero `tsc --noEmit` errors across all workspaces and `tsconfig.tools.json` (`scripts/`, `tests/`, `playwright.config.ts`).
- `arch`: Zero `dependency-cruiser` boundary, circular, deep-import, or `_internal/` violations.
- `dead`: Zero `knip` unused files, exports, types, or dependencies.
- `dup`: Zero `jscpd` duplicate-code clones (`threshold: 0`).
- `health`: Zero `check-code-health.ts` violations (i18n parity, engine/worker purity, scene-3d GPU hygiene, public catalog coverage, file-size & tight ratchet, duplicate/shadow functions, canonical API enforcement, and doc-drift).
- `test:unit`: All Vitest suites across all 13 workspaces (`test:game-core`, `test:game-uno`, `test:game-bau-cua`, `test:game-lo-to`, `test:game-tien-len`, `test:game-xi-dach`, `test:engine`, `test:worker`, `test:shared`, `test:audio`, `test:scene-3d`, `test:ui`, `test:web`) pass.
- `verify:all`: Full `check:ci` + production `build` + Playwright visual regression & WebGL budget tests.

## 8. Cloud ↔ Local Sync (`ssync`)
Follow [docs/SYNC_PROTOCOL.md](docs/SYNC_PROTOCOL.md) (project ID `bil`) for all Cloud ↔ Local handoffs:
- Code patches/bundles from Cloud: `ssync apply` (runs `pnpm run check:ci` and auto-commits on pass).
- Export local commits / clean snapshot to Cloud: `ssync export bil` or `ssync export bil --full`.
- Operational note: avoid running `ssync apply` directly on `main` once branch protection is enabled; checkout a working branch first.

## 9. Agent ↔ Human Delivery WoW, PR Governance & Security
- **Standard Flow**: Intake & Risk Tier → Plan & Design (Human approves **Tier M/L**) → Branch from `origin/main` → Implement + shift-left tests → Self-review + `pnpm run check:ci` (and `pnpm run verify:all` for UI/3D/build) → Atomic commit & push → Open PR (fill template) → Wait for GitHub CI green → Human review & **Squash Merge** → Local manual deploy **only when Human explicitly instructs**.
- **3-State Definition of Done**:
  - **IMPLEMENTED** (not done): code changed and `pnpm run check` passed locally.
  - **READY_FOR_REVIEW** (default agent completion): on a feature branch (never `main`), committed cleanly, pushed, PR opened with template/evidence, and GitHub CI status reported (self-fix CI failures without weakening checks).
  - **RELEASED**: PR squash-merged into `main`, CI green on `main`, and local manual deploy completed + smoke-checked after explicit Human instruction.
- **Risk Tiers**:
  - **Tier S (Low)**: docs, i18n copy, tests only, small internal refactor.
  - **Tier M (Standard)**: game/UI/3D feature, `@bil/engine` rule, bot/audio change.
  - **Tier L (High)**: WebSocket protocol, `GameRoomDO` / `RoomInternalState` schema, `apps/worker/wrangler.jsonc`, dependencies, CI/deploy config (requires migration & rollback plan).
- **Hard Guardrails & Zero-Secret Exposure**:
  - **NEVER** read, `cat`, `grep`, `source`, print, or upload `.env` or secret files. Use `.env.example` for documented variable names only.
  - **NEVER** push directly to `main`, force-push `main`, or pass `--no-verify`.
  - **NEVER** deploy to production automatically after a PR merge; wait for explicit Human deploy instruction and run only from clean `main` synced with `origin/main` and green CI (using Human's `wrangler login` session stored outside the repo).
- **Local Manual Deploy Scripts**:
  - `pnpm run deploy:staging`: build and deploy `env.staging` (`bil-multiplayer-staging`) with optional `--url` smoke checks.
  - `pnpm run deploy:prod`: enforce clean `main` + `origin/main` sync + green GitHub CI, upload a tagged Worker version, deploy top-level production (`--env=`), and smoke-check `/api/health` (commit SHA), `POST /api/rooms`, and `/`.
  - `pnpm run rollback:prod`: run `wrangler rollback --env=` (Worker code only; keep `GameRoomDO` schema changes backwards-compatible).

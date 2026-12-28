## Summary
<!-- What changed and why? Keep it concise. -->

## Risk Tier
- [ ] **Tier S (Low)** — docs, i18n copy, tests only, minor internal refactor
- [ ] **Tier M (Standard)** — game/UI/3D feature, `@bil/engine` rule, bot/audio change
- [ ] **Tier L (High)** — WebSocket protocol, `GameRoomDO` / `RoomInternalState`, `wrangler.jsonc`, dependencies, CI/deploy workflow

## Reuse & Impact Check
- [ ] Checked existing symbols via `pnpm run catalog:find <query>` (reused/extended before creating new)
- [ ] Verified package boundaries & public entry points (`@bil/*`, no cross-package `_internal/` imports)
- [ ] Confirmed no secrets or `.env` values are included in diff

## Verification Evidence
- [ ] `pnpm run check:ci` passes locally
- [ ] `pnpm run build` passes (required for Tier M/L or build/UI/3D changes)
- [ ] `pnpm run test:visual` passes (required for UI/3D changes)
- [ ] GitHub CI checks green

<!-- Paste perf stats, screenshots, or command summary if applicable -->

## Migration & Rollback Plan (Required for Tier L)
<!-- For GameRoomDO / protocol / config changes: describe backwards-compatibility and rollback steps. Write N/A for Tier S/M. -->
N/A

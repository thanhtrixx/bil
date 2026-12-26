# Agent Sync Protocol (`ssync` v1.0)

> **Audience**: Both the **Cloud AI Producer** and the **Local Coding Agent** working on `bil` (3D Monopoly monorepo).
> **Purpose**: Keep Local (macOS) and Cloud strictly synchronized via the global `ssync` CLI with zero manual `cd`, zero base-commit drift, and zero leftover files in `~/Downloads/`.

## 1. Strict 2-Lane Separation

| Lane | Content | Artifact Pattern | User Command |
| :--- | :--- | :--- | :--- |
| **Lane 1 — Asset / Media Pack** | Non-code game assets (textures, audio, models, external data packs) | `bil__media__<slug>.zip` | `ssync media` |
| **Lane 2 — Engine Code / Docs** | Git-tracked `packages/`, `apps/`, `scripts/`, `tests/`, `docs/`, `AGENTS.md`, `SYMBOL_CATALOG.md`, root config files | `bil__code__<slug>.patch` (or `.zip` for new/binary files) | `ssync apply` |
| **Local → Cloud Sync** | Local commits ahead of `cloud-sync-head` or full clean code archive | `bil__local__<YYYYMMDD_HHMM>.patch` / `bil__snapshot__<YYYYMMDD>.tar.gz` | `ssync export bil [--full]` |

**Hard Rule**: Never bundle `packages/`, `apps/`, `scripts/`, `tests/`, or root config files inside a `__media__` ZIP. `ssync media` will hard-block any archive touching `protected_paths`.

## 2. Rules for the Cloud AI Producer

1. **Always use exact `ssync` artifact filenames**:
   - Code patch: `bil__code__<slug>.patch` (e.g., `bil__code__fix-auction-timer.patch`)
   - Code bundle (when adding binary/many new files): `bil__code__<slug>.zip`
   - Media/asset pack: `bil__media__<slug>.zip`
2. **Prepend `# sync-meta:` to every `.patch` file**:
   ```text
   # sync-meta: project=bil base=<short_sha> slug=<slug> msg="<conventional commit message>"
   ```
3. **Give a 1-line `ssync` handoff command**:
   - After delivering a code patch/ZIP: `ssync apply` (runs `pnpm run check:ci` and auto-commits on pass; use `ssync apply --no-test` for docs-only updates).
   - After delivering an asset/media pack: `ssync media` (unpacks and runs `pnpm run build`).
   - Do NOT give manual `cd ... && unzip -o ~/Downloads/... && rm -f ...` commands.
4. **Never guess stale engine state**: If a local change is needed before generating a Cloud patch, ask the user to run `ssync export bil` (or `ssync export bil --full` in a fresh chat) and attach the exported file.

## 3. Rules for the Local Coding Agent

1. **Respect the `cloud-sync-head` cursor**:
   - Commit local fixes cleanly in Git before syncing back to Cloud (after `pnpm run check` passes).
   - When the user asks to share local changes with Cloud, run `ssync export bil` (incremental) or `ssync export bil --full` (new Cloud session).
   - Do not manually delete or rewrite `cloud-sync-head` unless intentionally resetting sync state.
2. **Keep `projects.toml` accurate**:
   - Whenever build/test commands, `snapshot_paths`, or root path changes, update `~/.config/studio-sync/projects.toml` and verify with `ssync doctor`.
3. **Handle `ssync apply` failures cleanly**:
   - If `ssync apply` aborts due to conflict or failed `pnpm run check:ci`, the downloaded file remains intact in `~/Downloads/`. Resolve the conflict or fix the check, commit cleanly, advance `cloud-sync-head` if synced, and remove the processed file from `~/Downloads/`.
4. **Keep `--full` snapshots lightweight**:
   - `tests/visual-e2e/visual-regression.spec.ts-snapshots/` PNGs are excluded via `snapshot_paths` in `~/.config/studio-sync/projects.toml` so `ssync export bil --full` stays lightweight (`< 1 MB`).

## 4. Quick Reference for the User

```bash
ssync apply                  # Apply latest Cloud code patch/zip -> pnpm run check:ci -> auto-commit -> delete download
ssync media                  # Unzip latest Media/Asset pack -> delete zip -> pnpm run build
ssync media --no-render      # Unpack Media/Asset pack only without building
ssync export bil             # Export local commits since cloud-sync-head as a patch for Cloud
ssync export bil --full      # Export full clean code snapshot (.tar.gz) for a fresh Cloud chat
ssync status bil             # Check sync cursor, dirty tree, and pending Downloads for bil
ssync doctor                 # Verify config, paths, and prerequisites
```

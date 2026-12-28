# BIL Architecture

## Command -> Pure Reducer -> Domain Events -> Presentation

```text
User / AI Bot / Network
        │
        ▼ (GameCommand)
  @bil/engine :: applyCommand(state, cmd)
        │
        ├──► nextState (immutable GameState + deterministic rngState)
        └──► events[] (DomainEvent[])
                │
                ├──► @bil/scene-3d :: AnimationDirector.enqueueEvents(events, nextState)
                ├──► @bil/audio    :: SoundEngine.playForEvents(events)
                └──► @bil/ui       :: HUD + ActivityFeed + Modals
```

## Key Design Decisions
- **Deterministic PRNG inside `GameState`**: `rngState` is stored directly on `GameState`. Replaying `(seed, commandLog)` produces bit-identical states.
- **Data-Driven Maps**: `vietnam` and `international` boards live in `packages/engine/src/maps/` with bilingual `vi`/`en` names and shared economic curves.
- **Transport-Ready Session**: `GameTransport` + `LocalGameSession` in `@bil/engine` allow plugging in a WebSocket server later without rewriting rules or UI.
- **Adaptive Quality Tiers**: `low`, `medium`, `high` control DPR, shadow maps, antialiasing, decorative props, and particle VFX.

## Zero-Cost Online Multiplayer (`apps/worker`)

- **Authoritative Cloudflare Worker + SQLite Durable Object (`GameRoomDO`)**: Each 6-character room code routes deterministically via `env.GAME_ROOM.getByName(code)` to an independent `GameRoomDO` running `@bil/engine` directly.
- **WebSocket Hibernation API**: Sockets are accepted with `ctx.acceptWebSocket` and `serializeAttachment({ playerId })` so idle rooms incur 0 GB-s duration charges.
- **Minimal SQLite Writes**: Room state is persisted as a single JSON row (`room_state`) on game/lobby mutations (emotes do not write to SQLite), with a 2-hour idle cleanup alarm.
- **Server-Side Redaction**: `redactStateForClient(state)` zeroes `seed`, `rngState`, `chanceDeck`, and `chestDeck` before broadcasting state to clients.
- **Resilient Seat Recovery & AFK Takeover**: Players reconnect via `seatToken` stored in `localStorage`; missed human turns trigger a safe timeout action and switch to Bot AI takeover after 2 consecutive timeouts until the player clicks Resume Control.

## Shared Tabletop 3D Kit (`@bil/scene-3d/tabletop`)

- **Single Source of Truth**: Architectural decisions live in `docs/`; keep source code free of stale comments describing superseded rendering modes.
- **Hybrid 3D Stage + HTML HUD**: Every 3D tabletop game renders a WebGL stage (`TabletopStage`) paired with crisp overlaid HTML/Tailwind HUD controls, adaptive `low`/`medium`/`high` `QualityTier`, WebGL context-lost recovery, and demand-driven rendering (`frameloop="demand"`).
- **Bundle Isolation**: `packages/scene-3d/src/tabletop/` stays free of `@bil/engine` runtime and type imports so lazy non-Monopoly game chunks never pull Monopoly maps or landmarks.
- **Reusable Primitives**: `Dice3D` (1..N dice with pluggable 3x2 face atlas drawers for Monopoly, Bầu Cua, Cờ Cá Ngựa, Ludo), `InstancedCardBatch3D` single-atlas instanced card decks/fans/batches/flights (`createStandardCardAtlas`, `createUnoCardAtlas`, `computeCardDealArcPose`), `DirectionRing3D`, `ResponsiveTableCameraRig`, `ChipStack3D`, `TabletopVfx`, `TabletopLightingRig`, `TabletopStage`, and composed stages (`BauCuaStage3D`, `UnoStage3D`, `TienLenStage3D`, `XiDachStage3D`, `LoToStage3D`).

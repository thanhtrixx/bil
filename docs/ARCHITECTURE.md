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

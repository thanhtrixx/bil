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

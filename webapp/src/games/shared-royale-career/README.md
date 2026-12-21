# Local Career progression: Bowling Royale and Rooftop Royale

Shared by the two new game adapters only. No API, real balance or reward operation.
Keep this directory independent of either runtime and unrelated existing games.

1. Read the selected game's snapshot with `readCareerProgress(storage, gameId)`.
2. Start an unlocked mission with `beginCareerRun(storage, gameId, missionId)`. Only
   a `started` response has a run. Mount the runtime with a fresh key derived from
   its `runId`; for Rooftop pass `run.courseId`. Beginning another run atomically
   replaces the local active identity in a single storage record.
3. On a completed Bowling scoreboard use the engine's `bowlingCareerTelemetry`
   frame-mark totals, not raw tenth-frame fill balls. On Rooftop terminal
   `onFinish` use `rooftopCareerTelemetry`; it rejects VS AI/time-trial results.
4. Submit `commitCareerResult(storage, gameId, {runId, missionId, telemetry})`.
   Keep the same run ID when retrying a failed storage write. `recorded` may pass
   or fail its goal; `duplicate` returns the already-saved result without a write.
   Never create a new run from inside a finish callback.
5. Render the returned progress, with completed, available and locked missions.
   A failed attempt can be replayed without changing previous clears. Replaying
   a cleared mission is allowed; the first-clear receipt remains stable.

Version 1 uses separate local-storage keys per game and retains only an active
run, the most recent terminal result, and at most three first-clear records.
Invalid or newer save versions are never silently erased. Old callbacks with
superseded run IDs cannot progress the Career. This is a one-device preview
profile, not per-account/cloud synchronization or simultaneous multi-tab
editing support. It is not an online anti-cheat or wallet receipt.

`node --test webapp/src/games/shared-royale-career/career.test.mjs`

// Optional deterministic replay. Run with no arguments for all live circuits,
// or pass track IDs, e.g. node test/racingPackPace.benchmark.mjs tirana-riza-abazi
import assert from 'node:assert/strict';
import {TRACKS, STEP, createRacer, makeTrack, stepRace} from '../webapp/src/games/kartroyale/simulation.mjs';

const requested = new Set(process.argv.slice(2));
for (const id of requested) assert.ok(TRACKS.some(t => t.id === id), 'Unknown circuit ' + id);
const options = {localTrackRivals: true, localSteeringPolish: true};
for (const {id} of TRACKS) {
  if (requested.size && !requested.has(id)) continue;
  const track = makeTrack(id);
  const pack = Array.from({length: 6}, (_, i) => createRacer(track, 'ai-' + i, 'AI ' + i, i, true));
  const marks = pack.map(() => ({peak: -1, tick: 0}));
  let maxStall = 0, recoveryCount = 0, wallTicks = 0;
  const deadline = Math.ceil((track.length / 8 + 25) / STEP);
  for (let tick = 1; tick < deadline && pack.some(r => r.lap <= 1); ++tick) {
    const time = tick * STEP;
    stepRace(pack, track, STEP, time, 'pro', options);
    pack.forEach((r, i) => {
      if (r.lap > 1) return;
      // A stall lasts until the kart advances two more metres past its
      // previous mark. This counts lost ground as well as standstills.
      const mark = marks[i];
      if (r.progress - mark.peak > 2 / track.length) {
        mark.peak = r.progress;
        mark.tick = tick;
      } else maxStall = Math.max(maxStall, (tick - mark.tick) * STEP);
      if (r.recoveryAt === time) ++recoveryCount;
      if (r.wallContact) ++wallTicks;
    });
  }
  console.log(JSON.stringify({
    id, lapSeconds: pack.map(r => r.lap > 1 ? Number(r.lapTimes[0].toFixed(1)) : null),
    recoveryCount, maxStallSeconds: Number(maxStall.toFixed(1)), wallTicks
  }));
  assert.ok(pack.every(r => r.lap > 1 && r.lapTimes[0] > 0), id + ' has an incomplete field');
}

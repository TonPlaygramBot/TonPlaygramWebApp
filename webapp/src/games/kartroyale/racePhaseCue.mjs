import {isFinalLap} from './raceNavigation.mjs';

// Only reflect observed race state. These cues never change physics, standings or rewards.
export function racePhaseCue(frame) {
  if (!frame || frame.online || frame.timeTrial || frame.freeRoam || frame.combat ||
      frame.countdown || frame.retired || frame.reversing || frame.telemetry?.valid === false ||
      frame.nightShowdown === 'ahead' || !Number.isFinite(frame.lapTime) || frame.lapTime < 0) return null;
  const {lap, lapTime, position} = frame;
  const rivals = (frame.rivals ?? []).filter(rival => !rival.player && !rival.finished);
  if (position < 1 || !rivals.length) return null;
  if (isFinalLap(frame.track,lap) && lapTime < 4) return 'final';
  if (lap === 1 && lapTime < 4) return 'launch';
  if (lap === 2 && lapTime < 4) return 'middle';
  if (frame.speed < 5 || frame.airborne || frame.drifting) return null;
  const ahead = rivals.find(rival => rival.ahead && rival.position === position - 1);
  const behind = rivals.find(rival => !rival.ahead && rival.position === position + 1);
  if (ahead?.meters <= 18 && frame.slipstream > 0.2) return 'draft';
  if (ahead?.meters <= 10 && behind?.meters <= 10) return 'pack';
  if (position === 1 && behind?.meters <= 12) return 'defend';
  if (ahead?.meters <= 14) return 'chase';
  return null;
}

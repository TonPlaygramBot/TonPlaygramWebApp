// Ask the existing cushion/ball ray caster for a second leg starting just
// inside the cushion. This is a camera hint, never part of rules or physics.
export function predictPoolRoyaleRebound(first, cue, balls, cast, radius) {
  const { impact, railNormal, cueDir } = first;
  if (!railNormal || !cueDir || !impact || !cue?.pos) return null;
  const origin = impact.clone().addScaledVector(railNormal, radius * 0.01);
  const rebound = cast({ active: true, pos: origin }, cueDir, balls.filter(b => b !== cue));
  return {
    points: [cue.pos.clone(), impact.clone(), rebound.targetBall?.pos.clone() ?? rebound.impact],
    targetId: rebound.targetBall?.id ?? null
  };
}

// The automatic cut must use the same authored rig as the break. An explicit
// 2D selection belongs to the player; recorded playback owns its own camera.
export function selectPoolRoyaleImpactView(rebound, replayActive) {
  if (!rebound || replayActive) return null;
  return rebound.keepFullTable ? 'top' : 'rail';
}

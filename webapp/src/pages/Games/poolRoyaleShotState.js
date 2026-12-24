import * as THREE from 'three';

export const SHOT_STATE = Object.freeze({
  IDLE: 'idle',
  DRAGGING: 'dragging',
  STRIKING: 'striking'
});

export const resolveCommittedShot = ({
  capturedDragPower,
  fallbackPower = 0,
  minStrikePower = 0.02
}) => {
  const captured = Number.isFinite(capturedDragPower) ? capturedDragPower : fallbackPower;
  const clampedPower = THREE.MathUtils.clamp(captured, 0, 1);
  return {
    shotPower: clampedPower,
    state: clampedPower > minStrikePower ? SHOT_STATE.STRIKING : SHOT_STATE.IDLE
  };
};

export const resolvePoolRoyaleShotPowerScale = (power) => {
  const clampedPower = THREE.MathUtils.clamp(Number.isFinite(power) ? power : 0, 0, 1);
  const highEndT = THREE.MathUtils.clamp((clampedPower - 0.6) / 0.4, 0, 1);
  // Keep the proven max and lower strokes. Ease the last part of the pull
  // instead of concentrating the boost at the very end of the slider.
  const highEndBoost = highEndT * highEndT * 0.55 * (1 + 0.7 * (1 - highEndT));
  return clampedPower * (1 + highEndBoost);
};

// Snooker retains its existing finesse range and gains 3% only at the top.
// Both live strikes and guide simulation use this complete multiplier.
export const resolveSnookerRoyalShotPowerScale = (power, minFactor = 0.25, powerRange = 0.75) => {
  const p = THREE.MathUtils.clamp(Number.isFinite(power) ? power : 0, 0, 1);
  const highEndT = THREE.MathUtils.clamp((p - 0.6) / 0.4, 0, 1);
  return minFactor + powerRange * p + 0.03 * highEndT * highEndT;
};

export const easeOut = (t) => 1 - Math.pow(1 - THREE.MathUtils.clamp(t, 0, 1), 3);

export function resolvePoolRoyalReleasePower({ busy, committedPower, currentPower, minPower = 0.02 }) {
  if (busy) return null;
  const value = Number.isFinite(committedPower) ? committedPower : currentPower;
  const power = THREE.MathUtils.clamp(Number.isFinite(value) ? value : 0, 0, 1);
  return power >= minPower ? power : null;
}

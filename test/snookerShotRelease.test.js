import { releaseSnookerShot } from '../webapp/src/pages/Games/snookerShotRelease.js';

describe('Snooker Royal shot release', () => {
  test('fires only on a fresh release after the handler is ready', () => {
    const fire = jest.fn();
    expect(releaseSnookerShot({ fire: null, power: 0.64 })).toBe(false);
    expect(releaseSnookerShot({ fire, power: 0.72 })).toBe(true);
    expect(fire).toHaveBeenCalledTimes(1);
    expect(fire).toHaveBeenCalledWith(0.72);
  });

  test('a rejected walking release is not retried or replayed', () => {
    const fire = jest.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(releaseSnookerShot({ fire, power: 0.9 })).toBe(false);
    expect(releaseSnookerShot({ fire, power: 0.45 })).toBe(true);
    expect(fire.mock.calls).toEqual([[0.9], [0.45]]);
  });

  test('does not fire an invalid release', () => {
    const fire = jest.fn();
    for (const power of [0, -1, NaN, Infinity, null]) {
      expect(releaseSnookerShot({ fire, power })).toBe(false);
    }
    expect(fire).not.toHaveBeenCalled();
  });
});

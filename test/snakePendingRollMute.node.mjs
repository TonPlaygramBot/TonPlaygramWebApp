import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../webapp/src/pages/Games/SnakeAndLadder.jsx', import.meta.url), 'utf8');
const from = source.indexOf('  const playDiceRollSound = useCallback(');
const until = source.indexOf('  const getPreviousTurn', from);
assert.ok(from >= 0 && until > from);
const callback = source.slice(from, until);
const setup = ({ initialMute, play }) => {
  let mutedNow = initialMute;
  const create = new Function(
    'useCallback', 'muted', 'isGameMuted', 'getGameVolume',
    'lastDiceRollSfxAtRef', 'lastDiceRollSfxKeyRef', 'DICE_SFX_MIN_INTERVAL_MS', 'playLudoDiceRollSfx',
    callback + '\nreturn playDiceRollSound;'
  );
  return {
    fire: create((fn) => fn, initialMute, () => mutedNow, () => 0.35,
      { current: 0 }, { current: '' }, 850, play),
    setMuted: (value) => { mutedNow = value; }
  };
};

test('a pending Snake roll stays silent if the player mutes after scheduling it', () => {
  const heard = [];
  const qa = setup({ initialMute: false, play: (event) => heard.push(event) });
  qa.setMuted(true);
  qa.fire('local:7');
  assert.deepEqual(heard, []);
});

test('the posted roll honors unmute at release and still prevents a duplicate', () => {
  const heard = [];
  const qa = setup({ initialMute: true, play: (event) => heard.push(event) });
  qa.setMuted(false);
  qa.fire('online:7');
  qa.fire('online:7');
  assert.deepEqual(heard, [{ volume: 0.35, muted: false }]);
});

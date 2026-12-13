import test from 'node:test';
import assert from 'node:assert/strict';
import { finishTexasControlTap, movedOffTexasControl } from '../webapp/src/pages/Games/texasControlTap.mjs';

test('Texas rail confirms the same control on release and ignores interrupted touches', () => {
  const calls = [];
  const actions = { onChip: value => calls.push(value), onUndo: () => calls.push('undo') };
  const target = { userData: { type: 'chip-button', value: 25 } };
  const press = { active: true, pointerId: 7, target, startX: 10, startY: 20 };
  const release = { type: 'pointerup', pointerId: 7, clientX: 13, clientY: 22 };
  const finish = (event, state = press, hit = target) =>
    finishTexasControlTap(state, event, () => ({ target: hit }), actions);

  for (const type of ['pointerdown', 'pointercancel', 'pointerleave', 'lostpointercapture']) {
    finish({ ...release, type });
  }
  finish({ ...release, pointerId: 8 });
  finish(release, { ...press, active: false });
  finish(release, press, { ...target });
  finish(release, press, null);
  const far = { ...release, clientX: 32 };
  finish(far);
  const dragged = movedOffTexasControl(press, far);
  finish(release, { ...press, dragged: movedOffTexasControl({ ...press, dragged }, release) });
  target.userData.enabled = false;
  finish(release);
  assert.deepEqual(calls, []);

  target.userData.enabled = true;
  finish(release);
  const undo = { userData: { type: 'button', action: 'undo' } };
  finish(release, { ...press, target: undo }, undo);
  assert.deepEqual(calls, [25, 'undo']);
});

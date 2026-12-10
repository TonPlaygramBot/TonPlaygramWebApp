import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = await readFile(process.env.SNOOKER_GRAPHICS_SOURCE ??
  new URL('../webapp/src/pages/Games/SnookerRoyal.jsx', import.meta.url), 'utf8');
const start = source.indexOf('    const triggerRendererReset = ');
const end = source.indexOf('\n    try {',start);
assert.ok(start > 0 && end > start);
const exactCallback = source.slice(start,end);

function mount({solo, previous}) {
  const observation = { resets: 0, cancellations: 0, canShoot: true, blocked: false };
  const globals = {
    isNoStakeSolo:solo, soloGraphicsRecoveryRef:previous, rafRef:{current:23},
    pendingShotPowerRef:{current:0.4}, setShotReady(v){observation.canShoot=v;},
    cancelAnimationFrame(id){ assert.equal(id,23); observation.cancellations++; },
    setErr(v){observation.error=v;}, setSoloGraphicsBlocked(v){observation.blocked=v;},
    setRenderResetKey(next){observation.resets=next(observation.resets);}
  };
  const trigger=runInNewContext(`let disposed=false,contextLost=false; ${exactCallback}\ntriggerRendererReset;`, globals);
  return { observation, trigger, pending:globals.pendingShotPowerRef };
}

test('no-stake solo context loss consumes one retry and stops a second failed canvas', () => {
  const previous={current:false};
  const first=mount({solo:true,previous});
  first.trigger(); first.trigger();
  assert.equal(first.observation.resets,1);
  assert.equal(first.observation.cancellations,1);
  assert.equal(first.observation.canShoot,false);
  assert.equal(first.pending.current,null);
  assert.equal(previous.current,true);
  const second=mount({solo:true,previous});
  second.trigger(); second.trigger();
  assert.equal(second.observation.resets,0);
  assert.equal(second.observation.cancellations,1);
  assert.equal(second.observation.canShoot,false);
  assert.equal(second.observation.blocked,true);
  assert.match(second.observation.error,/retry/i);
});

test('non-solo loss retains prior deduplicated reset path', () => {
  const previous={current:false};
  const other=mount({solo:false,previous});
  other.trigger(); other.trigger();
  assert.equal(other.observation.resets,1);
  assert.equal(other.observation.cancellations,0);
  assert.equal(other.observation.blocked,false);
  assert.equal(previous.current,false);
});

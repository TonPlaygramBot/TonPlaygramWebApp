import test from 'node:test';
import assert from 'node:assert/strict';
import {streetIndex} from '../scripts/tirana-street-index.mjs';

test('the review map preserves unnamed links and escapes supplied map labels',()=>{
  const name="Kryqëzimi </script> $&";
  const a=[-0.127,11.35],b=[42,17.88];
  const html=streetIndex({origin:[41,19],roads:[{a,b,name},{a:b,b:a,name},{a:b,b:[41,33]}]});
  assert.ok(!html.includes(name));
  const data=JSON.parse(html.match(/<script id="data" type="application\/json">(.+?)<\/script>/)[1]);
  assert.equal(data.totals.uniqueSegments,2);
  assert.equal(data.totals.namedSegments,1);
  assert.deepEqual(data.origin,[41,19]);
  const [[label,ids]]=data.list;
  assert.equal(label,name);
  assert.equal(ids.length,1);
  const coords=Buffer.from(data.coords,'base64');
  assert.equal(coords.length,32);
  const p=Array.from({length:4},(_,i)=>coords.readInt32LE(ids[0]*16+4*i));
  assert.deepEqual(p,[-127,11350,42000,17880]);
});

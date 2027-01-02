import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {packRecords} from '../webapp/scripts/tirana/compactSource.mjs';
import {unpackRecords, unpackSegments} from '../webapp/src/games/tirana-neighbourhood/unpackSource.mjs';
import {decodeSource} from '../webapp/src/games/tirana-neighbourhood/decodeSource.mjs';

test('packed Tirana layers decode identically on modern and older WebViews', t=>{
 const layer={name:'Sheshi Skënderbej',roads:[[-129,4.2],[90,-68]],keys:['ç','ë','🚦']};
 const data=gzipSync(JSON.stringify(layer)).toString('base64');
 // Source chunks need not align with Base64 quartets.
 const parts=Object.freeze([data.slice(0,7),data.slice(7,17),data.slice(17)]);
 const previous=Object.getOwnPropertyDescriptor(Uint8Array,'fromBase64');
 t.after(()=>{
  if(previous)Object.defineProperty(Uint8Array,'fromBase64',previous);
  else delete Uint8Array.fromBase64;
 });
 let calls=0;
 Object.defineProperty(Uint8Array,'fromBase64',{configurable:true,value(encoded){
  calls++;
  assert.equal(encoded,data);
  return previous ? previous.value.call(Uint8Array,encoded) : new Uint8Array(Buffer.from(encoded,'base64'));
 }});
 assert.deepEqual(decodeSource(parts),layer);
 assert.equal(calls,1);
 delete Uint8Array.fromBase64;
 assert.deepEqual(decodeSource(parts),layer);
 assert.throws(()=>decodeSource(['bm90IGd6aXA=']));
});

test('archive rows restore all 30 columns in schema order, including sparse and all-default records', () => {
  const keys = Array.from({length: 30}, (_, i) => 'field' + i);
  const base = Object.fromEntries(keys.map((key, i) => [key, i]));
  const sparse = {...base, field0: 'Tiranë', field14: false, field19: null, field29: [2.6, -19.5]};
  const dense = Object.fromEntries(keys.map(key => [key, key]));
  const records = [base, {...base}, sparse, dense];
  const packed = packRecords(records);
  assert.deepEqual(packed.rows.map(row => row[0]), [0, 0, 1 | 1 << 14 | 1 << 19 | 1 << 29, (1 << 30) - 1]);
  const unpacked = unpackRecords(packed);
  assert.deepEqual(unpacked, records);
  assert.deepEqual(Object.keys(unpacked[2]), keys);
  unpacked[0].field0 = 'changed';
  assert.equal(unpacked[1].field0, 0);
  assert.equal(packed.defaults[0], 0);
  assert.deepEqual(unpackRecords(packRecords([])), []);
});

test('road expansion preserves way lookup, segment order and independent endpoint coordinates', () => {
  const points = [['p', 1, 2], ['q', 3, 4], ['r', 5, 6]];
  const ways = packRecords([
    {way: 'a', name: 'older'},
    {way: 'a', name: 'Dëshmorët'},
    {way: 'b', name: 'Kavajës'}
  ]);
  const segments = [['a', 1, 0, 1], ['a', 2, 1, 2], ['b', 3, 2, 1], ['a', 4, 1, 0]];
  const roads = unpackSegments({ways, points, segments}, (road, id, a, b) =>
    ({id, name: road.name, a: [a[1], a[2]], b: [b[1], b[2]]}));
  assert.deepEqual(roads.map(r => [r.id, r.name]), [
    [1, 'Dëshmorët'], [2, 'Dëshmorët'], [3, 'Kavajës'], [4, 'Dëshmorët']
  ]);
  roads[0].b[0] = 77;
  assert.deepEqual(roads[1].a, [3, 4]);
  assert.deepEqual(points[1], ['q', 3, 4]);
});

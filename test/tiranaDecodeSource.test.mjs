import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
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

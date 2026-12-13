import {test} from 'node:test';
import assert from 'node:assert/strict';
import {priorityMarks} from '../webapp/src/games/tirana-street-detail/priorityMarks.mjs';
import {PRIORITY_APPROACHES} from '../webapp/src/games/tirana-street-detail/priorityData.mjs';
import {footprint} from '../webapp/src/games/tirana-street-detail/nodeZebras.mjs';

const plate={id:'node/1',yaw:0,point:[0,0],kind:'stop',x:3.8,z:0};
const approach={a:[0,10],b:[0,0],nodeA:'2',nodeB:'1',w:6.2,way:'9',tags:{surface:'asphalt'}};
const exit={...approach,a:[0,0],b:[0,-10],nodeA:'1',nodeB:'3'};
const row=['1','9','2','stop'];
function render({incoming=approach,extra=[],areas=[],exclude=()=>false,...options}={}){
 return priorityMarks({rows:[row],fixtures:[plate],...options},()=>[incoming,exit,...extra],areas,exclude);
}
test('archived priority controls have a unique approach and a distinct incoming node',()=>{
 assert.equal(new Set(PRIORITY_APPROACHES.map(a=>a[0])).size,342);
 assert.equal(PRIORITY_APPROACHES.length,342);
 for(const [id,way,before,kind] of PRIORITY_APPROACHES){
  assert.match(way,/^\d+$/);assert.notEqual(id,before);
  assert.ok(kind==='stop'||kind==='give_way');
 }
});
test('limit line and stencil face traffic on the incoming half only, or centre on a single lane',()=>{
 const [mark]=render();
 assert.equal(mark.kind,'stop-stencil');
 assert.equal(mark.x,1.55);
 assert.equal(mark.yaw,0);
 assert.ok(mark.z-mark.d/2>0&&mark.x+mark.w/2<3.1&&mark.x-mark.w/2>0);
 assert.equal(render({incoming:{...approach,oneway:true}})[0].x,0);
 const reversed={...approach,a:approach.b,b:approach.a,nodeA:'1',nodeB:'2'};
 assert.deepEqual(render({incoming:reversed}),[mark]);
 assert.deepEqual(render({incoming:{...reversed,oneway:true}}),[]);
 const giveWay={...plate,kind:'give_way'};
 assert.equal(render({fixtures:[giveWay],rows:[['1','9','2','give_way']]})[0].kind,'yield-stencil');
 assert.deepEqual(render({rows:[row,row]}),[mark]);
});
test('ambiguous arm, wrong plate, obstructions, existing paint and unsupported roads leave bare asphalt',()=>{
 const [mark]=render();
 const transverse={a:[-4,2],b:[4,2],w:2};
 for(const candidate of [
   {layer:1},{bridge:true},{access:'no'},{walk:true},{w:4.8},{way:'x'},{a:[0,4]},
   {tags:{surface:'cobblestone'}},{tags:{surface:'asphalt',lanes:'3'}}
 ])assert.deepEqual(render({incoming:{...approach,...candidate}}),[]);
 for(const candidate of [
   {x:-3.8},{yaw:Math.PI},{id:'node/other'},{point:[0,.01]},{kind:'give_way'}
 ])assert.deepEqual(render({fixtures:[{...plate,...candidate}]}),[]);
 for(const options of [
   {extra:[transverse]},{extra:[{...transverse,walk:true,tags:{footway:'crossing'}}]},
   {arrows:[mark]},{cycles:[{...transverse,width:2}]},{areas:[footprint(mark)]},
   {exclude:()=>true},{fixtures:[]},{rows:[['1','9','3','stop']]}
 ])assert.deepEqual(render(options),[]);
 assert.deepEqual(render({extra:[{...transverse,bridge:true}]}),[mark]);
});

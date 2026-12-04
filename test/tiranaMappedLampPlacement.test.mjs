import test from 'node:test';
import assert from 'node:assert/strict';
import source from '../webapp/src/games/tirana-environment/mappedStreetLampInputs.mjs';
import {withMappedLamps} from '../webapp/src/games/tirana-environment/mappedLampPlacementCore.mjs';
const road={a:[0,0],b:[45,0],w:8,name:'Fixture'};
test('mapped row has precedence without moving exact point or shadowing a distant estimate',()=>{
 const estimated=[{x:14,z:7},{x:41,z:6}];
 const out=withMappedLamps(estimated,[[7,12.35,7.21,5,'led','pole']],{bounds:[0,-40,80,40]},()=>[road],()=>false);
 assert.deepEqual(out,[{x:12.35,z:7.21,height:5,yaw:Math.PI/2,road:'Fixture',style:'street-arm',sourceNodeId:7},estimated[1]]);
});
test('masked, private, non-pole and unconnected points never get filled in or shifted',()=>{
 const rows=[[1,10,7,0,null,'wall'],[2,20,7,null,null,null],[3,25,5,null,null,null],[4,40,7,null,null,null],[5,55,20,null,null,null],[6,90,10,null,null,null]];
 const building={p:[[18,6],[24,6],[24,9],[18,9]]};
 const out=withMappedLamps([],rows,{bounds:[0,-10,60,40],buildings:[building]},(x)=>x===40?[{...road,access:'private'}]:[road],x=>x===25);
 assert.deepEqual(out,[]);
});
test('source features retain all mapped node ids and checked projection metadata',()=>{
 assert.equal(source.source.archiveSha256,'dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602');
 assert.deepEqual(source.source.origin,[41.3275,19.8188]);assert.equal(source.features.length,1363);
 assert.equal(new Set(source.features.map(p=>p[0])).size,1363);
});

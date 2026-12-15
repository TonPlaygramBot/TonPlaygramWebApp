import test from 'node:test';
import assert from 'node:assert/strict';
import {roadSurfaceMasks,roadRing,subtractConvex} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

const box=(x,z,X,Z)=>[[[x,z],[X,z],[X,Z],[x,Z]]];

test('only nearby shapes are built, once across cells and asphalt consumers',()=>{
  // Count roadRing's endpoint reads separately from numeric indexing in
  // the cheap spatial and bend passes.
  let shapes=0;
  const roads=Array.from({length:500},(_,i)=>{
    const a=[-50,30*i];
    a[Symbol.iterator]=function*(){shapes++;yield this[0];yield this[1];};
    return {a,b:[50,30*i],w:4,way:String(i+1)};
  });
  const masks=roadSurfaceMasks(roads);
  assert.equal(shapes,0);
  const local=box(-5,-5,5,5);
  const first=masks.carriageway(local);
  assert.equal(shapes,1);
  assert.deepEqual(masks.plaza(local),first);
  assert.deepEqual(masks.carriageway(local),first);
  assert.equal(shapes,1);
  const grass=masks.grass(local);
  assert.notDeepEqual(grass,first);
  assert.deepEqual(masks.grass(local),grass);
  assert.equal(shapes,2);
  masks.plaza(box(1,2997,7,3003));
  assert.equal(shapes,3);
});

test('padded cells retain the exact crossing subtraction order across grid lines',()=>{
  // The vertical mask starts at x=16.98 in cell 1. Its padded box reaches
  // cell 0, where the horizontal mask must still be subtracted first.
  const vertical={a:[19,-30],b:[19,50],w:4},horizontal={a:[-30,10],b:[70,10],w:4};
  const masks=roadSurfaceMasks([vertical,horizontal],16);
  const outline=box(6,0,33,23);
  const clip=roads=>roads.reduce((parts,r)=>parts.flatMap(p=>
    subtractConvex(p,roadRing(r,r.w+.04,.1))),outline).map(ring=>[ring]);
  const expected=clip([horizontal,vertical]);
  assert.notDeepEqual(expected,clip([vertical,horizontal]));
  assert.deepEqual(masks.carriageway(outline),expected);
  assert.deepEqual(masks.plaza(outline),expected);
});

test('cached carriageways leave bridges, tunnels and paths distinct for ground cover',()=>{
  const roads=[{}, {bridge:true}, {tunnel:true}, {walk:true}].map((tags,i)=>
    ({...tags,a:[-50,i*12],b:[20,i*12],w:4}));
  const {carriageway,grass,plaza}=roadSurfaceMasks(roads,8);
  for(const [z,visible] of [[0,[false,false,false]],[3,[true,false,true]],
      [12,[false,true,true]],[24,[true,true,true]],[36,[true,false,true]]]){
    const probe=box(-17,z-.1,-15,z+.1);
    assert.deepEqual([carriageway,grass,plaza].map(cut=>cut(probe).length>0),visible);
  }
});

test('a neighbouring cell keeps the full one-sided Shallvaret pavement',()=>{
  const road={a:[-130,240],b:[-130,330],w:8,name:'Rruga Ibrahim Rugova'};
  const {grass,plaza}=roadSurfaceMasks([road],4);
  const west=box(-136.45,300,-136.4,301),east=box(-124,300,-123.95,301);
  // The 2.5 m west apron reaches farther than the ordinary 1.9 m east one.
  assert.deepEqual(grass(west),[]);
  assert.deepEqual(grass(east),[east]);
  assert.deepEqual(plaza(west),[west]);
});

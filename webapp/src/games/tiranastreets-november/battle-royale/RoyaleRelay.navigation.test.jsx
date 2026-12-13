import {describe,expect,it,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {Scene,PerspectiveCamera} from 'three';
import {RoyaleRelayMarker} from './RoyaleRelayMarker';
import {RelayReadout} from './RelayReadout';
import {RoyaleMiniMap} from './RoyaleMiniMap';

const player={x:0,z:0,heading:0};
const relay={x:10,y:1,z:0,stage:1,seconds:12,meters:10,progress:0,claimed:false,near:false,health:0,armor:0,ally:0};
describe('Battle Royale recovery relay',()=>{
 it('uses one reusable three-mesh marker, respects replay and disposes every resource',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera();
  const marker=new RoyaleRelayMarker();
  scene.add(marker.group);
  marker.set(relay);
  marker.update(camera,false);
  expect(marker.group.visible).toBe(false);
  marker.update(camera,true);
  expect(marker.group.visible).toBe(true);
  expect(marker.group.position.toArray()).toEqual([10,1,0]);
  expect(marker.group.children).toHaveLength(3);
  const [,progress,beacon]=marker.group.children;
  expect(progress.visible).toBe(false);
  const disposals=marker.group.children.flatMap(part=>[vi.spyOn(part.geometry,'dispose'),vi.spyOn(part.material,'dispose')]);
  marker.set({...relay,near:true,progress:.5});
  expect(beacon.visible).toBe(false);
  expect(progress.geometry.drawRange.count).toBe(progress.geometry.index.count/2);
  marker.set({...relay,claimed:true});
  marker.update(camera,true);
  expect(marker.group.visible).toBe(false);
  marker.set({...relay,stage:2,x:20});
  marker.update(camera,true);
  expect(marker.group.children[2]).toBe(beacon);
  expect(marker.group.position.x).toBe(20);
  marker.set(null);
  marker.update(camera,true);
  expect(marker.group.visible).toBe(false);
  marker.dispose();
  expect(scene.children).toHaveLength(0);
  for(const dispose of disposals)expect(dispose).toHaveBeenCalledTimes(1);
 });
 it('reports distance and heading, charging progress, capped rewards and driving restrictions',()=>{
  const read=(overrides,driving=false)=>renderToStaticMarkup(<RelayReadout relay={{...relay,...overrides}} player={player} driving={driving}/>);
  expect(read({})).toContain('E · 10 m');
  expect(read({meters:1},true)).toContain('EXIT VEHICLE');
  expect(read({near:true,progress:.6})).toContain('value="0.6"');
  expect(read({claimed:true,health:9,armor:6,ally:15})).toContain('+9 HP · +6 ARMOR · ALLY +15');
 });
 it('prioritizes outside warnings, exposes a personal edge countdown and hides the link on completion',()=>{
  const map=(x,claimed)=>renderToStaticMarkup(<RoyaleMiniMap zone={{x:0,z:0,radius:19}} player={{...player,x}}
    brief={{phase:'closing',seconds:15,cutoff:4,final:{x:0,z:0,radius:12}}} relay={{...relay,claimed}} roads={[]}/>);
  expect(map(15,false)).toContain('EDGE IN 4s');
  expect(map(15,false)).toContain('<line');
  expect(map(21,true)).toContain('OUTSIDE ZONE');
  expect(map(21,true)).not.toContain('<line');
 });
});

describe('Battle Royale safe return',()=>{
 const render=(x,walk,roundSeconds=11)=>renderToStaticMarkup(
  <RoyaleMiniMap roads={[]} player={{x,z:0,heading:0}} zone={{x:0,z:0,radius:5}}
    brief={{phase:'showdown',seconds:0,roundSeconds,final:{x:0,z:0,radius:5},walk}}/>);
 it('keeps distance, remaining time and a local turn readable during final closure',()=>{
  const html=render(26.1,{degrees:-45,detour:true});
  expect(html).toContain('OUTSIDE ZONE');
  expect(html).toContain('TURN NW');
  expect(html).toContain('rotate(-45)');
  expect(html).toContain('22 m to edge');
  expect(html).toContain('0:11');
  expect(html).toContain('Round ends in 11 seconds');
 });
 it('shows only the distance when no walk is clear and clears instructions when safe',()=>{
  expect(render(14,null)).toContain('9 m to edge');
  expect(render(14,null)).not.toContain('TURN');
  const html=render(0,{degrees:90,detour:false},28);
  expect(html).not.toContain('tsc-royale-return');
  expect(html).not.toContain('0:28');
  expect(html).toContain('FINAL ZONE');
 });
});

describe('Checked route in the Battle Royale compass',()=>{
 const points=[{x:-4,z:3},{x:-2,z:3},{x:0,z:2}];
 const brief={phase:'showdown',seconds:0,final:{x:0,z:0,radius:5},outside:true};
 const read=trail=>renderToStaticMarkup(<RoyaleMiniMap roads={[]} zone={brief.final}
   player={{...player,x:-7}} brief={{...brief,walk:{degrees:135,detour:true,trail}}}/>);
 it('separates distance to the ring from the next turn along a checked detour',()=>{
  const html=read({points,meters:9,next:{degrees:90,meters:4}});
  expect(html).toContain('TURN SE');
  expect(html).toContain('Next E in 4 m');
  expect(html).toContain('2 m to edge');
  expect(html).toContain('stroke-width="2.6"');
 });
 it('shows the length of a straight path and falls back to only the heading while searching',()=>{
  expect(read({points,meters:9,next:null})).toContain('Path · 9 m');
  const fallback=read(undefined);
  expect(fallback).toContain('TURN SE');
  expect(fallback).not.toContain('tsc-royale-leg');
  expect(fallback).not.toContain('stroke-width="2.6"');
 });
});

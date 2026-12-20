// @vitest-environment node
import * as T from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { begin } from './campaign.mjs';
import { preset } from './session.mjs';
import { createHazardView, createRallyRings } from './groundMarkers';
import { createCityMarkers } from './cityMarkers';
import { createGearDisplays } from './gearDisplays';
import { gear, type GearId } from './gear.mjs';
import { createInteractionProps } from './interactionProps';
import { createStarMist } from './starMistView';

afterEach(()=>{ vi.unstubAllGlobals(); });

it('hides the rally disc in Free Protest and still draws the current call progress',()=>{
  const destination=new T.Group();
  const draw=createRallyRings(destination,0x51f3c6);
  const [ring,zone,progress]=destination.children as T.Mesh[];
  const session=begin(0,false,preset('free')).session!;
  draw(session,0xffd351,3);
  expect(ring.visible || zone.visible || progress.visible).toBe(false);
  session.progress=.5;
  draw(session,0x51f3c6,3);
  expect(ring.visible || zone.visible).toBe(false);
  expect(progress.visible).toBe(true);
  expect(progress.geometry.drawRange.count).toBe(6*28);
  draw(null,0xffd351,4);
  expect(ring.visible && zone.visible).toBe(true);
  expect(progress.visible).toBe(false);
  expect(zone.scale.x).toBe(4);
});

it('omits the warning ellipse in Free Protest, then renders the actual water and haze',()=>{
  const scene=new T.Group(), view=createHazardView(scene);
  const [weather,...discs]=scene.children[0].children;
  const water={type:'water' as const,x:3,z:2,age:-.3,hit:false};
  view.update(water,1,false,true);
  expect(discs.some(d=>d.visible)).toBe(false);
  expect(weather.visible).toBe(false);
  view.update({...water,age:.5},1,true,true);
  expect(weather.visible).toBe(true);
  expect(discs[0].visible).toBe(true);
  view.update({...water,type:'haze',age:.5},2,false,true);
  expect(weather.visible).toBe(true);
  expect(discs.some(d=>d.visible)).toBe(false);
  view.update(water,3,false,false);
  expect(discs.every(d=>d.visible)).toBe(true);
  expect(weather.visible).toBe(false);
  view.dispose();
});

it('keeps the loose ball, shadows and wearable models while suppressing warm pickup pads',()=>{
  const ctx=new Proxy({}, {get:()=>()=>({addColorStop(){},width:80})});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  const scene=new T.Group(), camera=new T.PerspectiveCamera();
  const models=Object.fromEntries(gear.map(item=>[item.id,new T.Group().add(new T.Mesh(new T.BoxGeometry()))])) as Record<GearId,T.Group>;
  const display=createGearDisplays(scene,models);
  const free=begin(0,false,preset('free'));
  display(free,0,false,false,false,false,camera);
  for (const [i,root] of scene.children.entries()) {
    expect(root.visible && root.children[1].visible).toBe(true);
    expect(root.children[0].visible).toBe(['mask','goggles','vest'].includes(gear[i]?.id));
  }
  display(begin(0,false,preset('sandbox')),1,true,false,false,false,camera);
  expect(scene.children.every(root=>root.children[0].visible)).toBe(true);
  const props=createInteractionProps();
  const [,shadow,ring,ball]=props.group.children;
  const item=free.session!.item;
  props.update(item,{player:free.player,yaw:0},false,undefined,false);
  expect(ball.visible && shadow.visible).toBe(true);
  expect(ring.visible).toBe(false);
  props.update(item,{player:free.player,yaw:0},false);
  expect(ring.visible).toBe(true);
  props.dispose();
});

it('retains the mist timer and the district gem without yellow ground circles',()=>{
  const scene=new T.Group(),draw=createStarMist(scene);
  const free=begin(0,false,preset('free'));
  draw(free,false,false);
  function yellowCount(root:T.Group) {
    let count=0;
    root.traverseVisible(child=>{
      if(child instanceof T.Mesh && child.geometry instanceof T.RingGeometry &&
         child.material.color.r>.95 && child.material.color.b<.3) count++;
    });
    return count;
  }
  expect(yellowCount(scene)).toBe(0);
  free.starMist!.glove.taken=true;
  Object.assign(free.duel.light,{phase:'cloud',age:1});
  draw(free,true,false);
  expect(yellowCount(scene)).toBe(0);
  expect(scene.getObjectByName('Mist capsule · time')?.visible).toBe(true);
  const markers=createCityMarkers();
  for (const march of [begin(0,false,preset('sandbox')),free]) {
    const t=march.tour!;
    t.destination=t.district;
    markers.update(t,{x:8,z:1},0,true);
    expect(yellowCount(markers.group)).toBe(march===free ? 0 : 1);
    expect(markers.group.children[t.district*2+1].visible).toBe(true);
  }
});

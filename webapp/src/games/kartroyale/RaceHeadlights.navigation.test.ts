import {expect,it} from 'vitest';
import * as T from 'three';
import {RaceHeadlights} from './RaceHeadlights';
import {applyRaceAsphalt} from './RaceSurface';
import {attachRaceRainRoad} from './RaceRainRoad';
import {RaceEffects} from './raceEffects';
import {KartGround,fittedAxles} from './KartGround';
import type {KartMotion} from './KartMotion';
import type {Racer,Track} from './simulation.mjs';

const kart = { id:'me',x:2,z:10,yaw:0,groundY:2,bodyLength:2,bodyWidth:1.48,speed:12 } as Racer;

it('stops projected light at buildings, road edges and nearer rivals, dropping out when airborne',()=>{
  const lamps=new RaceHeadlights(true,x=>x>7?1:0,(_,z)=>z>19?0:10);
  lamps.update(kart,[kart],0,true);
  expect(lamps.range.value.x).toBe(10.5);
  lamps.update(kart,[kart,{...kart,id:'other',z:15}],.04,true);
  expect(lamps.range.value.x).toBeCloseTo(4.2);
  lamps.update({...kart,yaw:Math.PI/2},[kart],.08,true);
  expect(lamps.range.value.x).toBe(6);
  lamps.update({...kart,airborne:true},[],.1,true);
  expect(lamps.range.value.x).toBe(0);
  lamps.update(kart,[],.2,false);
  expect(lamps.range.value.x).toBe(0);
});
it('shares the projection between the existing road and drops with no additional material pass',()=>{
  const lamps=new RaceHeadlights(false,()=>0,()=>20);
  const fx=new RaceEffects(new T.PerspectiveCamera(),false,lamps);
  const road=new T.MeshStandardMaterial();
  try {
    attachRaceRainRoad(road);
    applyRaceAsphalt({surface:'asphalt'} as Track,road,undefined,lamps);
    const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    road.onBeforeCompile(shader,{} as T.WebGLRenderer);
    const drops=(fx.group.children[0] as T.Points).material as T.ShaderMaterial;
    expect(shader.uniforms.rrLamp).toBe(drops.uniforms.rrLamp);
    expect(shader.fragmentShader.indexOf('float frontLight')).toBeGreaterThan(shader.fragmentShader.indexOf('vec3 outgoingLight'));
    expect(drops.vertexShader).toContain('rrLampWeight(position.xz)');
    expect(drops.fragmentShader).toContain('.55*rrLit');
  } finally {fx.dispose();road.dispose();}
});
it('widens and fades the grounded shadow on a jump and recovers all contacts on landing',()=>{
  const ground=new KartGround(), visual=new T.Group(), axles=fittedAxles([]);
  const motion={lift:0,tumble:0,wheelTravel:[0,0,0,0],deckPitch:0,leftSteer:0,rightSteer:0} as KartMotion;
  const frame=(jumpHeight:number)=>{
    visual.position.set(2,2.13+jumpHeight,10);
    ground.begin();
    ground.add({...kart,jumpHeight,airborne:jumpHeight>0},visual,axles,motion,true,false);
    ground.end();
    const m=new T.Matrix4();
    ground.shade.getMatrixAt(0,m);
    return [m.elements[13],m.elements[0],ground.shade.geometry.getAttribute('color').getW(0)];
  };
  try {
    const a=frame(0),b=frame(2);
    expect(ground.shade.count).toBe(1);
    expect(b[0]).toBeCloseTo(a[0]);
    expect(b[1]).toBeGreaterThan(a[1]);
    expect(b[2]).toBeLessThan(a[2]);
    expect(frame(0)).toEqual(a);
    expect(ground.shade.count).toBe(5);
  } finally {
    for(const m of [ground.shade,ground.rubber]){
      m.geometry.dispose();(m.material as T.MeshBasicMaterial).map?.dispose();
      (m.material as T.Material).dispose();m.dispose();
    }
  }
});

import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { RaceEffects } from './raceEffects';
import { KartGround, fittedAxles } from './KartGround';
import { attachRaceRainRoad } from './RaceRainRoad';
import type { Racer, Track } from './simulation.mjs';
import { wetTyreMix } from './kartDriveAudio';
import { KartMotion } from './KartMotion';

const state = (extra:Partial<Racer> = {}) => ({
  id:'local',kartId:'starter',x:0,z:0,yaw:0,velocityYaw:0,speed:17,
  bodyWidth:1.48,bodyLength:2,groundY:2,jumpHeight:0,acceleration:0,
  drifting:false,driftCharge:0,boosting:false,turbo:0,throttle:1,health:100,
  ...extra
} as Racer);
const visuals=new Map<string,T.Group>();

describe('Racing rear-wheel contact presentation',()=>{
  it('keeps normal rolling, all drift tiers and boost free from floating wheel beads',()=>{
    const fx=new RaceEffects(new T.PerspectiveCamera());
    try {
      const debris=fx.group.children.find(o=>o instanceof T.InstancedMesh) as T.InstancedMesh;
      const haze=fx.group.children.find(o=>o instanceof T.Points) as T.Points;
      const opacity=haze.geometry.getAttribute('opacity');
      for(const r of [
        state(),state({drifting:true}),state({drifting:true,velocityYaw:.5}),state({drifting:true,velocityYaw:.55,driftCharge:10}),
        state({boosting:true}),state({kartId:'photon',boosting:true})
      ]){
        fx.clear();
        for(let tick=0;tick<10;tick++)fx.update(1/60,[r],visuals,r.id,false);
        expect(debris.count).toBe(0);
        const kind=haze.geometry.getAttribute('kind');
        expect(Array.from(opacity.array).some((value,i)=>value>0&&kind.getX(i)===0)).toBe(!!r.velocityYaw);
        expect(Array.from(opacity.array).some((value,i)=>value>0&&kind.getX(i)===1)).toBe(r.boosting&&r.kartId!=='photon');
      }
    } finally {fx.dispose();}
  });

  it('limits the procedural water field to the actual asphalt triangles',()=>{
    const track={width:4,points:[{x:0,z:0},{x:0,z:24},{x:24,z:24},{x:24,z:0}]} as Track;
    const material=new T.MeshStandardMaterial();
    try{
      const {sampleWater}=attachRaceRainRoad(material,track);
      expect(sampleWater(9.86,.9)).toBeGreaterThan(.9);
      expect(sampleWater(-2994.2,-154.1)).toBe(0);
    }finally{material.dispose();}
  });

  it.each([30,60,120])('keeps a one-wheel crossing audible and off the skid strip at %i Hz',hz=>{
    const track={width:4,points:[{x:0,z:0},{x:0,z:24},{x:24,z:24},{x:24,z:0}]} as Track;
    const material=new T.MeshStandardMaterial();
    const {sampleWater}=attachRaceRainRoad(material,track);
    // Right rear travels (9.4,.9) to (10.4,.9) in 1/30 s. At 30 Hz both
    // rendered positions are dry. The puddle lies between them.
    const ground=new KartGround('rain',sampleWater),axles=fittedAxles([]);
    const fx=new RaceEffects(new T.PerspectiveCamera()),visual=new T.Group();
    const motion=new KartMotion();
    const yaw=Math.PI/2;
    const r=Object.freeze(state({yaw,velocityYaw:yaw,speed:30,braking:true,acceleration:-27}));
    visual.rotation.y=yaw;
    try{
      let heard=false;
      for(let tick=0;tick<=hz/30;tick++){
        visual.position.set(10+tick*30/hz,.13,.27);
        ground.begin();ground.add(r,visual,axles,motion,true,false);ground.end();
        fx.update(1/hz,[r],visuals,r.id,false,sampleWater,ground.patches);
        const [right,left]=ground.patches.get(r.id)!;
        const audio=wetTyreMix(r,[right.depth,left.depth]);
        expect(left.depth).toBe(0);
        if(audio.splash>0){
          expect(audio.splashPan).toBeGreaterThan(0);
          expect(right.depth).toBe(sampleWater(right.x,right.z));
          expect(right.z).toBeCloseTo(.9);
          heard=true;
        }
      }
      expect(heard).toBe(true);
      const {position,kind,opacity}=(fx.group.children[0] as T.Points).geometry.attributes;
      const drops=Array.from(kind.array).flatMap((type,i)=>type===3&&opacity.getX(i)>0?[position.getZ(i)]:[]);
      expect(drops.length).toBeGreaterThan(0);
      expect(drops.every(z=>z>.89)).toBe(true);
      let dryStrips=0;
      const matrix=new T.Matrix4();
      for(let i=0;i<ground.rubber.count;i++){
        ground.rubber.getMatrixAt(i,matrix);
        if(matrix.elements[14]<0)dryStrips++;
        else expect(Math.abs(matrix.elements[12]-9.9)).toBeGreaterThan(Math.abs(matrix.elements[8])*.5);
      }
      expect(dryStrips).toBe(hz/30);
    }finally{
      fx.dispose();
      material.dispose();
      for(const mesh of [ground.shade,ground.rubber,ground.brakeSpill!]){
        mesh.material.map?.dispose();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
      }
    }
  });

  it('never sweeps through a lift, a break in presentation, a correction or a change of axle',()=>{
    let queries=0,centre=0;
    const water=(x:number,z:number)=>{queries++;return x>0&&Math.abs(z-centre)<.07?1:0;};
    const ground=new KartGround('rain',water),axles=fittedAxles([]);
    const visual=new T.Group(),motion=new KartMotion();
    const draw=(z:number,changes:Partial<Racer>={},enabled=true,y=.13)=>{
      visual.position.set(0,y,z);
      ground.begin();ground.add(state({speed:30,...changes}),visual,axles,motion,false,true,enabled);ground.end();
      return ground.patches.get('local')?.map(p=>p.depth);
    };
    try{
      for(const gap of [
        ()=>draw(.6,{airborne:true}),()=>draw(.6,{jumpHeight:.4}),
        ()=>draw(.6,{},false),()=>draw(.6,{speed:0}),
        ()=>draw(.6,{speed:-10}),()=>ground.begin(),()=>ground.breakWaterHistory()
      ]){
        draw(.1);
        gap();
        expect(draw(1.1)).toEqual([0,0]);
      }
      draw(-2);
      expect(draw(2)).toEqual([0,0]);
      draw(.1);
      expect(draw(1.1,{},true,1)).toEqual([0,0]);
      // Reverse runs the leading pair in model space. The wet mark must
      // not move the next frame's sampling origin back into the puddle.
      draw(-.1,{speed:-15});
      queries=0;
      expect(draw(-1.1,{speed:-15})).toEqual([0,1]);
      expect(queries).toBeLessThanOrEqual(14);
      queries=0;
      expect(draw(-1.3,{speed:-15})).toEqual([0,0]);
      expect(queries).toBe(4);

      // A grazing pass may cover only 14 cm, away from the midpoint.
      centre=.39;
      for(const distance of [.5,1]){
        ground.breakWaterHistory();
        draw(.6);
        queries=0;
        expect(draw(.6+distance)).toEqual([0,1]);
        expect(queries).toBeLessThanOrEqual(14);
      }
    }finally{
      for(const mesh of [ground.shade,ground.rubber,ground.brakeSpill!]){
        mesh.material.map?.dispose();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
      }
    }
  });

  it('samples the four fitted contacts once, spraying and marking only the matching sides',()=>{
    const samples:number[][]=[];
    const water=(x:number,z:number)=>{samples.push([x,z]);return x<4?1:0;};
    const ground=new KartGround('rain',water),axles=fittedAxles([]);
    const fx=new RaceEffects(new T.PerspectiveCamera()),visual=new T.Group();
    const r=state({drifting:true,velocityYaw:.45});
    const motion={lift:0,tumble:0,wheelTravel:[0,0,0,.05],deckPitch:0,leftSteer:0,rightSteer:0} as KartMotion;
    axles[2].x=.72;axles[3].x=-.48;
    try{
      for(let i=0;i<3;i++){
        visual.position.set(4,2.13,8+i*.3);
        ground.begin();ground.add(r,visual,axles,motion,true,false);ground.end();
        fx.update(.05,[r],visuals,r.id,false,water,ground.patches);
      }
      expect(samples).toHaveLength(12);
      expect(samples.slice(0,4)).toEqual(axles.map(a=>[4+a.x,8+a.z]));
      expect(ground.rubber.count).toBe(2);
      const matrix=new T.Matrix4();
      ground.rubber.getMatrixAt(0,matrix);
      expect(matrix.elements[12]).toBeCloseTo(4.72);
      const {position,kind,opacity}=(fx.group.children[0] as T.Points).geometry.attributes;
      const alive=Array.from({length:opacity.count},(_,i)=>i).filter(i=>opacity.getX(i)>0);
      const waterDrops=alive.filter(i=>kind.getX(i)===3),dust=alive.filter(i=>kind.getX(i)===0);
      expect(waterDrops.length).toBeGreaterThan(0);
      expect(dust.length).toBeGreaterThan(0);
      expect(waterDrops.every(i=>position.getX(i)<3.52 && position.getY(i)>2.17)).toBe(true);
      expect(dust.every(i=>position.getX(i)>4.7)).toBe(true);
    }finally{
      fx.dispose();
      for(const mesh of [ground.shade,ground.rubber,ground.brakeSpill!]){
        mesh.material.map?.dispose();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
      }
    }
  });

  it('keeps real bumper impacts as short contact-localized fragments instead of a rolling trail',()=>{
    const fx=new RaceEffects(new T.PerspectiveCamera());
    try {
      const r=state({impact:.7,impactNx:1,impactNz:0,impactMaterial:'concrete'});
      const debris=fx.group.children.find(o=>o instanceof T.InstancedMesh) as T.InstancedMesh;
      fx.crash(r);
      fx.update(.05,[r],visuals,r.id,false);
      expect(debris.count).toBe(8);
      const transform=new T.Matrix4();
      debris.getMatrixAt(0,transform);
      expect(new T.Vector3().setFromMatrixPosition(transform).x).toBeGreaterThan(r.x+.7);
      fx.update(.51,[r],visuals,r.id,false);
      expect(debris.count).toBe(0);
    } finally {fx.dispose();}
  });

  it('draws neutral planted shadows, two dark rear traces on slip, and no rubber on boost alone',()=>{
    const ground=new KartGround(),visual=new T.Group(),axles=fittedAxles([]);
    try {
      for(const mesh of [ground.shade,ground.rubber]){
        const color=(mesh.material as T.MeshBasicMaterial).color;
        expect(color.r).toBe(color.g);
        expect(color.g).toBe(color.b);
      }
      const motion={lift:0,tumble:0,wheelTravel:[0,0,0,0],deckPitch:0,leftSteer:0,rightSteer:0} as KartMotion;
      const frame=(z:number,changes:Partial<Racer>)=>{
        visual.position.set(0,2.13,z);ground.begin();
        ground.add(state(changes),visual,axles,motion,true,false); ground.end();
      };
      frame(0,{boosting:true});frame(1,{boosting:true});
      expect(ground.shade.count).toBe(5);
      expect(ground.rubber.count).toBe(0);
      frame(1,{drifting:true});frame(2,{drifting:true});
      expect(ground.rubber.count).toBe(0);
      frame(2,{drifting:true,velocityYaw:.34});frame(3,{drifting:true,velocityYaw:.34});
      expect(ground.rubber.count).toBe(2);
      frame(4,{drifting:true,velocityYaw:.34,airborne:true});
      expect(ground.rubber.count).toBe(2);
    } finally {
      for(const mesh of [ground.shade,ground.rubber]){
        (mesh.material as T.MeshBasicMaterial).map?.dispose();
        mesh.geometry.dispose();(mesh.material as T.Material).dispose();mesh.dispose();
      }
    }
  });

  it('extends the same two strips to the interpolated tyre contacts between samples',()=>{
    const ground=new KartGround(),visual=new T.Group(),axles=fittedAxles([]);
    const motion={lift:0,tumble:0,wheelTravel:[0,0,0,0],deckPitch:0,leftSteer:0,rightSteer:0} as KartMotion;
    const r=Object.freeze(state({drifting:true,yawRate:1.3,velocityYaw:.48}));
    const frame=(z:number,commit:boolean,enabled=true)=>{
      visual.position.set(0,2.13,z);
      ground.begin();ground.add(r,visual,axles,motion,commit,false,enabled);ground.end();
    };
    const matrix=new T.Matrix4();
    try{
      frame(0,true);
      for(let tick=1;tick<=8;tick++){
        const z=tick*.2;
        frame(z,tick===8);
        expect(ground.rubber.count).toBe(2);
        const widths=[];
        for(let i=0;i<2;i++){
          ground.rubber.getMatrixAt(i,matrix);
          const end=new T.Vector3(0,0,.5).applyMatrix4(matrix);
          expect(Math.abs(end.z-z-axles[i+2].z)).toBeLessThan(.005);
          expect(end.x).toBeCloseTo(axles[i+2].x,5);
          widths.push(new T.Vector3().setFromMatrixScale(matrix).x);
        }
        expect(widths[1]).toBeGreaterThan(widths[0]);
      }
      frame(1.8,false);
      expect(ground.rubber.count).toBe(4);
      frame(25,false);
      expect(ground.rubber.count).toBe(4);
      frame(25.2,false,false);
      frame(25.4,true);
      expect(ground.rubber.count).toBe(4);
      const map=ground.rubber.material.map as T.DataTexture;
      expect(map.userData.ephemeral).toBe(true);
      expect(map.image.data?.[3]).toBe(0);
      expect(map.image.data?.[32*4+3]).toBeGreaterThan(75);
    }finally{
      for(const mesh of [ground.shade,ground.rubber]){
        mesh.material.map?.dispose();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
      }
    }
  });
});

it('keeps hot chips short-lived, distinguishes spray and honours reduced motion',()=>{
  const sample=(impactMaterial:'metal'|'concrete'|'water',calm=false)=>{
    const effects=new RaceEffects(new T.PerspectiveCamera(),calm);
    const r=state({impact:.8,impactNx:1,impactNz:0,impactMaterial});
    try{
      const mesh=effects.group.children.find(o=>o instanceof T.InstancedMesh) as T.InstancedMesh;
      effects.crash(r);
      effects.update(.04,[r],new Map(),r.id,false);
      const first=mesh.count,matrix=new T.Matrix4();
      mesh.getMatrixAt(0,matrix);
      const size=new T.Vector3().setFromMatrixScale(matrix);
      effects.update(.26,[r],new Map(),r.id,false);
      return {first,size,remaining:mesh.count};
    }finally{effects.dispose();}
  };
  const metal=sample('metal'),stone=sample('concrete'),spray=sample('water');
  expect(metal.remaining).toBe(0);
  expect(metal.size.y).toBeGreaterThan(metal.size.x*4);
  expect(spray.size.x).toBeGreaterThan(metal.size.x);
  expect(stone.remaining).toBeGreaterThan(0);
  expect(sample('metal',true).first).toBeLessThan(metal.first);
});

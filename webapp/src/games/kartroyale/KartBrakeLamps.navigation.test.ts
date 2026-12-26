// @vitest-environment node
import * as T from 'three';
import {expect,it} from 'vitest';
import {fitBrakeLamps} from './KartBrakeLamps';
import {KartGround,fittedAxles} from './KartGround';
import {KartMotion} from './KartMotion';
import type {Racer} from './simulation.mjs';
import {KARTS} from './vehicleCatalog.mjs';

const fit={scale:.75,offset:[0,.012,.03]};
it('fits both LED pods in one owned draw per kart, retaining factory brake strips',()=>{
  for(const {id} of KARTS){
    const body=new T.Group();
    const factory=['photon','vortex','aegis'].includes(id);
    const lights=factory?[new T.MeshStandardMaterial({name:'brake_light'})]:[];
    const signal=fitBrakeLamps(body,id,fit,lights);
    expect(lights).toHaveLength(1);
    expect(lights[0].name).toBe('brake_light');
    if(factory){
      expect(body.children).toHaveLength(0);
      expect(signal.halfSpan).toBe(0);
    }else{
      expect(body.children).toHaveLength(1);
      const pair=body.children[0] as T.Mesh;
      expect(pair.geometry.userData.kartOwned).toBe(true);
      expect(lights[0].map?.userData.ephemeral).toBe(true);
      expect(lights[0].emissiveMap).toBe(lights[0].map);
      const bounds=new T.Box3().setFromObject(pair);
      const centre=bounds.getCenter(new T.Vector3());
      expect(centre.z*fit.scale+fit.offset[2]).toBeCloseTo(signal.z,4);
      expect(centre.x).toBeCloseTo(0,4);
      expect(signal.halfSpan).toBeGreaterThan(.15);
      expect(bounds.max.y).toBeLessThan(.45);
      pair.geometry.dispose();
      lights[0].map?.dispose();
    }
    lights[0].dispose();
  }
});

it('keeps spill under the braking bumper, clears immediately and suppresses ungrounded or hidden karts',()=>{
  const r={braking:true,groundY:3,yaw:0,x:10,z:30} as Racer;
  const visual=new T.Group(),motion=new KartMotion(),axles=fittedAxles([]);
  visual.position.set(12,3.13,31);visual.rotation.y=Math.PI/2;
  for(const weather of ['night','rain','dry'] as const){
    const ground=new KartGround(weather);
    const frame=(extra:Partial<Racer>={},halfSpan=.42,low=false)=>{
      ground.begin();
      ground.add({...r,...extra},visual,axles,motion,false,low,true,{halfSpan,z:-1});
      ground.end();
      return ground.brakeSpill?.count;
    };
    const spill=ground.brakeSpill;
    if(weather==='dry')expect(spill).toBeUndefined();
    else{
      expect(frame()).toBe(2);
      const m=new T.Matrix4();
      for(let i=0;i<2;i++){
        spill!.getMatrixAt(i,m);
        const p=new T.Vector3().setFromMatrixPosition(m);
        expect(p.y).toBeCloseTo(3.128,4);
        expect(p.z).toBeCloseTo(31+(i?-.42:.42),4);
        expect(p.x).toBeLessThan(11);
      }
      expect(frame({},0)).toBe(1);
      expect(frame({braking:false})).toBe(0);
      expect(frame({airborne:true})).toBe(0);
      expect(frame({disconnected:true})).toBe(0);
      expect(frame({},.42,true)).toBe(0);
      motion.tumble=1;expect(frame()).toBe(0);motion.tumble=0;
      visual.visible=false;expect(frame()).toBe(0);visual.visible=true;
    }
    for(const mesh of [ground.shade,ground.rubber,spill]){
      if(!mesh)continue;
      mesh.material.map?.dispose();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
    }
  }
});

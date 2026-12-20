// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {RaceStartGate} from './RaceStartGate';
import {makeTrack,TRACKS} from './simulation.mjs';
import {ROAD_SURFACE_Y} from './roadFeel.mjs';
import {trackSurface} from './tyreBarrierCore.mjs';
import {createKerbLayer} from './KerbLayer';
import {raceLampSites} from './raceEdgeFixtures.mjs';
import {buildingClearance,waterClearance} from './raceCourse.mjs';
import {createNightBoulevardLayer} from './NightBoulevardLayer';
import {createRacingRoadside} from './RacingRoadside';

it('reflects the launch clock on both faces and resets without updating buffers every frame',()=>{
  const gate=new RaceStartGate(makeTrack('tirana-prokop-mima'));
  const lamps=gate.group.getObjectByName('Start signals') as T.InstancedMesh;
  const matrix=new T.Matrix4(),color=new T.Color();
  const visible=()=>{
    const colors:number[]=[];
    for(let i=0;i<lamps.count;i++){
      lamps.getMatrixAt(i,matrix);
      const side=i<3?-1:1;
      expect(Math.sign(matrix.elements[14])).toBe(side);
      expect(Math.sign(matrix.elements[10])).toBe(side);
      expect(matrix.elements[12]*side).toBeCloseTo((i%3-1)*.72);
      lamps.getColorAt(i,color);
      colors.push(color.getHex());
    }
    expect(colors.slice(0,3)).toEqual(colors.slice(3));
    return colors.slice(0,3);
  };
  const off=0x384247,red=0xff3024,green=0x44ff8a;
  expect(visible()).toEqual([off,off,off]);
  gate.update('countdown',3,0);
  expect(visible()).toEqual([red,off,off]);
  const version=lamps.instanceColor!.version;
  gate.update('countdown',2.4,0);
  expect(lamps.instanceColor!.version).toBe(version);
  gate.update('countdown',1.9,0);
  expect(visible()).toEqual([red,red,off]);
  gate.update('countdown',.1,0);
  expect(visible()).toEqual([red,red,red]);
  gate.update('racing',0,.1);
  expect(visible()).toEqual([green,green,green]);
  gate.update('racing',0,2);
  expect(visible()).toEqual([off,off,off]);
  gate.update('countdown',3,0);
  expect(visible()).toEqual([red,off,off]);
});

it('keeps both rows of square timing paint inside the kerbs on every circuit',()=>{
  const matrix=new T.Matrix4();
  for(const {id} of TRACKS){
    const track=makeTrack(id),gate=new RaceStartGate(track);
    gate.group.updateMatrixWorld();
    const stripe=gate.group.getObjectByName('Timing stripe') as T.InstancedMesh<T.PlaneGeometry>;
    expect(stripe,id).toBeDefined();
    const {width,height}=stripe.geometry.parameters;
    expect(width).toBe(height);
    expect(width).toBeLessThanOrEqual(.56);
    const limitX=width*stripe.count/4;
    expect(limitX).toBeGreaterThan(1.25);
    for(let i=0;i<stripe.count;i++){
      stripe.getMatrixAt(i,matrix);
      expect(Math.abs(matrix.elements[14])).toBeCloseTo(width/2);
      expect(matrix.elements[13]).toBeCloseTo(ROAD_SURFACE_Y+.002);
      expect(Math.abs(matrix.elements[12])+width/2).toBeLessThanOrEqual(limitX+.0001);
    }
    const inverse=gate.group.matrixWorld.clone().invert();
    const box=new T.Box3(new T.Vector3(-limitX-.38,-1,-width-.38),new T.Vector3(limitX+.38,1,width+.38));
    const point=(p:number[])=>new T.Vector3(p[0],0,p[1]).applyMatrix4(inverse);
    const ray=new T.Ray(),hit=new T.Vector3();
    for(const poly of trackSurface(track).polygons)for(const ring of poly){
      for(let i=1;i<ring.length;i++){
        const a=point(ring[i-1]),b=point(ring[i]);
        ray.set(a,b.clone().sub(a).normalize());
        if(ray.intersectBox(box,hit))expect(hit.distanceTo(a),id).toBeGreaterThan(a.distanceTo(b));
      }
    }
  }
});

it('uses contrasting painted shoulders and one set of active reflectors after dark',()=>{
  const track=makeTrack('tirana-gjollesha-lana');
  const kerbs=createKerbLayer(track),colors=new Set<number>(),color=new T.Color();
  for(const child of kerbs.children){
    const mesh=child as T.InstancedMesh;
    for(let i=0;i<mesh.count;i++){mesh.getColorAt(i,color);colors.add(color.getHex());}
    expect(mesh.geometry.getAttribute('normal').getY(8)).toBeCloseTo(1);
  }
  expect(colors.size).toBe(2);
  expect(colors.has(0xffffff)).toBe(false);
  const sites=raceLampSites(track,buildingClearance,waterClearance);
  const lights=createNightBoulevardLayer(track,sites);
  expect((lights.children[0] as T.InstancedMesh).count).toBe(sites.length);
  expect(lights.children).toHaveLength(1);
  for(const night of [false,true]){
    const edge=createRacingRoadside(track,night);
    for(const m of edge.children){
      const material=(m as T.Mesh<T.BoxGeometry,T.MeshStandardMaterial>).material;
      expect(material.emissiveMap).toBe(night&&m.name==='Road studs'?material.map:null);
    }
  }
});

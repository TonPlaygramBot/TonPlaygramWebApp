import {expect,test} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {segmentDistance} from '../tiranastreets/shared/streetLayout.mjs';
import {LANA_SOLO_WATER_LEVEL} from '../tiranastreets-november/lanaWatercraftLayout.mjs';
import {WATER_PATHS,WATER_LEVEL,BED_LEVEL,bankGeometry,riverStations} from './riverGeometry';
import {flowSurface,createRiverWater,styleRiverLiner} from './RiverSurface';
import {lanaOutfalls} from './lanaOutfalls.mjs';
import {LanaEngineering} from './LanaEngineering';
import {InfrastructureLayer,lanaBridgeSupports} from './InfrastructureLayer';

const lana=WATER_PATHS.filter(p=>p.lana);
const bridges=WORLD.roads.filter(r=>r.bridge&&!r.tunnel);
const outlets=lanaOutfalls(WATER_PATHS,bridges);

test('matched water and liner stations retain both datums, join phase and direction on the 1.1 km reach',()=>{
  const path=lana.find(p=>p.id==='672838260');
  if(!path)throw Error('Expected Brryli reach');
  const stations=riverStations(path,128);
  expect(stations.length).toBeGreaterThan(180);
  expect(stations[0].distance).toBe(128);
  for(const level of [WATER_LEVEL,LANA_SOLO_WATER_LEVEL]){
    const surface=flowSurface(path,level,BED_LEVEL,-1.6,128);
    const liner=bankGeometry(path,4,BED_LEVEL,6.6,-1.6,level,128,true);
    const {position:p,riverAxis:axis,riverFlow:f}=surface.attributes;
    const {position:q,uv,linerWaterLevel}=liner.attributes;
    expect(q.count).toBe(p.count*5);
    let longest=0,drift=0,axisError=0;
    for(let j=0;j<p.count;j+=2){
      if(j)longest=Math.max(longest,f.getY(j)-f.getY(j-2));
      drift=Math.max(drift,Math.abs(f.getY(j)-2.5*uv.getX(j)),Math.abs(p.getY(j)-level),Math.abs(linerWaterLevel.getX(j)-level));
      axisError=Math.max(axisError,Math.abs(Math.hypot(axis.getX(j),axis.getY(j))-1));
    }
    expect(longest).toBeLessThanOrEqual(6.001);
    expect(drift).toBeLessThan(.0002);
    expect(axisError).toBeLessThan(.0001);
    liner.computeBoundingBox();
    expect(liner.boundingBox?.min.y).toBeCloseTo(BED_LEVEL,5);
    expect(liner.boundingBox?.max.y).toBeCloseTo(-1.506,5);
    surface.dispose();liner.dispose();
  }
});

test('outlets stay on the retained shoulder, facing the water and away from bridge decks',()=>{
  expect(outlets.length).toBeGreaterThan(40);
  for(const q of outlets){
    const p=lana.find(p=>p.id===q.way);
    if(!p)throw Error(q.way);
    const a=p.line[q.span],b=p.line[q.span+1];
    const inward=segmentDistance(q.x+Math.sin(q.yaw),q.z+Math.cos(q.yaw),a,b);
    expect(inward).toBeCloseTo(p.width/2+1.6,3);
    expect(bridges.every(r=>segmentDistance(q.x,q.z,r.a,r.b)>=r.w/2+5.5)).toBe(true);
  }
});

test('outlet group animates only at close range, honours battery mode and retires exactly once',()=>{
  const q=outlets.find(p=>p.x>0&&p.x<40);
  if(!q)throw Error('Expected central outfall');
  for(const level of [WATER_LEVEL,LANA_SOLO_WATER_LEVEL]){
    const clock={value:12},layer=new LanaEngineering(WATER_PATHS,bridges,level,clock);
    const [wall,water]=layer.group.children as T.InstancedMesh[];
    layer.update(q,false);
    expect(water.count).toBeGreaterThan(0);
    expect(wall.count).toBeLessThanOrEqual(7);
    water.geometry.computeBoundingBox();
    expect(water.geometry.boundingBox?.min.y).toBeLessThan(level);
    expect(water.geometry.boundingBox?.min.y).toBeGreaterThan(level-.06);
    layer.update(q,true);
    expect(water.visible).toBe(false);
    expect(wall.count).toBeLessThanOrEqual(3);
    layer.update({x:20000,z:20000},false);expect(wall.count).toBe(0);
    let retired=0;wall.geometry.addEventListener('dispose',()=>retired++);
    layer.dispose();layer.dispose();expect(retired).toBe(1);expect(layer.group.children).toHaveLength(0);
  }
});

test('split bridge segments cannot place solid walls through open water',()=>{
  let count=0,supports=0;
  for(const r of bridges){
    const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
    if(!lana.some(p=>p.line.some((v,i)=>i>0&&segmentDistance(x,z,p.line[i-1],v)<p.width/2+8)))continue;
    count++;
    for(const t of lanaBridgeSupports(r)){
      supports++;
      const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],length=Math.hypot(dx,dz);
      for(const side of [-1,0,1]){
        const k=side*(r.w/2+(r.walk?.12:1.25))/length;
        const x=r.a[0]+t*dx+dz*k,z=r.a[1]+t*dz-dx*k;
        expect(lana.every(p=>p.line.every((v,i)=>i===0||segmentDistance(x,z,p.line[i-1],v)>p.width/2+2.6))).toBe(true);
      }
    }
  }
  console.log('Lana engineering',{outlets:outlets.length,bridges:count,supports});
  expect(count).toBeGreaterThan(75);expect(supports).toBeGreaterThan(0);
  expect(supports).toBeLessThan(count*2);
  const layer=new InfrastructureLayer(false);
  layer.update({x:-110,z:450},0,false);
  const detail=layer.group.getObjectByName('Lana · bridge fascia and metalwork') as T.InstancedMesh;
  expect(detail?.count).toBeGreaterThan(0);layer.dispose();
});

test('the same channel clock drives camera-independent ripples and wet concrete on standard materials',()=>{
  const time={value:7},water=createRiverWater(time),liner=new T.MeshStandardMaterial();
  styleRiverLiner(liner);
  const surface={...T.ShaderLib.physical,uniforms:{} as Record<string,T.IUniform>};
  const bank={...T.ShaderLib.standard,uniforms:{}};
  water.onBeforeCompile(surface as Parameters<typeof water.onBeforeCompile>[0],{} as T.WebGLRenderer);
  liner.onBeforeCompile(bank as Parameters<typeof liner.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(surface.uniforms.riverTime).toBe(time);
  expect(surface.fragmentShader).toContain('mat3(viewMatrix)*vec3(slopeWater');
  expect(bank.fragmentShader).toContain('roughnessFactor=mix(roughnessFactor,.47,dampness');
  water.dispose();liner.dispose();
});

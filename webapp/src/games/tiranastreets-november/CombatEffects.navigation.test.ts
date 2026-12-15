import * as T from 'three';
import {afterEach,expect,it,vi} from 'vitest';
import {CombatEffects} from './CombatEffects';
import {CombatTraceMarks} from './CombatTraceMarks';
import type {PavingSource} from '../tirana-neighbourhood/raisedPaving';

const camera=new T.PerspectiveCamera(),ground=()=>0;
const fixtures:CombatEffects[]=[];
function setup(paving?:PavingSource){
  const fx=new CombatEffects(new T.Scene(),paving);
  fixtures.push(fx);
  return {fx,marks:fx['bloodMarks'].mesh,red:fx['pools'][6].mesh,flecks:fx['pools'][3].mesh};
}
afterEach(()=>{
  fixtures.splice(0).forEach(fx=>fx.dispose());
  vi.unstubAllGlobals();
});
function walk(){
  const geometry=new T.BufferGeometry();
  // y=.18+.04*x, above the ordinary .08 street and below the .24 lip.
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,.14,-1,-1,.14,4,4,.34,-1],3));
  geometry.setAttribute('corridorMaterial',new T.Uint8BufferAttribute([32,0,32,0,32,0],2));
  return geometry;
}
const hit=(id=1,floorY=.08)=>({id,kind:'blood',floorY,x:0,y:floorY+.95,z:0,toX:1,toZ:0});
const pose=(mesh:T.InstancedMesh,index=0)=>{
  const matrix=new T.Matrix4();
  mesh.getMatrixAt(index,matrix);
  return matrix;
};
function advance(fx:CombatEffects,ticks:number,hz=60){
  for(let i=0;i<ticks;i++)fx.update(1/hz,camera);
}

it('places a short, tapering trail on actual sloped sidewalk triangles at every frame rate',()=>{
  const geometry=walk(),raisedPavingAt=vi.fn(()=>geometry);
  for(const hz of [30,60,120]){
    const {fx,marks,red}=setup({raisedPavingAt});
    const event=Object.freeze(hit());
    fx.consume([event],ground,false);
    const samples=raisedPavingAt.mock.calls.length;
    fx.consume([hit(Number.NaN),event],ground,false);
    advance(fx,1,hz);
    expect(red.count).toBe(3);
    expect(marks.count).toBe(0);
    advance(fx,hz,hz);
    expect(raisedPavingAt).toHaveBeenCalledTimes(samples);
    expect(red.count).toBe(0);
    expect(marks.count).toBe(3);
    const stamps=[0,1,2].map(i=>pose(marks,i)).sort((a,b)=>a.elements[12]-b.elements[12]);
    let width=1;
    for(const [i,matrix] of stamps.entries()){
      const p=new T.Vector3().setFromMatrixPosition(matrix);
      expect(p.x).toBeCloseTo(.075+i*.205,4);
      expect(p.z).toBeCloseTo(0);
      expect(p.y).toBeCloseTo(.18+p.x*.04+.012,4);
      const normal=new T.Vector3().setFromMatrixColumn(matrix,2);
      expect(normal.x/normal.y).toBeCloseTo(-.04,4);
      const scale=new T.Vector3().setFromMatrixScale(matrix);
      expect(scale.x).toBeLessThan(width);
      width=scale.x;
    }
  }
  geometry.dispose();
});

it('keeps upper floors independent, clears in-flight and landed cues, and never replays a disabled event',()=>{
  const raisedPavingAt=vi.fn(()=>undefined);
  const {fx,marks,red}=setup({raisedPavingAt});
  fx.consume([hit(1,8)],ground);
  advance(fx,60);
  expect(raisedPavingAt).not.toHaveBeenCalled();
  expect(pose(marks).elements[13]).toBeCloseTo(8.012);
  fx.consume([hit(2,8)],ground);
  advance(fx,1);
  expect(red.count).toBe(3);
  fx.setBloodEnabled(false);
  expect(marks.count+red.count).toBe(0);
  fx.consume([hit(3)],ground);
  fx.setBloodEnabled(true);
  fx.consume([hit(3)],ground);
  advance(fx,60);
  expect(marks.count+red.count).toBe(0);
  fx.reset();
  fx.consume([hit(1)],ground);
  advance(fx,60);
  expect(marks.count).toBe(3);
});

it('shows one stationary mark with reduced motion and merges repeated cues',()=>{
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  const {fx,marks,red}=setup();
  fx.consume([hit(1),hit(2)],ground);
  advance(fx,1);
  expect(red.count).toBe(0);
  expect(marks.count).toBe(1);
  expect(pose(marks).elements[12]).toBe(0);
  fx.reset();
  expect(marks.count).toBe(0);
});

it('reuses the airborne pool on busy streets and clears even battery-hidden particles',()=>{
  const {fx,marks,red}=setup({raisedPavingAt:()=>undefined});
  const events=Array.from({length:80},(_,i)=>({...hit(i+1),z:i*.5-20}));
  fx.consume(events,ground,false);
  fx.update(1/60,camera,[],[],true);
  expect(red.count).toBe(36);
  fx.update(1/60,camera);
  expect(red.count).toBe(64);
  fx.update(1,camera,[],[],true);
  expect(red.count).toBe(0);
  expect(marks.count).toBe(32);
  expect(pose(marks).elements[13]).toBeCloseTo(.09+.012);
  fx.update(46,camera,[],[],true);
  fx.update(1/60,camera);
  expect(marks.count+red.count).toBe(0);
});

it('uses one bounded trace batch, shows fresh marks on battery, fades and expires hidden slots',()=>{
  const traces=new CombatTraceMarks(),mesh=traces.mesh;
  for(let i=0;i<80;i++)traces.add(i*.25,.08,0);
  traces.update(.1,camera,true);
  expect(mesh.count).toBe(32);
  expect(pose(mesh).elements[12]).toBeCloseTo(79*.25);
  const alpha=mesh.geometry.getAttribute('traceAlpha'),initial=alpha.getX(0);
  traces.update(40,camera);
  expect(mesh.count).toBe(64);
  expect(alpha.getX(0)).toBeLessThan(initial);
  const distant=camera.clone();
  distant.position.x=1000;
  traces.update(6,distant,true);
  traces.update(0,camera);
  expect(mesh.count).toBe(0);
  const release=vi.spyOn(mesh,'dispose');
  traces.dispose();
  expect(release).toHaveBeenCalledOnce();
});

it('existing cosmetic flecks settle visibly above pavement, stop rotating, fade and release their batch',()=>{
  const geometry=walk(),raisedPavingAt=vi.fn(()=>geometry);
  const {fx,flecks}=setup({raisedPavingAt});
  const event=Object.freeze({id:1,kind:'shot',x:0,y:1,z:0,toX:1,toY:1,toZ:0});
  fx.consume([event,event],ground);
  advance(fx,66);
  expect(flecks.count).toBe(1);
  const stable=pose(flecks),point=new T.Vector3().setFromMatrixPosition(stable);
  const height=.18+point.x*.04;
  expect(point.y).toBeGreaterThan(height);
  expect(point.y).toBeLessThan(height+.025);
  const alpha=flecks.geometry.getAttribute('particleAlpha'),first=alpha.getX(0);
  advance(fx,15);
  expect(pose(flecks).equals(stable)).toBe(true);
  expect(alpha.getX(0)).toBeLessThan(first);
  advance(fx,20);
  expect(flecks.count).toBe(0);
  expect(raisedPavingAt.mock.calls.length).toBeLessThanOrEqual(2);
  const release=vi.spyOn(flecks,'dispose');
  fixtures.pop()!.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(fx.group.parent).toBeNull();
  geometry.dispose();
});

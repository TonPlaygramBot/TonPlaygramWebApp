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
const spentCue=Object.freeze({id:1,kind:'shot',x:0,y:1,z:0,toX:1,toY:1,toZ:0});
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

it('aligns the soft avatar cue to its visible arc under a rotated camera',()=>{
  const view=camera.clone();
  view.rotation.set(.12,.65,-.18);
  const inverse=view.quaternion.clone().invert();
  const {fx,red}=setup();
  fx.consume([hit()],ground,false);
  fx.update(.18,view);
  const before=new T.Vector3().setFromMatrixPosition(pose(red));
  fx.update(.02,view);
  const middle=pose(red);
  fx.update(.02,view);
  const tangent=new T.Vector3().setFromMatrixPosition(pose(red)).sub(before).applyQuaternion(inverse);
  tangent.z=0;
  const axis=new T.Vector3().setFromMatrixColumn(middle,1).normalize().applyQuaternion(inverse);
  expect(axis.dot(tangent.normalize())).toBeCloseTo(1,5);
  expect(red.count).toBe(3);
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
  fx.consume([spentCue,spentCue],ground);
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

const patch={x:0,y:.75,z:0};
const normal=new T.Vector3(.8,.35,-.4).normalize();

it('replays the same tumble, rebound, short roll and settled pose across display clocks',()=>{
  function replay(hz:number){
    const {fx,flecks}=setup({raisedPavingAt:()=>undefined});
    const random=vi.spyOn(Math,'random').mockReturnValue(.5);
    try{fx.consume([spentCue],ground,false);}finally{random.mockRestore();}
    const frames=[];
    for(let sample=0;sample<6;sample++){
      advance(fx,hz/5,hz);
      frames.push(pose(flecks));
    }
    return frames;
  }
  const fixed=replay(60);
  expect(fixed[3].elements[14]).toBeGreaterThan(fixed[2].elements[14]);
  expect(fixed[4].elements[14]).toBeGreaterThan(fixed[3].elements[14]);
  expect(fixed[5].equals(fixed[4])).toBe(true);
  for(const hz of [5,30,120]){
    const frames=replay(hz);
    frames.forEach((frame,i)=>frame.elements.forEach((v,j)=>expect(v).toBeCloseTo(fixed[i].elements[j],5)));
  }
});

it('keeps material-specific chips outside sloping surfaces and separates dust from panel glints',()=>{
  const {fx}=setup(),pools=fx['pools'];
  const colors=new Set<number>();
  for(const kind of ['wall','ground','car','glass']){
    fx.reset();
    fx.surfaceHit(patch,normal,kind);
    const pool=pools[kind==='glass'?7:2];
    expect(pool.items).toHaveLength(kind==='glass'?9:4);
    for(const particle of pool.items)expect(particle.v.dot(normal)).toBeGreaterThan(0);
    advance(fx,1);
    const color=new T.Color();
    pool.mesh.getColorAt(0,color);
    colors.add(color.getHex());
    expect(pools[0].mesh.count).toBe(kind==='car'?1:0);
    expect(pools[5].mesh.count).toBe(kind==='wall'||kind==='ground'?1:0);
  }
  expect(colors.size).toBe(4);
  fx.reset();
  fx.surfaceHit(patch,{x:0,y:0,z:0});
  advance(fx,1);
  expect(pose(pools[2].mesh).elements.every(Number.isFinite)).toBe(true);
});

it('holds active effects on pause and rejects invalid clock samples without losing the next frame',()=>{
  const {fx,flecks}=setup();
  const ring=fx['blastRings'][0];
  ring.age=.1;
  fx.consume([spentCue],ground,false);
  fx.surfaceHit(patch,normal,'glass');
  advance(fx,1);
  const glass=fx['pools'][7].mesh;
  const snapshot=()=>[pose(flecks).elements,pose(glass).elements,ring.age,ring.mesh.visible,ring.mesh.scale.x];
  const before=snapshot();
  for(const dt of [0,-.1,Number.NaN,Infinity]){
    fx.update(dt,camera,[],[],true);
    expect(snapshot()).toEqual(before);
  }
  advance(fx,1);
  expect(snapshot()).not.toEqual(before);
  expect(ring.mesh.visible).toBe(true);
});

it('reduced motion shows a single fading material cue and stationary spent flecks',()=>{
  const pref={matches:true};
  vi.stubGlobal('matchMedia',()=>pref);
  const {fx,flecks,red,marks}=setup({raisedPavingAt:()=>undefined});
  const pools=fx['pools'];
  const wash=pools[5].mesh;
  fx.consume([spentCue],ground,false);
  fx.surfaceHit(patch,normal,'glass');
  advance(fx,6);
  expect(wash.count).toBe(1);
  expect(pools[7].mesh.count).toBe(0);
  const initial=pose(wash),stable=pose(flecks),opacity=pools[5].alpha.getX(0);
  advance(fx,6);
  expect(pose(wash).equals(initial)).toBe(true);
  expect(pose(flecks).equals(stable)).toBe(true);
  expect(pools[5].alpha.getX(0)).toBeLessThan(opacity);
  advance(fx,14);
  expect(wash.count).toBe(0);
  pref.matches=false;
  fx.consume([hit(2)],ground,false);
  fx.surfaceHit(patch,normal,'glass');
  advance(fx,1);
  expect(pools[7].mesh.count).toBe(9);
  expect(red.count).toBe(3);
  pref.matches=true;
  advance(fx,1);
  expect(pools[7].mesh.count).toBe(0);
  expect(red.count).toBe(0);
  expect(marks.count).toBe(1);
});

it('bounds material bursts on battery, expires hidden fragments, and reuses neutral debris slots',()=>{
  const {fx}=setup(),pools=fx['pools'];
  const chips=pools[2],glass=pools[7];
  const original=new Set(chips.free);
  for(let i=0;i<60;i++){
    fx.surfaceHit(patch,normal,'wall');
    fx.surfaceHit(patch,normal,'glass');
  }
  fx.update(1/60,camera,[],[],true);
  expect(chips.mesh.count).toBe(88);
  expect(glass.mesh.count).toBe(40);
  expect(chips.items.every(p=>original.has(p))).toBe(true);
  fx.update(2,camera,[],[],true);
  expect(chips.free).toHaveLength(160);
  expect(glass.free).toHaveLength(72);
  fx.consume([{id:1,kind:'crash',x:0,z:0,toX:0,toZ:0,severity:6}],ground,false);
  advance(fx,1);
  expect(chips.mesh.count).toBe(2);
  const color=new T.Color();
  chips.mesh.getColorAt(0,color);
  expect(color.getHex()).toBe(0x82796b);
});

it('uses the bounded flame pool on active contacts and frees it when the burn expires',()=>{
  const {fx}=setup();
  const fires=Array.from({length:13},(_,x)=>({x,y:.8,z:-3}));
  fx.update(.1,camera,fires,[],true);
  const pool=fx['pools'][0],phase=pool.mesh.geometry.getAttribute('flamePhase');
  expect(pool.mesh.count).toBe(4);
  for(let i=0;i<pool.mesh.count;i++)expect(phase.getX(i)).toBeGreaterThan(0);
  for(let i=0;i<250;i++)fx.update(.02,camera,[]);
  expect(pool.mesh.count).toBe(0);
  expect(fx['pools'][1].mesh.count).toBe(0);
  expect(pool.free.length).toBe(pool.capacity);
});

it('lands bounded crash fragments on the mapped floor at different frame rates',()=>{
  for(const hz of [30,60,120]){
    const {fx}=setup();
    fx.consume([{id:77,kind:'crash',x:0,y:1,z:0,toX:0,toZ:0,severity:10}],()=>.2);
    const pool=fx['pools'][2];
    expect(pool.items).toHaveLength(6);
    advance(fx,hz,hz);
    for(const p of pool.items){
      expect(p.p.y).toBeGreaterThanOrEqual(.2);
      expect(p.settled).toBe(true);
    }
    advance(fx,hz,hz);
    expect(pool.items).toHaveLength(0);
    expect(pool.free).toHaveLength(pool.capacity);
  }
});

it('reuses the Career metal batch, retires idle draws and revives it without adding sparks',()=>{
  const fx=new CombatEffects(new T.Scene(),undefined,true);
  fixtures.push(fx);
  const metal=fx['pools'][2].mesh;
  for(const hz of [30,60,120]){
    advance(fx,1,hz);
    expect(metal.visible).toBe(false);
    fx.surfaceHit(patch,normal,'car');
    advance(fx,1,hz);
    expect(metal.visible).toBe(true);
    expect(metal.count).toBe(4);
    expect(metal.instanceMatrix.updateRanges).toEqual([{start:0,count:4*16}]);
    const color=new T.Color();
    metal.getColorAt(0,color);
    expect(color.r).toBeGreaterThan(1);
    expect(pose(metal).elements.every(Number.isFinite)).toBe(true);
    advance(fx,hz*2,hz);
    expect(metal.count).toBe(0);
  }
});

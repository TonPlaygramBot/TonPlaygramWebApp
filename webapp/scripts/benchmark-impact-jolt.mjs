// Offline only. Pass the absolute path to jolt-physics@1.1.2/dist/jolt-physics.wasm.js.
// No part of this comparison is bundled with the games.
import {statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {roadCrashVisuals} from '../src/games/tiranastreets-november/roadCrashVisuals.mjs';

const path=process.argv[2];
if (!path?.endsWith('jolt-physics.wasm.js'))throw Error('Pass the external Jolt WASM entry');
const {debris,kick}=roadCrashVisuals(12);
const step=1/60;
const start=performance.now();
const wasm=path.replace(/js$/,'wasm');
const {default:init}=await import(pathToFileURL(path).href);
const J=await init({locateFile:()=>wasm});
const initMs=performance.now()-start;
const measure=()=>{
  const config=new J.JoltSettings();
  const layers=new J.BroadPhaseLayerInterfaceTable(2,2);
  const filter=new J.ObjectLayerPairFilterTable(2);
  filter.EnableCollision(0,1);
  for(let l=0;l<2;l++){
    const layer=new J.BroadPhaseLayer(l);
    layers.MapObjectToBroadPhaseLayer(l,layer);
    J.destroy(layer);
  }
  config.mObjectLayerPairFilter=filter;
  config.mBroadPhaseLayerInterface=layers;
  config.mObjectVsBroadPhaseLayerFilter=new J.ObjectVsBroadPhaseLayerFilterTable(layers,2,filter,2);
  const world=new J.JoltInterface(config);
  J.destroy(config);
  const bodies=world.GetPhysicsSystem().GetBodyInterface(),items=[];
  function body(i){
    const floor=i<0;
    const extent=floor?new J.Vec3(12,.25,12):null;
    const shape=extent?new J.BoxShape(extent,.01,null):new J.SphereShape(.04,null);
    if(extent)J.destroy(extent);
    const p=new J.RVec3(floor?0:i*.11,floor?-.25:.75,0),q=new J.Quat(0,0,0,1);
    const params=new J.BodyCreationSettings(shape,p,q,floor?J.EMotionType_Static:J.EMotionType_Dynamic,floor?0:1);
    J.destroy(p);J.destroy(q);
    params.mRestitution=.19;
    const b=bodies.CreateBody(params);
    J.destroy(params); // the body now retains its own shape reference
    items.push(b);
    if(!floor){
      const v=new J.Vec3(Math.cos(i)*kick*2,kick*(.7+.45*(i%5)),Math.sin(i)*kick*2);
      b.SetLinearVelocity(v);J.destroy(v);
    }
    bodies.AddBody(b.GetID(),floor?J.EActivation_DontActivate:J.EActivation_Activate);
  }
  try{
    body(-1);
    for(let i=0;i<debris;i++)body(i);
    const start=performance.now();
    for(let tick=0;tick<180;tick++)world.Step(step,1);
    const elapsed=performance.now()-start;
    const heights=items.slice(1).map(b=>b.GetPosition().GetY());
    assert.ok(heights.every(h=>h>0&&h<.07));
    return elapsed;
  }finally{
    for(const b of items){const id=b.GetID();bodies.RemoveBody(id);bodies.DestroyBody(id);}
    J.destroy(world);
  }
};
const times=Array.from({length:5},measure);
console.log(JSON.stringify({jsBytes:statSync(path).size,wasmBytes:statSync(wasm).size,initMs,debris,steps:180,times}));

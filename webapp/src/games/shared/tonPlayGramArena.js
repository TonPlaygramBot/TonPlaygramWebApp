import * as THREE from 'three';
import { buildBowl, buildGalleries } from './arenaBowl.js';
import { createArenaSpectators } from './arenaSpectators.js';

// Bake the house lights once, independently of the game, the current camera
// and the animated crowd. Domino supplies its own copy of Three r164.
function houseLights(T,renderer) {
  if(!renderer?.isWebGLRenderer) return null;
  const studio=new T.Scene();
  const shell=new T.BoxGeometry();
  const lamps=[];
  function emit(x,y,z,w,h,d,r,g,b) {
    const mat=new T.MeshBasicMaterial({color:new T.Color(r,g,b),side:T.DoubleSide});
    const lamp=new T.Mesh(shell,mat);
    lamp.position.set(x,y,z);
    lamp.scale.set(w,h,d);
    studio.add(lamp);
    lamps.push(mat);
    return lamp;
  }
  emit(0,1,0,22,16,22,.11,.14,.19);
  emit(0,-3.5,0,19,.05,19,.064,.072,.095);
  // Broad overhead key and warm bounce, plus the segmented luminous
  // truss seen in glossy rails and balls. Only the PMREM sees these.
  emit(-2,6,0,1.8,.08,5.6,11,12,13);
  emit(2,6,0,1.8,.08,5.6,12,11.6,10.6);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const r=6.4;
    const warm=i%3===0;
    const strip=emit(Math.sin(a)*r,6.65,-Math.cos(a)*r,2.68,.085,.37,
      warm?9.2:5.4,7.5,warm?5.1:8.9);
    strip.rotation.y=-a;
  }
  emit(0,3,-9,12,.95,.05,2.6,3.5,5);
  emit(1,4,9,8,1,.05,5.4,4.9,4.4);
  for(const side of [-1,1]) {
    emit(side*8,3,-3,.05,2,3,4.3,5.7,6.4);
    emit(side*8,3,3,.05,2,3,5.1,5.1,5.1);
  }
  const pmrem=new T.PMREMGenerator(renderer);
  try {
    return pmrem.fromScene(studio,.03);
  } finally {
    shell.dispose();
    for(const m of lamps)m.dispose();
    pmrem.dispose();
  }
}

/** The scene owns the render loop and camera. Arena units are normalized
 * around a six metre front row and scaled once for each game's world. */
export function installTonPlayGramArena(scene,renderer,options={}) {
  const {three:T=THREE,game='TonPlayGram',radius=6,floorY=0,x=0,z=0,lights=false}=options;
  if(!(Number.isFinite(radius)&&radius>0))throw new RangeError('Invalid venue radius');
  // The radius is a minimum for existing cameras, furniture and barriers.
  // A larger court needs more room, not taller people. Counter-scale the
  // seats and their occupants together when the minimum radius wins.
  const {unitsPerMetre=radius/6}=options;
  if(!(Number.isFinite(unitsPerMetre)&&unitsPerMetre>0))throw new RangeError('Invalid venue scale');
  const scale=Math.max(radius/6,unitsPerMetre);
  const group=new T.Group();
  group.name='TonPlayGram Arena';
  group.position.set(x,floorY,z);
  group.scale.setScalar(scale);
  const build=options.layout==='gallery'?buildGalleries:buildBowl;
  const footprint=options.tableSize?.map(dimension=>dimension/scale);
  const seatUnit=unitsPerMetre/scale;
  const readout=options.readout;
  const bowl=build(T,game,group,footprint,seatUnit,typeof readout==='function');
  const crowd=createArenaSpectators(T,bowl.seats,seatUnit,1,bowl.celebration);
  group.add(crowd.group);
  group.userData.spectators=bowl.seats.length;
  group.userData.game=game;
  if(lights){
    const fill=new T.HemisphereLight(0xe7f4ff,0x9993a0,.68);
    const key=new T.DirectionalLight(0xfff2df,1.25);
    key.position.set(-2,6,2);
    group.add(fill,key,key.target);
  }
  // Game input rays never hit the concourse or the floor.
  group.traverse(object=>{if(object.isMesh)object.raycast=()=>{};});
  const previous=scene.onBeforeRender;
  const oldMap=scene.environment,oldBackground=scene.background;
  const bg=new T.Color(0x091523);
  const target=houseLights(T,renderer);
  if(target)scene.environment=target.texture;
  scene.background=bg;
  scene.add(group);
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let disposed=false, seconds=0, last=0, cheerAt=-10;
  const inverse=new T.Matrix4();
  const before=function(...args) {
    previous?.apply(this,args);
    if(disposed||!group.visible)return;
    const camera=args[2];
    inverse.copy(group.matrixWorld).invert();
    crowd.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
    const now=performance.now();
    seconds+=last?Math.min(.1,(now-last)/1000):0;
    last=now;
    const age=seconds-cheerAt;
    const showScore=bowl.view(crowd.eye,reduced?.matches ? 0 : age,camera);
    if(showScore)readout(bowl.readout);
    const cheer=Math.max(0,Math.min(1,age*3,(2.9-age)*1.35));
    crowd.update(seconds,cheer,!!reduced?.matches,camera,group.matrixWorld);
  };
  scene.onBeforeRender=before;
  return {group,cheer(){
    if(!disposed&&seconds-cheerAt>.8)cheerAt=seconds;
  },dispose(){
    if(disposed)return;
    disposed=true;
    if(scene.onBeforeRender===before)scene.onBeforeRender=previous;
    if(scene.background===bg)scene.background=oldBackground;
    if(target&&scene.environment===target.texture)scene.environment=oldMap;
    group.removeFromParent();
    crowd.dispose();
    bowl.dispose();
    target?.dispose();
  }};
}

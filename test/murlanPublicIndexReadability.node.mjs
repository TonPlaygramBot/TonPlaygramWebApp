import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { readFileSync } from 'node:fs';
import { RoundedBoxGeometry } from '../webapp/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {ARENA_CAMERA_DEFAULTS} from '../webapp/src/utils/arenaCameraConfig.js';
import {fanMetrics} from '../webapp/src/pages/Games/shared/murlanHand.js';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const host=read('../webapp/src/pages/Games/MurlanRoyaleArena.jsx');
const declarations=["MODEL_SCALE","ARENA_GROWTH","CHAIR_SIZE_SCALE","TABLE_AND_CHAIR_VISUAL_SHRINK","CARD_VISUAL_TRIM","TABLE_RADIUS","TABLE_HORIZONTAL_SHRINK","CAMERA_INWARD_RADIUS_FACTOR"].map(name=>host.match(new RegExp('const '+name+'\\s*= [^;]+;'))[0]).join('\n');
const constants=host.slice(host.indexOf('const STOOL_SCALE'),host.indexOf('function resolveSeatHandRadius'));
const K=new Function('THREE',declarations+'\n'+constants+'\nreturn {MODEL_SCALE,ARENA_GROWTH,CHAIR_RADIUS,SEAT_THICKNESS,TABLE_RADIUS,TABLE_HEIGHT,TABLE_HORIZONTAL_SHRINK,HUMAN_CHAIR_EXTRA_OUTWARD_OFFSET,AI_CHAIR_RADIUS,CHAIR_SEAT_INWARD_FACTOR,CAMERA_SCREEN_DOWN_SHIFT,CAMERA_TARGET_LIFT,CAMERA_FOCUS_CENTER_LIFT,CAMERA_TARGET_TOP_PLAYER_BIAS,CAMERA_SEATED_RETREAT_OFFSETS,CAMERA_SEATED_LATERAL_OFFSETS,CAMERA_SEATED_ELEVATION_OFFSETS,CAMERA_INWARD_RADIUS_FACTOR,CARD_W,CARD_H,CARD_D,CARD_SURFACE_OFFSET,HUMAN_HAND_CARD_SPACING,HUMAN_HAND_CARD_MAX_SPREAD,COMMUNITY_CARD_SCALE,COMMUNITY_CARD_SPACING,COMMUNITY_CARD_MAX_SPREAD,COMMUNITY_CARD_CLOSER_TO_HUMAN,COMMUNITY_CARD_LEFT_SHIFT,TABLE_CARD_AREA_FORWARD_SHIFT,COMMUNITY_CARD_TOP_TILT};')(THREE);
const cardSrc=read('../webapp/src/utils/cards3d.js');
const createCardGeometry=new Function('THREE','RoundedBoxGeometry',cardSrc.slice(cardSrc.indexOf('export function createCardGeometry'),cardSrc.indexOf('export function createCardMesh')).replace('export function','function')+'\nreturn createCardGeometry;')(THREE,RoundedBoxGeometry);

import assert from 'node:assert/strict';
const W=K.CARD_W*K.COMMUNITY_CARD_SCALE,H=K.CARD_H*K.COMMUNITY_CARD_SCALE,D=K.CARD_D*K.COMMUNITY_CARD_SCALE;
const cards=new THREE.Group(),material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),geometry=createCardGeometry(K.CARD_W,K.CARD_H,K.CARD_D,{rounded:true,cornerRadiusRatio:.31,segments:14});const meshes=[];
for(let i=0;i<12;i++){let mesh=new THREE.Mesh(geometry,material);mesh.scale.setScalar(K.COMMUNITY_CARD_SCALE);mesh.rotation.x=-Math.PI/2;cards.add(mesh);meshes.push(mesh)}
const viewports=[[280,720],[320,720],[320,640],[360,800],[412,915],[430,932],[640,320],[800,360],[915,412]];
const centerZ=K.TABLE_CARD_AREA_FORWARD_SHIFT+K.COMMUNITY_CARD_CLOSER_TO_HUMAN;
function cameraFor(width,height,kind){
 let portrait=height>width, profile=portrait?'portrait':'landscape';const forward=new THREE.Vector3(0,0,1);
 const targetHeightOffset=K.CAMERA_TARGET_LIFT+.03*K.MODEL_SCALE+K.CAMERA_SCREEN_DOWN_SHIFT[profile];
 const target=new THREE.Vector3(0,K.TABLE_HEIGHT+targetHeightOffset+K.CAMERA_FOCUS_CENTER_LIFT,0).addScaledVector(forward,-K.CAMERA_TARGET_TOP_PLAYER_BIAS);
 const seatRadius=(K.AI_CHAIR_RADIUS+K.HUMAN_CHAIR_EXTRA_OUTWARD_OFFSET)*K.CHAIR_SEAT_INWARD_FACTOR;
 const stoolHeight=K.TABLE_HEIGHT*.46/.76;
 const initialCameraPosition=new THREE.Vector3(0,stoolHeight+K.CAMERA_SEATED_ELEVATION_OFFSETS[profile],seatRadius-K.CAMERA_SEATED_RETREAT_OFFSETS[profile]);
 const offset=initialCameraPosition.clone().sub(target), spherical=new THREE.Spherical().setFromVector3(offset);
 const interiorWidth=Math.max(K.TABLE_RADIUS*K.ARENA_GROWTH*3.4,K.CHAIR_RADIUS*2+4*K.MODEL_SCALE)*1.22;
 const cameraBoundRadius=Math.hypot(interiorWidth/2,interiorWidth/2);
 const safeHorizontalReach=Math.max(2.6*K.MODEL_SCALE,cameraBoundRadius),maxOrbitRadius=Math.max(3.6*K.MODEL_SCALE,safeHorizontalReach/Math.sin(ARENA_CAMERA_DEFAULTS.phiMax));
 const minOrbitRadius=Math.max(2.4*K.MODEL_SCALE,maxOrbitRadius*.58),desiredRadius=Math.min(maxOrbitRadius,minOrbitRadius*1.1)*K.CAMERA_INWARD_RADIUS_FACTOR*.86;
 spherical.radius=desiredRadius;spherical.phi=THREE.MathUtils.clamp(spherical.phi,ARENA_CAMERA_DEFAULTS.phiMin,ARENA_CAMERA_DEFAULTS.phiMax);
 const camera=new THREE.PerspectiveCamera(ARENA_CAMERA_DEFAULTS.fov,width/height,.1,5000);
 camera.position.setFromSpherical(spherical).add(target);
 if(kind==='cards'){const focus=new THREE.Vector3(0,K.TABLE_HEIGHT+K.CARD_SURFACE_OFFSET,centerZ);
 const focusSpherical=new THREE.Spherical().setFromVector3(camera.position.clone().sub(focus));
 focusSpherical.phi=THREE.MathUtils.clamp(focusSpherical.phi,Math.max(ARENA_CAMERA_DEFAULTS.phiMin,spherical.phi-THREE.MathUtils.degToRad(portrait?8.5:7)),Math.min(ARENA_CAMERA_DEFAULTS.phiMax,spherical.phi+THREE.MathUtils.degToRad(portrait?4.5:4)));
 camera.lookAt(camera.position.clone().sub(new THREE.Vector3().setFromSpherical(focusSpherical)));camera.zoom=portrait?1.06:.86;if(!portrait)camera.setViewOffset(width,height,0,height*.19,width,height);}
 else camera.lookAt(target);
 camera.updateMatrixWorld(true);camera.updateProjectionMatrix();return camera;
}
const point=new THREE.Vector3(),target=new THREE.Vector3(),diff=new THREE.Vector3(),ray=new THREE.Raycaster(),ndc=new THREE.Vector3();
let confirmed=0;let mismatch=0;let maxRead=0;let nSamples=0;
function visibility(cam,objects,mesh,p,exact=false){
 // Index points lie on the actual flat printed face, positive local z.
 target.copy(p);mesh.localToWorld(target);
 let blocked=false;const t=target.y;
 // Only nearer horizontal cards with overlapping X/Z can obscure printed top faces.
 for(const other of objects){
  if(other===mesh)continue;
  const oy=other.position.y+D/2;if(oy<t-1e-10||oy>cam.position.y)continue;
  const f=(oy-t)/(cam.position.y-t);const x=target.x+(cam.position.x-target.x)*f;const z=target.z+(cam.position.z-target.z)*f;
  if(Math.abs(x-other.position.x)<W/2&&Math.abs(z-other.position.z)<H/2){blocked=true;break;}
 }
 if(exact){diff.copy(target).sub(cam.position);ray.set(cam.position,diff.normalize());const nearest=ray.intersectObjects(objects,false)[0]?.object;const actual=nearest!==mesh;if(actual!==blocked)mismatch++;else confirmed++;}
 ndc.copy(target).project(cam);
 return !blocked&&Math.abs(ndc.x)<=1&&Math.abs(ndc.y)<=1;
}
function run(spacingRatio){
 let visible=0,total=0,minCardRatio=1,minPx=Infinity,minMargin=Infinity,maxBottom=-Infinity, minCardEdgeMargin=Infinity,minFanGap=Infinity;const rows=[];
 for(const [width,height] of viewports)for(const mode of ['default','cards']){
  let camera=cameraFor(width,height,mode);const landscape=height<width;
  let countBad=0,worst=1;const results=[];
  for(let n=1;n<=12;n++)for(const underlay of [0,5]){
   if(n>1&&n<5&&n!==2&&n!==3&&n!==4)continue;
   const baseSpacing=K.HUMAN_HAND_CARD_SPACING,baseMax=K.HUMAN_HAND_CARD_MAX_SPREAD;
   const span=n>1?(spacingRatio?Math.min(Math.max(baseSpacing,spacingRatio*W)*(n-1),Math.max(baseMax,spacingRatio*W*11)):Math.min(baseSpacing*(n-1),baseMax)):0;
   let objects=meshes.slice(0,n);
   for(let i=0;i<n;i++)objects[i].position.set(span/2-i*(span/Math.max(n-1,1)),K.TABLE_HEIGHT+D*(underlay+n-i-.5),centerZ);
   cards.updateMatrixWorld(true);
   let allRatio=1;let totalThis=0,visThis=0;
   for(let i=0;i<n;i++){
    let mesh=objects[i],cardVis=0,cardSamples=0;
    for(const xc of [-.5,.5])for(const yc of [-.5,.5]){const p=mesh.localToWorld(new THREE.Vector3(xc*K.CARD_W,yc*K.CARD_H,K.CARD_D/2)).project(camera);const px=(p.x+1)*width/2,py=(1-p.y)*height/2;minCardEdgeMargin=Math.min(minCardEdgeMargin,px,width-px,py,height-py);const m=fanMetrics(width,height,27,0);const fanTop=height-m.bottom-m.cardWidth*(K.CARD_H/K.CARD_W)-m.raise;if(mode==='cards')minFanGap=Math.min(minFanGap,fanTop-py);}
    for(const uu of [.025,.05,.075,.10,.125,.15,.175,.185])for(const vv of [.72,.76,.80,.84,.88,.92,.96]){
     point.set((uu-.5)*K.CARD_W,(vv-.5)*K.CARD_H,K.CARD_D/2);
     const exact=width===412 && mode==='cards' && underlay===0 && [2,5,12].includes(n) && [0,Math.floor(n/2),n-1].includes(i)&&[.05,.10,.15,.185].includes(uu)&&[.76,.88,.96].includes(vv);
     const isVisible=visibility(camera,objects,mesh,point,exact);cardVis+=+isVisible;cardSamples++;total++;visible+=+isVisible;visThis+=+isVisible;totalThis++;
     const px=(ndc.x+1)*width/2,py=(1-ndc.y)*height/2;minMargin=Math.min(minMargin,px,width-px,py,height-py);maxBottom=Math.max(maxBottom,py);
    }
    const ratio=cardVis/cardSamples;minCardRatio=Math.min(minCardRatio,ratio);allRatio=Math.min(allRatio,ratio);
    // Project face index bounding size across the X axis, no artificial texture upscale.
    const p0=mesh.localToWorld(new THREE.Vector3(-K.CARD_W*.475,K.CARD_H*.40,K.CARD_D*.5)).project(camera);
    const p1=mesh.localToWorld(new THREE.Vector3(-K.CARD_W*.315,K.CARD_H*.40,K.CARD_D*.5)).project(camera);
    minPx=Math.min(minPx,Math.abs(p1.x-p0.x)*width*.5);
   }
   if(allRatio<1)countBad++;worst=Math.min(worst,allRatio);results.push({n,underlay,allRatio,visible:visThis,total:totalThis});
  }
  rows.push({width,height,mode,countBad,worst,results});
 }
 return {spacingRatio,visible,total,minCardRatio,minPx,minMargin,maxBottom,minCardEdgeMargin,minFanGap,rows};
}
const ratio=K.COMMUNITY_CARD_SPACING/W;
assert.ok(Math.abs(ratio-.22)<1e-12);assert.ok(Math.abs(K.COMMUNITY_CARD_MAX_SPREAD-K.COMMUNITY_CARD_SPACING*11)<1e-12);
const base=run(0),candidate=run(ratio);
assert.equal(base.total,candidate.total);assert.ok(base.visible<base.total);assert.equal(candidate.visible,candidate.total);assert.equal(candidate.minCardRatio,1);assert.ok(candidate.minCardEdgeMargin>0);assert.ok(candidate.minFanGap>0);assert.equal(mismatch,0);
const compact=({rows,...m})=>({...m,rows:rows.map(({width,height,mode,countBad,worst})=>({width,height,mode,countBad,worst}))});
console.log(JSON.stringify({geometry:{W,H,D},confirmed,mismatch,base:compact(base),candidate:compact(candidate)},null,2));

import {murlanPileLayout} from '../webapp/src/pages/Games/shared/murlanPresentation.js';
import {DEFAULT_CONFIG,detectCombo} from '../lib/murlan.js';
const tableSrc=read('../webapp/src/utils/murlanTable.js');
const tableBlock=tableSrc.slice(tableSrc.indexOf('export function createRegularPolygonShape'),tableSrc.indexOf('function adjustHexColor')).replace(/export /g,'');
const TABLE_SHAPE_OPTIONS=new Function('THREE','swatchThumbnail',tableBlock+'\nreturn TABLE_SHAPE_OPTIONS;')(THREE,()=>null);
const packetSrc=read('../webapp/src/pages/Games/shared/tablePlayers.js');
const packetBlock=packetSrc.slice(packetSrc.indexOf('function prepareFlight'),packetSrc.indexOf('// Clear the throwing forearm')).replace(/export /g,'');
const {prepareFlight,placementPoint}=new Function('T','const v=()=>new T.Vector3(),step=(t,a,b)=>T.MathUtils.smoothstep(t,a,b),grip=.2,release=.48,land=.89;\n'+packetBlock+'\nreturn {prepareFlight,placementPoint};')(THREE);
const longest=DEFAULT_CONFIG.RANK_ORDER.slice(0,12).map((rank,i)=>({rank,suit:'♠',id:i}));assert.equal(detectCombo(longest).type,'STRAIGHT');assert.equal(detectCombo([...longest,{rank:'2',suit:'♠',id:12}]),null);
let footprint=0,minFelt=Infinity,minPile=Infinity;const pile=murlanPileLayout(K.CARD_W,K.CARD_H,K.CARD_D,K.COMMUNITY_CARD_SCALE,K.MODEL_SCALE);
for(const opt of TABLE_SHAPE_OPTIONS){
 const shape=opt.createShapes({radius:K.TABLE_RADIUS,scaleFactor:K.TABLE_RADIUS/.9});const plane=new THREE.Mesh(new THREE.ShapeGeometry(shape.feltShape,32),material);plane.rotation.x=-Math.PI/2;plane.updateMatrixWorld(true);const outline=shape.feltShape.extractPoints(128).shape.map(p=>new THREE.Vector2(p.x,-p.y));
 for(let n=1;n<=12;n++)for(let i=0;i<n;i++)for(const u of [-.5,.5])for(const v of [-.5,.5]){
  const x=(n-1)*W*.22/2-i*W*.22+u*W,z=centerZ+v*H;
  ray.set(new THREE.Vector3(x,2,z),new THREE.Vector3(0,-1,0));assert.ok(ray.intersectObject(plane,false).length);footprint++;
  const pt=new THREE.Vector2(x,z);for(let j=1;j<outline.length;j++){const a=outline[j-1],b=outline[j],d=b.clone().sub(a);const t=Math.min(1,Math.max(0,pt.clone().sub(a).dot(d)/Math.max(1e-8,d.lengthSq())));minFelt=Math.min(minFelt,pt.distanceTo(a.clone().addScaledVector(d,t)));}
  minPile=Math.min(minPile,pile.setback-H/2-K.CARD_H/2-K.CARD_H*.02);
 }
 plane.geometry.dispose();
}
assert.ok(minPile>0&&minFelt>0);
let packetChecks=0,maxPreDelta=0,maxLanding=0;
for(const n of [2,3,4,5,6,7,8,9,10,11,12])for(const underlay of [0,5]){
 const oldSpread=Math.min(K.HUMAN_HAND_CARD_SPACING*(n-1),K.HUMAN_HAND_CARD_MAX_SPREAD),newSpread=W*.22*(n-1);
 const packetTarget=new THREE.Vector3(0,K.TABLE_HEIGHT + D*(underlay+n/2),centerZ);
 const packet=prepareFlight({launch:new THREE.Vector3(.05,1.3,-.7),from:new THREE.Vector3(.12,1.2,-1.2),pick:new THREE.Vector3(.1,1.4,-1.1),to:packetTarget,arc:.116},.088);
 for(let i=0;i<n;i++){
  const offset=new THREE.Vector3((i-(n-1)/2)*.012,0,(i-(n-1)/2)*.004);
  const launch=packet.launch.clone().add(offset),from=packet.from.clone().add(offset),pick=packet.pick.clone().add(offset);
  const make=(spread)=>prepareFlight({...packet,packet,packetOffset:offset,launch,from,pick,to:new THREE.Vector3(spread/2-i*spread/(n-1),K.TABLE_HEIGHT+D*(underlay+n-i-.5),centerZ)},.088);
  const a=make(oldSpread),b=make(newSpread);
  for(let f=0;f<=47;f++){const t=f*.01;const posA=placementPoint(a,t,new THREE.Vector3()),posB=placementPoint(b,t,new THREE.Vector3());const delta=posA.distanceTo(posB);maxPreDelta=Math.max(maxPreDelta,delta);assert.ok(delta<1e-12);packetChecks++;}
  maxLanding=Math.max(maxLanding,placementPoint(b,1,new THREE.Vector3()).distanceTo(b.to));assert.ok(maxLanding<1e-12);packetChecks++;
 }
}
console.log(JSON.stringify({footprint,minFelt,minPile,packetChecks,maxPreDelta,maxLanding},null,2));

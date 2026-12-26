import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {createMoldedTokenGeometry,createChamferedBoardFaceGeometry,createBoardHoleRims} from '../webapp/src/games/fourinrow/boardVisuals.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=fs.readFileSync(new URL('../webapp/src/pages/Games/FourInRowRoyal.jsx',import.meta.url),'utf8');
const newSource=source;
const constants = new Function('THREE', source.slice(source.indexOf('const MODEL_SCALE'),source.indexOf('const DRACO_DECODER_PATH'))+
'return {BOARD_AND_CHIPS_SCALE,BOARD_VISUAL_SIZE_BOOST,TOKEN_SIZE_BOOST,BOARD_FACE_THICKNESS,BOARD_SLOT_GAP,TOKEN_THICKNESS,BOARD_TABLE_CLEARANCE,BOARD_VERTICAL_LIFT,TABLE_HEIGHT,TABLE_RADIUS,WIN_HIGHLIGHT_SCALE_BASE:1.04,WIN_HIGHLIGHT_SCALE_PULSE:0.035,WIN_HIGHLIGHT_BOUNCE:0.032*BOARD_AND_CHIPS_SCALE};')(THREE);
const k=constants;const results=[];let assertions=0;
const check=(condition)=>{assert.ok(condition);assertions++;};
for(const [rows,cols] of [[6,7],[7,8]]){
 const w=(1.08+cols*.19)*k.BOARD_AND_CHIPS_SCALE*k.BOARD_VISUAL_SIZE_BOOST,h=(.92+rows*.20)*k.BOARD_AND_CHIPS_SCALE*k.BOARD_VISUAL_SIZE_BOOST;
 const ys=h/rows,xs=w/cols,slotRadius=Math.min(xs,ys)*.285,cy=k.TABLE_HEIGHT+k.BOARD_TABLE_CLEARANCE+k.BOARD_VERTICAL_LIFT+h/2;
 const worldFromCell=(r,c)=>[-w/2+(c+.5)*xs,cy+h/2-(r+.5)*ys,0];
 const shape=new THREE.Shape();shape.moveTo(-w/2,-h/2);shape.lineTo(w/2,-h/2);shape.lineTo(w/2,h/2);shape.lineTo(-w/2,h/2);shape.lineTo(-w/2,-h/2);
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){let hole=new THREE.Path();hole.absellipse(-w/2+(col+.5)*xs,h/2-(row+.5)*ys,slotRadius*.96,slotRadius*.96,0,Math.PI*2,true);shape.holes.push(hole);}
 const faces=new THREE.Group(),geo=createChamferedBoardFaceGeometry(shape,k.BOARD_FACE_THICKNESS),mat=new THREE.MeshStandardMaterial({side:THREE.DoubleSide});
 for(const z of [k.BOARD_SLOT_GAP/2,-k.BOARD_SLOT_GAP/2-k.BOARD_FACE_THICKNESS]){const mesh=new THREE.Mesh(geo,mat);mesh.position.set(0,cy,z);faces.add(mesh);}
 faces.updateMatrixWorld(true);
 const rimGeo=new THREE.TorusGeometry(slotRadius*.97,.018*k.BOARD_AND_CHIPS_SCALE,16,42),rimMat=new THREE.MeshStandardMaterial();
 const mouthZ=k.BOARD_SLOT_GAP/2+k.BOARD_FACE_THICKNESS+.0012*k.BOARD_AND_CHIPS_SCALE,rims=createBoardHoleRims(rimGeo,rimMat,rows,cols,worldFromCell,mouthZ);
 check(rims.count===rows*cols*2);check(rims.geometry===rimGeo);check(rims.material===rimMat);
 const m=new THREE.Matrix4(),v=new THREE.Vector3();let maxDelta=0;
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++)for(let b=0;b<2;b++){const i=(row*cols+col)*2+b;let [x,y]=worldFromCell(row,col);rims.getMatrixAt(i,m);v.setFromMatrixPosition(m);maxDelta=Math.max(maxDelta,v.distanceTo(new THREE.Vector3(x,y,b?-mouthZ:mouthZ)));check(Math.abs(m.determinant()-1)<1e-12);check(maxDelta<1e-7);}
 const body=createMoldedTokenGeometry(slotRadius,k.TOKEN_THICKNESS,k.TOKEN_SIZE_BOOST),position=body.getAttribute('position');
 const token=new THREE.Group();const [cx,yy]=worldFromCell(Math.floor(rows/2),Math.floor(cols/2));
 const ray=new THREE.Raycaster(),direction=new THREE.Vector3(0,0,1),point=new THREE.Vector3();let beforeInside=0,afterInside=0,beforePhases=0,afterPhases=0,maxGapBefore=0,minRestGap=Infinity; let exactConfirmedPhases=0;
 // Sample actual token vertices across 180 timesteps. A point that is in the front/rear slab
 // and inside the double-sided exact extruded face has an odd number of +z crossings.
 function insideFace(p) {
   if(Math.abs(p.z)<k.BOARD_SLOT_GAP/2-1e-10 || Math.abs(p.z)>k.BOARD_SLOT_GAP/2+k.BOARD_FACE_THICKNESS+1e-10) return false;
   const face=p.z>0?faces.children[0]:faces.children[1];
   ray.set(p,direction);let prev=-1e9,count=0;
   for(const hit of ray.intersectObject(face,false)){if(hit.distance<1e-9||Math.abs(hit.distance-prev)<1e-8)continue;prev=hit.distance;count++}
   return count%2===1;
 }
 for(let p=0;p<180;p++){const phase=2*Math.PI*p/180;let localBefore=0,localAfter=0;
  for(const before of [true,false]){
   token.position.set(cx,yy+(before?Math.max(0,Math.sin(phase))*k.WIN_HIGHLIGHT_BOUNCE:0),0);
   token.rotation.set(Math.PI/2,0,before?Math.sin(phase)*.08:0);token.scale.setScalar(before?k.WIN_HIGHLIGHT_SCALE_BASE+Math.sin(phase)*k.WIN_HIGHLIGHT_SCALE_PULSE:1);token.updateMatrix();
   for(let i=0;i<position.count;i+=2){point.fromBufferAttribute(position,i).applyMatrix4(token.matrix);const beyondInner=Math.abs(point.z)>k.BOARD_SLOT_GAP/2+1e-9; const beyondLargestMouth=Math.hypot(point.x-cx,point.y-yy)>slotRadius*.96+k.BOARD_FACE_THICKNESS*.22+1e-6; const inside=beyondInner&&beyondLargestMouth&&Math.abs(point.z)<k.BOARD_SLOT_GAP/2+k.BOARD_FACE_THICKNESS; if(inside&&before&&localBefore===0){check(insideFace(point));exactConfirmedPhases++}
    if(before){if(inside)localBefore++;maxGapBefore=Math.max(maxGapBefore,Math.abs(point.z)-k.BOARD_SLOT_GAP/2)}
    else{if(inside)localAfter++;minRestGap=Math.min(minRestGap,k.BOARD_SLOT_GAP/2-Math.abs(point.z));}
   }
  }
  beforeInside+=localBefore;afterInside+=localAfter;if(localBefore)beforePhases++;if(localAfter)afterPhases++;check(localAfter===0);
 }
 check(beforeInside>0);check(afterInside===0);check(minRestGap>0);
 results.push({rows,cols,beforeDraws:rows*cols*2,afterDraws:1,triangles:rimGeo.index.count/3*rows*cols*2,maxTransformDelta:maxDelta,beforeInside,afterInside,beforePhases,afterPhases,exactConfirmedPhases,maxGapBefore,minRestGap,mmScale:760/k.TABLE_HEIGHT});
 rims.dispose();rimGeo.dispose();rimMat.dispose();geo.dispose();mat.dispose();body.dispose();
}
check(newSource.includes('const holeRims = createBoardHoleRims'));
check(newSource.includes('holeRims.dispose();'));
check(newSource.includes('token.scale.setScalar(1);\n        token.position.y = token.userData.baseY ?? token.position.y;\n        token.rotation.z = 0;'));
console.log(JSON.stringify({assertions,results},null,2));

const viewportResults=[];
for(const [rows,cols] of [[6,7],[7,8]])for(const [width,height] of [[393,873],[873,393]]){
 const w=(1.08+cols*.19)*k.BOARD_AND_CHIPS_SCALE*k.BOARD_VISUAL_SIZE_BOOST,h=(.92+rows*.2)*k.BOARD_AND_CHIPS_SCALE*k.BOARD_VISUAL_SIZE_BOOST;
 const ys=h/rows,xs=w/cols,cy=k.TABLE_HEIGHT+k.BOARD_TABLE_CLEARANCE+k.BOARD_VERTICAL_LIFT+h/2;
 const camera=new THREE.PerspectiveCamera(52,width/height,.015,200),radius=k.TABLE_RADIUS*1.04;
 camera.position.set(0,k.TABLE_HEIGHT+k.TABLE_RADIUS*.92,radius);camera.lookAt(0,cy+h*.14,0);
 camera.fov=Math.max(48,THREE.MathUtils.radToDeg(2*Math.atan((w*.65)/(Math.max(.1,camera.position.z)*Math.max(.2,width/height)))));camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 const hitPlane=new THREE.Mesh(new THREE.PlaneGeometry(w,h+ys*1.65), new THREE.MeshBasicMaterial({transparent:true,opacity:0}));
 const frameDepth=k.BOARD_SLOT_GAP+k.BOARD_FACE_THICKNESS*2+.08*k.BOARD_AND_CHIPS_SCALE;
 hitPlane.position.set(0,cy+ys*.28,frameDepth/2+.002);hitPlane.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),ndc=new THREE.Vector3(),mouth=k.BOARD_SLOT_GAP/2+k.BOARD_FACE_THICKNESS+.0012*k.BOARD_AND_CHIPS_SCALE;
 let hits=0, minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
   const [x,y]=[-w/2+(c+.5)*xs,cy+h/2-(r+.5)*ys];
   ndc.set(x,y,mouth).project(camera);
   minX=Math.min(minX,ndc.x); maxX=Math.max(maxX,ndc.x);minY=Math.min(minY,ndc.y);maxY=Math.max(maxY,ndc.y);
   // Original input hit-plane, original field-of-view and camera. No transform changes.
   ray.setFromCamera(ndc,camera);const hit=ray.intersectObject(hitPlane,false)[0];check(Boolean(hit));const localHit=hitPlane.worldToLocal(hit.point.clone());const picked=Math.min(cols-1,Math.max(0,Math.floor((localHit.x+w/2)/w*cols)));check(picked===c);hits++;
 }
 viewportResults.push({rows,cols,width,height,hits,minX,maxX,minY,maxY,fov:camera.fov});
 hitPlane.geometry.dispose();hitPlane.material.dispose();
}
console.log(JSON.stringify({viewportResults,assertions},null,2));

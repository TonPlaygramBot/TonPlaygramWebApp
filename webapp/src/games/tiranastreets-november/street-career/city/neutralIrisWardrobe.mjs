import * as T from 'three';
import {humanoidBones} from '../humanoidRig.mjs';

// Iris's exact recolored source still owns one unchanged 22-joint body skin.
// Add just one fitted sleeve-shell using the same bind matrix and skeleton;
// no new rig or copied animated character, no changes to the original joints.
function sleeves(body){
 const g=body.geometry, p=g.attributes.position,n=g.attributes.normal,w=g.attributes.skinWeight,j=g.attributes.skinIndex,ix=g.index;
 if(!p||!n||!w||!j||!ix||body.skeleton.bones.length!==22)return null;
 const arm=body.skeleton.bones.map(b=>/^(mixamorig)?(leftarm|leftforearm|lefthand|rightarm|rightforearm|righthand)$/.test(b.name.toLowerCase().replace(/[^a-z]/g,'')));
 const points=[],normals=[],weights=[],joints=[],colors=[],idx=[],map=new Map(),a=new T.Vector3(),normal=new T.Vector3();
 const isArm=i=>{
  const x=Math.abs(p.getX(i)),y=p.getY(i);
  if(y<1.015||y>1.465||x<.116+(1.45-y)*.17)return false;
  return (arm[j.getX(i)]?w.getX(i):0)+(arm[j.getY(i)]?w.getY(i):0)+(arm[j.getZ(i)]?w.getZ(i):0)+(arm[j.getW(i)]?w.getW(i):0)>.20;
 };
 function add(k){
  if(map.has(k))return map.get(k);
  a.fromBufferAttribute(p,k);normal.fromBufferAttribute(n,k).normalize();
  const y=a.y,t=T.MathUtils.smoothstep(1.457-y,0,.06),cuff=T.MathUtils.smoothstep(y,1.01,1.035);
  const thickness=.0045+.0065*t*cuff+.0018*Math.sin(y*49+a.z*32)*t*cuff;
  a.addScaledVector(normal,thickness);
  // Measured underarm seam clearance on this exact scan. Move only the two
  // small neighborhoods outward by less than 8 mm without deleting faces.
  const d=Math.min(a.distanceTo(new T.Vector3(-.1497833,1.3093834,-.0157979)),a.distanceTo(new T.Vector3(-.1523824,1.3111656,-.0598469)));
  a.x-=.0075*(1-T.MathUtils.smoothstep(d,0,.024));
  points.push(a.x,a.y,a.z);normals.push(normal.x,normal.y,normal.z);
  weights.push(w.getX(k),w.getY(k),w.getZ(k),w.getW(k));joints.push(j.getX(k),j.getY(k),j.getZ(k),j.getW(k));
  const shade=(.97+.026*Math.sin(y*38+a.x*8))*(y<1.032?.78:1);colors.push(shade,shade,shade);
  const id=map.size;map.set(k,id);return id;
 }
 for(let k=0;k<ix.count;k+=3){
  const a=ix.getX(k),b=ix.getX(k+1),c=ix.getX(k+2);
  if(isArm(a)&&isArm(b)&&isArm(c))idx.push(add(a),add(b),add(c));
 }
 if(!idx.length||idx.length>36000)return null;
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeBoundingSphere();
 const material=new T.MeshStandardMaterial({color:0xeb8db7,roughness:.86,metalness:0,vertexColors:true,side:T.DoubleSide});
 const o=new T.SkinnedMesh(geo,material);o.name='Fitted pink jacket sleeves';o.position.copy(body.position);o.quaternion.copy(body.quaternion);o.scale.copy(body.scale);o.bindMode=body.bindMode;
 body.parent.add(o);o.bind(body.skeleton,body.bindMatrix);o.frustumCulled=false;o.castShadow=false;o.receiveShadow=true;
 return o;
}
function wideClearVisor(model,head){
 const group=new T.Group();group.name='Upright clear wraparound sports visor';model.add(group);model.updateMatrixWorld(true);head.attach(group);
 const gasket=new T.MeshStandardMaterial({color:0x20262a,roughness:.72,metalness:0});
 const rimMat=new T.MeshStandardMaterial({color:0x33414a,roughness:.34,metalness:0});
 const clear=new T.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,metalness:.32,roughness:.10,clearcoat:.96,transparent:true,opacity:.48,depthWrite:false,side:T.DoubleSide});
 const bandMat=new T.MeshStandardMaterial({color:0x22282d,roughness:.68,metalness:0,side:T.DoubleSide});
 function mesh(name,geometry,material){const o=new T.Mesh(geometry,material);o.name=name;o.castShadow=false;o.receiveShadow=true;group.add(o);return o;}
 const cy=1.743,steps=84,rings=8;
 const curveZ=x=>.151-10*x*x;
 // A single continuous lens, broad upper edge and raised lower-center nose cutout.
 // The contour is deliberately upright, with a smooth brow and cheek edge.
 const outline=[[-.072,1.740],[-.069,1.757],[-.060,1.767],[-.035,1.770],[0,1.770],[.035,1.770],[.060,1.767],[.069,1.757],[.072,1.740],[.066,1.722],[.048,1.716],[.026,1.719],[.013,1.729],[0,1.735],[-.013,1.729],[-.026,1.719],[-.048,1.716],[-.066,1.722]];
 const loop=new T.CatmullRomCurve3(outline.map(([x,y])=>new T.Vector3(x,y,.162-5.2*x*x)),true,'centripetal');
 const edge=[],seal=[],pts=[],indices=[],colors=[];
 // Rear soft gasket surface stations in mm, measured on exact Iris source skin.
 const rearMm=[86.6,84.7,84.9,86.8,90.1,94.2,100.9,109.3,114.9,119.4,122.4,125.3,127.7,130.1,131.9,133.4,134.5,135.9,136.8,137.4,137.8,138.2,138.1,138.0,137.7,136.8,136.0,134.6,132.4,130.3,128.1,125.7,122.1,118.3,114.0,106.9,100.5,94.9,90.8,88.0,86.5,86.2,87.2,89.3,92.4,96.1,99.9,104.7,109.4,113.2,116.2,118.5,120.8,122.9,125.4,127.9,130.1,133.0,135.3,138.8,141.6,143.7,144.4,144.0,144.3,143.1,140.6,137.5,133.9,131.2,128.9,126.6,124.2,122.2,120.3,117.9,115.2,112.3,108.6,104.9,100.3,96.5,93.2,89.9];
 // Spectral coating sampled left-to-right from the approved multicolor visual:
 // violet-blue, cyan, green, amber, red and magenta. Alpha preserves eyes.
 const spectral=[0x8759e6,0x33adf8,0x09c9cc,0x2cbd59,0xe7d632,0xf47c2d,0xe63c67,0x9a49c7].map(c=>new T.Color(c));
 function visorColor(x,y){
  const t=T.MathUtils.clamp((x+.072)/.144+(y-cy)*.42,0,1)*(spectral.length-1);
  const i=Math.min(Math.floor(t),spectral.length-2);
  const c=spectral[i].clone().lerp(spectral[i+1],t-i);
  return c;
 }
 for(let k=0;k<steps;k++){const q=loop.getPointAt(k/steps);q.z=curveZ(q.x);edge.push(q);seal.push(q.clone().add(new T.Vector3(0,0,-.001)));}
 for(let i=0;i<=rings;i++)for(let k=0;k<steps;k++){
  const r=i/rings,e=edge[k],x=r*e.x,y=cy+(e.y-cy)*r,z=curveZ(x)+.0015*(1-r*r);pts.push(x,y,z);colors.push(...visorColor(x,y).toArray());
 }
 for(let i=0;i<rings;i++)for(let k=0;k<steps;k++){const j=(k+1)%steps,b=i*steps+k,c=i*steps+j,d=b+steps,e=c+steps;indices.push(b,c,d,c,e,d);}
 const lensGeo=new T.BufferGeometry();lensGeo.setAttribute('position',new T.Float32BufferAttribute(pts,3));lensGeo.setAttribute('color',new T.Float32BufferAttribute(colors,3));lensGeo.setIndex(indices);lensGeo.computeVertexNormals();
 const lens=mesh('Transparent continuous visor lens',lensGeo,clear);lens.renderOrder=2;
 mesh('Soft dark visor gasket',new T.TubeGeometry(new T.CatmullRomCurve3(seal,true,'centripetal'),100,.0027,8,true),gasket);
 mesh('Thin wraparound visor rim',new T.TubeGeometry(new T.CatmullRomCurve3(edge,true,'centripetal'),100,.00135,6,true),rimMat); 
 // Add the dark flexible skirt that closes the previous visible air gap.
 // The back pad is sized from the measured scan, not an intersecting rigid lens.
 const back=seal.map((q,k)=>new T.Vector3(q.x,q.y,rearMm[k]/1000));
 const skirtPos=[],skirtIdx=[];
 for(let k=0;k<steps;k++){
  const f=seal[k],r=back[k];skirtPos.push(f.x,f.y,f.z,r.x,r.y,r.z);
  const a=k*2,b=((k+1)%steps)*2;skirtIdx.push(a,a+1,b,a+1,b+1,b);
 }
 const skirtGeo=new T.BufferGeometry();skirtGeo.setAttribute('position',new T.Float32BufferAttribute(skirtPos,3));skirtGeo.setIndex(skirtIdx);skirtGeo.computeVertexNormals();
 gasket.side=T.DoubleSide;mesh('Face-fitted flexible visor gasket skirt',skirtGeo,gasket);
 mesh('Soft rear contact pad',new T.TubeGeometry(new T.CatmullRomCurve3(back,true,'centripetal'),100,.0013,6,true),gasket);

 // Curved exposed strap sections tuck behind the side hair. The obscured
 // rear portion is not rendered, avoiding hair/scalp intersections and float.
 for(const sign of [-1,1]){
  const path=[[.072,.0992],[.077,.096],[.082,.094],[.085,.092]];
  const curve=new T.CatmullRomCurve3(path.map(([x,z],i)=>new T.Vector3(sign*x,cy-.002+.002*Math.sin(i/(path.length-1)*Math.PI),z)),false,'centripetal');
  const bandPoints=[],bandIndices=[],segments=24;
  for(let i=0;i<=segments;i++){
   const t=i/segments,q=curve.getPointAt(t),half=.0033*(1-.30*T.MathUtils.smoothstep(t,.55,1));
   bandPoints.push(q.x,q.y-half,q.z,q.x,q.y+half,q.z);
   if(i<segments){const j=i*2;bandIndices.push(j,j+1,j+2,j+1,j+3,j+2);}
  }
  const band=new T.BufferGeometry();band.setAttribute('position',new T.Float32BufferAttribute(bandPoints,3));band.setIndex(bandIndices);band.computeVertexNormals();mesh('Tapered exposed visor strap',band,bandMat);
 }
 return group;
}
/** Render-only wardrobe, mounted after the verified source and before visible
 * neutral idle. No simulation state or behavior is introduced. */
export function mountNeutralIrisWardrobe(model,id){
 if(id!=='venue-guest-7')return null;
 const head=humanoidBones(model).get('head');let body;model.traverse(o=>{if(o.isSkinnedMesh)body=o;});
 if(!head||!body?.isSkinnedMesh)return null;
 const sleeve=sleeves(body);if(!sleeve)return null;
 const glasses=wideClearVisor(model,head);let disposed=false;
 return {sleeve,glasses,dispose(){
  if(disposed)return;disposed=true;
  sleeve.removeFromParent();sleeve.geometry.dispose();sleeve.material.dispose(); // shared skeleton belongs to original body
  const mats=new Set();glasses.traverse(o=>{if(o.isMesh){o.geometry.dispose();mats.add(o.material);}});for(const m of mats)m.dispose();
  glasses.removeFromParent();glasses.clear();
 }};
}

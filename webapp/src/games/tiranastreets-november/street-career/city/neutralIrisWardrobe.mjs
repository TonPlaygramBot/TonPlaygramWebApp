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
function swimmingGoggles(model,head){
 const group=new T.Group();group.name='Clear upright swimming goggles';model.add(group);model.updateMatrixWorld(true);head.attach(group);
 const gasket=new T.MeshStandardMaterial({color:0x4d6471,roughness:.61,metalness:0});
 const rimMat=new T.MeshStandardMaterial({color:0x99b6c3,roughness:.30,metalness:0});
 const clear=new T.MeshPhysicalMaterial({color:0xe1f3fb,metalness:0,roughness:.09,clearcoat:.85,transparent:true,opacity:.08,depthWrite:false,side:T.DoubleSide});
 const bandMat=new T.MeshStandardMaterial({color:0x647d8b,roughness:.57,metalness:0,side:T.DoubleSide});
 const adjusterMat=new T.MeshStandardMaterial({color:0x8899a2,roughness:.35,metalness:0});
 function mesh(name,geometry,material){const o=new T.Mesh(geometry,material);o.name=name;o.castShadow=false;o.receiveShadow=true;group.add(o);return o;}
 const cy=1.742,cent=.037,rx=.028,ry=.018,steps=48,rings=4;
 const curveZ=(x,r=1)=>.158-5.6*x*x+.002*(1-r*r);
 for(const sign of [-1,1]){
  const pts=[],indices=[],outer=[],seal=[];
  const shape=a=>{const c=Math.cos(a),q=Math.sin(a);return [Math.sign(c)*Math.pow(Math.abs(c),.86),Math.sign(q)*Math.pow(Math.abs(q),.92)];};
  function point(r,a){const [u,v]=shape(a),x=sign*cent+rx*r*u,y=cy+ry*r*v+.0025*sign*r*u;return new T.Vector3(x,y,curveZ(x,r));}
  for(let i=0;i<=rings;i++)for(let k=0;k<steps;k++){
   const q=point(i/rings,k/steps*Math.PI*2);pts.push(...q.toArray());if(i===rings){outer.push(q);seal.push(q.clone().add(new T.Vector3(0,0,-.0025)));}
  }
  for(let i=0;i<rings;i++)for(let k=0;k<steps;k++){const j=(k+1)%steps,b=i*steps+k,c=i*steps+j,d=b+steps,e=c+steps;indices.push(b,c,d,c,e,d);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(indices);geo.computeVertexNormals();
  const lens=mesh('Transparent swim lens',geo,clear);lens.renderOrder=2;
  mesh('Soft silicone eye gasket',new T.TubeGeometry(new T.CatmullRomCurve3(seal,true,'centripetal'),64,.0033,8,true),gasket);
  mesh('Clear lens rim',new T.TubeGeometry(new T.CatmullRomCurve3(outer,true,'centripetal'),64,.0016,6,true),rimMat);
  const x=sign*(cent+rx),hook=mesh('Strap adjuster',new T.BoxGeometry(.008,.010,.006),adjusterMat);
  hook.position.set(sign*.069,cy+.002,curveZ(x)+.001);
 }
 const bridge=[[-.009,cy+.002,.154],[0,cy+.005,.159],[.009,cy+.002,.154]].map(v=>new T.Vector3(...v));
 mesh('Adjustable narrow silicone bridge',new T.TubeGeometry(new T.CatmullRomCurve3(bridge,false,'centripetal'),16,.0022,7,false),gasket);
 // The source has thick curled hair. Route outside its measured head silhouette,
 // rather than straight through hair or as projecting eyewear temples.
 const path=[[-.069,.137],[-.083,.108],[-.120,.076],[-.148,.039],[-.160,-.018],[-.154,-.072],[-.130,-.117],[-.096,-.148],[-.050,-.170],[0,-.178],[.05,-.171],[.093,-.151],[.124,-.117],[.145,-.075],[.145,-.020],[.143,.039],[.118,.076],[.083,.108],[.069,.137]];
 const curve=new T.CatmullRomCurve3(path.map(([x,z],i)=>new T.Vector3(x,cy+.001+.003*Math.sin(i/(path.length-1)*Math.PI),z)),false,'centripetal');
 const bandPoints=[],indices=[],segments=112;
 for(let i=0;i<=segments;i++){
  const q=curve.getPointAt(i/segments);
  bandPoints.push(q.x,q.y-.0045,q.z,q.x,q.y+.0045,q.z);
  if(i<segments){const j=i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);}
 }
 const band=new T.BufferGeometry();band.setAttribute('position',new T.Float32BufferAttribute(bandPoints,3));band.setIndex(indices);band.computeVertexNormals();mesh('Continuous adjustable swim strap',band,bandMat);
 return group;
}
/** Render-only wardrobe, mounted after the verified source and before visible
 * neutral idle. No simulation state or behavior is introduced. */
export function mountNeutralIrisWardrobe(model,id){
 if(id!=='venue-guest-7')return null;
 const head=humanoidBones(model).get('head');let body;model.traverse(o=>{if(o.isSkinnedMesh)body=o;});
 if(!head||!body?.isSkinnedMesh)return null;
 const sleeve=sleeves(body);if(!sleeve)return null;
 const glasses=swimmingGoggles(model,head);let disposed=false;
 return {sleeve,glasses,dispose(){
  if(disposed)return;disposed=true;
  sleeve.removeFromParent();sleeve.geometry.dispose();sleeve.material.dispose(); // shared skeleton belongs to original body
  const mats=new Set();glasses.traverse(o=>{if(o.isMesh){o.geometry.dispose();mats.add(o.material);}});for(const m of mats)m.dispose();
  glasses.removeFromParent();glasses.clear();
 }};
}

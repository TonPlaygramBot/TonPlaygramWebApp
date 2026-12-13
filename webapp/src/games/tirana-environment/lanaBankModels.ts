import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// In local coordinates +Z faces the water and +X follows the river.
function metalwork(){
  const parts:T.BufferGeometry[]=[];
  function part(mesh:T.BufferGeometry,hex:number,x:number,y:number,z:number){
    const color=new T.Color(hex),count=mesh.getAttribute('position').count;
    const rgb=new T.BufferAttribute(new Float32Array(count*3),3);
    for(let i=0;i<count;i++)rgb.setXYZ(i,color.r,color.g,color.b);
    mesh.setAttribute('color',rgb);
    parts.push(mesh.translate(x,y,z));
  }
  function finish(){
    const result=mergeGeometries(parts);
    for(const p of parts)p.dispose();
    return result;
  }
  return {part,finish};
}

export function promenadeSeat(){
  const {part,finish}=metalwork(),steel=0x394746;
  // Tapered feet extend through the plinth so the base also sits on grass.
  part(new T.BoxGeometry(2.22,.28,.91),0x9b998b,0,.108,0);
  part(new T.BoxGeometry(2.24,.047,.93),0xbebaae,0,.24,0);
  const wood=[0x986244,0x8a5438,0x9f6d4d,0xae7652,0x9f6947];
  for(let i=0;i<5;i++)part(new T.BoxGeometry(1.87,.045,.084),wood[i],0,.701,(i-2)*.095);
  for(let i=0;i<3;i++)part(new T.BoxGeometry(1.87,.105,.041).rotateX(-.15),wood[i+2],0,.861+i*.122,-.234-i*.019);
  for(const s of [-1,1]){
    const x=s*.725;
    part(new T.BoxGeometry(.109,.052,.56),steel,x,.288,0);
    part(new T.BoxGeometry(.078,.062,.514),steel,x,.65,0);
    for(const side of [-1,1])part(new T.BoxGeometry(.063,.389,.058).rotateX(-side*.15),steel,x,.461,side*.184);
    part(new T.BoxGeometry(.062,.553,.044).rotateX(-.15),steel,x,.9,-.288);
    const arm=new T.CatmullRomCurve3([[x,.65,.197],[x,.865,.205],[x,.95,.14],[x,.95,-.208],[x,.94,-.285]].map(([a,b,c])=>new T.Vector3(a,b,c)));
    part(new T.TubeGeometry(arm,12,.021,6,false),steel,0,0,0);
    for(let i=0;i<3;i++)part(new T.CylinderGeometry(.012,.012,.009,6).rotateX(1.42),0xbcb9a8,x,.861+i*.122,-.211-i*.019);
  }
  return finish();
}

export function riverLantern(){
  const {part,finish}=metalwork();
  const lathe=(profile:number[][])=>new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),12);
  part(lathe([[.16,-.08],[.16,.26],[.19,.27],[.19,.32],[.14,.34],[.095,.65],
    [.095,.72],[.066,.76],[.049,3.95],[.12,4.02],[.17,4.055],[.17,4.094],[.12,4.11]]),0x354447,0,0,0);
  part(lathe([[0,4.455],[.36,4.455],[.37,4.49],[.23,4.53],[.108,4.61],[.04,4.64],[0,4.64]]),0x425155,0,0,0);
  for(let k=0;k<4;k++){
    const angle=k*Math.PI/2;
    part(new T.CylinderGeometry(.013,.015,.406,5).rotateX(.36).rotateY(angle),0x475356,
      .208*Math.sin(angle),4.275,.208*Math.cos(angle));
  }
  return finish();
}

// A bent blade, a branch and a leaf each have explicit faces. Avoid opacity
// sorting, extra images and a billboard horizon along the sloped riverbank.
export function bankPatch(shrub:boolean){
  const positions:number[]=[],colors:number[]=[];
  let seed=shrub?271:517;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const face=(a:T.Vector3,b:T.Vector3,c:T.Vector3,base:T.Color,shade=.68)=>{
    positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
    colors.push(base.r*shade,base.g*shade,base.b*shade,base.r,base.g,base.b,base.r,base.g,base.b);
  };
  const blade=(root:T.Vector3,yaw:number,reach:number,h:number,w:number,tint:T.Color)=>{
    const dx=Math.sin(yaw),dz=Math.cos(yaw);
    const end=root.clone().add(new T.Vector3(dx*reach,h,dz*reach));
    const mid=root.clone().lerp(end,.52);mid.y+=w*.53;
    const a=mid.clone().add(new T.Vector3(w*dz,-w*.23,-w*dx));
    const b=mid.clone().add(new T.Vector3(-w*dz,-w*.23,w*dx));
    face(root,a,end,tint);face(root,end,b,tint,.45);
  };
  // Footprint follows the 1.625 m drop of the upper 4.2 m bank.
  for(let k=0;k<(shrub?7:12);k++){
    const x=(random()-.5)*2.24,z=(random()-.5)*.81;
    const root=new T.Vector3(x,-z*1.625/4.2-.055,z);
    const height=shrub?.42+random()*.48:.16+random()*.27;
    for(let i=0;i<11;i++)blade(root,random()*6.283,.04+random()*.27,height*(.54+.42*random()),.012+random()*.017,
       new T.Color().setHSL(.158+random()*.074,.29+random()*.23,.105+random()*.118));
    if(!shrub)continue;
    for(let j=0;j<5;j++){
      const az=j*2.4+random()*.5;
      const tip=root.clone().add(new T.Vector3(Math.cos(az)*.24,height*(.7+.3*random()),Math.sin(az)*.21));
      face(root,tip,root.clone().add(new T.Vector3(.021,0,.016)),new T.Color(0x665c35));
      for(let i=0;i<11;i++){
        const pos=root.clone().lerp(tip,.33+.067*i);
        blade(pos,az+i*2.4,.13+random()*.119,.018+random()*.14,.05+random()*.056,
          new T.Color().setHSL(.198+random()*.065,.32+random()*.18,.064+.009*i+random()*.041));
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();return geometry;
}

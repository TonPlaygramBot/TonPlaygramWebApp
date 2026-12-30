import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {humanoidBones,normalizePlayableHuman,solveHumanoidLimb} from '../humanoidRig.mjs';
import {humanoidPalmPoint,solveHumanoidGrip} from '../humanoidHands.mjs';

import {styleBeard} from './MarchWardrobe';
import {venueMediaRoles} from './marchRoles.mjs';
export {venueMediaRoles};

type Point={x:number;y:number;z:number};
// Original blue-and-white supporter patch. No club artwork or photo texture.
function patch(media:boolean) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  ctx.beginPath();
  ctx.moveTo(8,7); ctx.lineTo(120,7); ctx.lineTo(115,89);
  ctx.quadraticCurveTo(109,109,64,124); ctx.quadraticCurveTo(19,109,13,89);
  ctx.closePath(); ctx.fillStyle='#f1f6fb'; ctx.fill(); ctx.clip();
  ctx.fillStyle='#0b5596';
  for(let x=19;x<120;x+=25)ctx.fillRect(x,48,13,76);
  ctx.fillStyle='#102342'; ctx.fillRect(8,11,112,37);
  ctx.textAlign='center';ctx.fillStyle='white';ctx.font='bold 24px sans-serif';
  ctx.fillText(media?'MEDIA':'TIRONA',64,38,105);
  ctx.beginPath(); ctx.arc(64,77,23,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#102342';ctx.lineWidth=4;ctx.stroke();
  ctx.fillStyle='#102342';ctx.font='bold 21px sans-serif';ctx.fillText(media?'TPG':'FC',64,84);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

// The bundled citizen top has three disconnected formal accessories.
// Use only its calibrated layout. Future outfits keep their source cut.
function streetJacket(original:T.BufferGeometry,padded:boolean) {
  const src=original.index;
  if (!src || original.attributes.position.count!==2251) return;
  const g=original.clone(),pos=g.attributes.position;
  const indices:number[]=[];
  for(let i=0;i<src.count;i+=3){
    const j=src.getX(i);
    // Omit the boutonnière, bow tie and their seam islands.
    if(j<86 || (j>=1888 && j<2123) || j>=2164)continue;
    indices.push(j,src.getX(i+1),src.getX(i+2));
  }
  g.setIndex(indices);
  const tint=new T.BufferAttribute(new Float32Array(pos.count*3),3);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const hem=y<1.045 ? 1.045+(y-1.045)*.16 : y;
    // Broaden the chest and waist, adding most of the depth in front.
    // Taper into the shoulders and keep the cuffs and neckline at bind size.
    const smooth=T.MathUtils.smoothstep;
    const body=padded ? (1-smooth(Math.abs(x),.165,.39))*(1-smooth(hem,1.40,1.595)) : 0;
    const abdomen=Math.exp(-((hem-1.16)**2)/.028);
    const rib=padded ? Math.cos(68*hem) : 0;
    const width=body*(.21+.145*abdomen-.019*rib);
    const depth=body*(.15+.12*abdomen+.23*abdomen*smooth(z,-.04,.13)-.022*rib);
    pos.setXYZ(i,x*(1+width),hem,z*(1+depth));
    const shade=(hem<1 || Math.abs(x)>.375 && y<1.13) ? .42 : .91-.08*rib;
    tint.setXYZ(i,shade,shade,shade);
  }
  g.setAttribute('color',tint);
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// Borrow only regular, already licensed city rigs. The appearance and
// props live on private bones. Never change a shared NPC texture or Turi.
export function fitCompanion(source:T.Object3D,index:number,handheld=true) {
  const role=venueMediaRoles[index], model=clone(source);
  const root=normalizePlayableHuman(model,role.height);
  root.name=role.name;
  const bones=humanoidBones(model), head=bones.get('head')!;
  const owned=new Set<T.Material>(), props=new Set<T.BufferGeometry>();
  const norest=index===1, media=index===2;
  const scalp=new T.Box3();
  if(norest) root.children[0].scale.multiply(new T.Vector3(1.18,1,1.26));
  root.updateMatrixWorld(true);
  model.traverse(node=>{
    if(!(node instanceof T.Mesh)||Array.isArray(node.material))return;
    if(norest && node instanceof T.SkinnedMesh && node.name.includes('Beard')){
      styleBeard(node,owned,props);
    }else if(node instanceof T.SkinnedMesh && node.name.includes('Wolf3D_Head')){
      // Tint the actual skin at the jaw and temples, with no separate
      // shell intersecting the ears, eyes or mouth as the head turns.
      const g=node.geometry.clone(),count=g.attributes.position.count;
      const tint=new T.BufferAttribute(new Float32Array(count*3),3);
      const pos=new T.Vector3(),smooth=T.MathUtils.smoothstep;
      for(let i=0;i<count;i++){
        node.getVertexPosition(i,pos).applyMatrix4(node.matrixWorld);
        const h=role.height-pos.y,w=Math.abs(pos.x);
        if(norest&&h<.075)scalp.expandByPoint(pos);
        const hairline=.038+.09*(1-smooth(pos.z,-.045,.06));
        const hair=1-smooth(h,hairline,hairline+.035);
        const jaw=norest?smooth(h+.48*w,.19,.211)*smooth(pos.z,-.072,.02):0;
        const c=1-.92*Math.max(hair,jaw);
        tint.setXYZ(i,c,c,c);
      }
      g.setAttribute('color',tint);node.geometry=g;props.add(g);
      node.material=node.material.clone();node.material.vertexColors=true;owned.add(node.material);
      if(norest)styleBeard(node,owned,props);
    }else if(node.name.includes('Outfit_Top')||node.name.includes('Outfit_Bottom')){
      node.material=node.material.clone();
      if(norest&&node.name.includes('Outfit_Bottom')){
        // Carry the added waist volume into the seat without scaling the boots.
        const g=node.geometry.clone(),p=g.attributes.position;
        for(let i=0;i<p.count;i++){
          const hips=T.MathUtils.smoothstep(p.getY(i),.55,1.04);
          p.setXYZ(i,p.getX(i)*(1+.19*hips),p.getY(i),p.getZ(i)*(1+.18*hips));
        }
        g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
        node.geometry=g;props.add(g);
      }
      if(node.name.includes('Outfit_Top')){
        const jacket=streetJacket(node.geometry,norest);
        if(jacket){
          node.geometry=jacket;props.add(jacket);
          node.material.vertexColors=true;
        }
      }
      node.material.color.set(node.name.includes('Bottom')?0x62728b:norest?0x165196:media?0x242d35:0x415d58);
      owned.add(node.material);
    }
  });
  root.updateMatrixWorld(true);
  // Fit in metres, then attach to the rig preserving that transform.
  function prop(parent:T.Object3D,name:string,g:T.BufferGeometry,m:T.Material,p:T.Vector3){
    const o=new T.Mesh(g,m);o.name=name;owned.add(m);props.add(g);
    o.position.copy(p);root.add(o);parent.attach(o);
    return o;
  }
  const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
  const dark=new T.MeshStandardMaterial({color:0x142134,roughness:.77});
  owned.add(dark);
  if(norest){
    // Fit both pieces to the same measured scalp and head bone, in both
    // the venue and the marching rig. The raised visor clears the eyes.
    const center=scalp.getCenter(new T.Vector3()),size=scalp.getSize(new T.Vector3());
    const rx=Math.max(.101,size.x*.55),rz=Math.max(.131,size.z*.55);
    const base=v(center.x,role.height-.071,center.z);
    const crown=new T.SphereGeometry(1,48,12,0,Math.PI*2,0,Math.PI/2);
    const pos=crown.attributes.position;
    const colors=new T.BufferAttribute(new Float32Array(pos.count*3),3);
    const navy=new T.Color(0x102440),blue=new T.Color(0x185399),stitch=new T.Color(0x4777ad);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const seam=(i%49)%8===0;
      const radius=1+.105*y+(seam?.009:0);
      pos.setXYZ(i,rx*x*radius,.091*y,rz*z*radius);
      const color=seam?stitch:z>Math.abs(x)*.56?blue:navy;
      colors.setXYZ(i,color.r,color.g,color.b);
    }
    crown.setAttribute('color',colors);crown.computeVertexNormals();
    // The embroidered T follows the front panel, with a button on top.
    const button=new T.SphereGeometry(.009,10,6).translate(0,.091,0);
    const bar=new T.BoxGeometry(.044,.008,.004).translate(0,.058,0);
    const stem=new T.BoxGeometry(.009,.035,.004).translate(0,.037,0);
    for(const piece of [button,bar,stem]){
      const vertices=piece.attributes.position;
      const tint=new T.BufferAttribute(new Float32Array(vertices.count*3),3);
      for(let i=0;i<vertices.count;i++){
        const x=vertices.getX(i),y=vertices.getY(i)/.091,r=1+.105*y;
        if(piece!==button)vertices.setZ(i,vertices.getZ(i)+.002+rz*Math.sqrt((1-y*y)*r*r-(x/rx)**2));
        const c=piece===button?navy:new T.Color(0xf6f8ff);
        tint.setXYZ(i,c.r,c.g,c.b);
      }
      piece.setAttribute('color',tint);piece.computeVertexNormals();
    }
    const panels=mergeGeometries([crown,button,bar,stem]);
    prop(head,'Baseball cap',panels,new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide}),base);
    const peak=new T.BoxGeometry(.202,.006,.117,24,1,6);
    const edge=peak.attributes.position;
    for(let i=0;i<edge.count;i++){
      const x=edge.getX(i)/.101,t=edge.getZ(i)/.117+.5;
      edge.setXYZ(i,.101*x*(1-.06*t*t),edge.getY(i)+.007-.017*x*x-.011*t,
        rz-.035+.117*t-.035*x*x-.009*t*x**6);
    }
    peak.computeVertexNormals();
    prop(head,'Peak',peak,dark,base);
  }
  const map=index?patch(media):undefined;
  if(map){
    const g=new T.PlaneGeometry(media ? .11:.207,media ? .11:.207);
    if(!media)g.rotateY(Math.PI);
    prop(bones.get('spine2')??bones.get('spine1')!,'Jacket badge',g,
      new T.MeshStandardMaterial({map,alphaTest:.45,roughness:.8}),
      v(0,role.height*.747,media ? .146:-.223));
  }
  // A playable character keeps the original bind pose for the player's
  // animation rig. Only a companion should carry a permanently fitted phone.
  if(handheld){
    solveHumanoidLimb(root,bones,'left',v(.29,role.height*.5,.09));
    solveHumanoidLimb(root,bones,'right',index?v(-.31,norest?1.12:1.19,.38):v(-.28,.94,.13));
  }
  if(index && handheld){
    const hand=bones.get('righthand')!;
    solveHumanoidGrip(root,bones,'right',v(-.31,norest?1.10:1.17,.4),v(0,.32,1),v(1,0,0),1);
    const grip=humanoidPalmPoint(bones,'right');
    const length=norest ? .59:.13,axis=v(.12,.79,.61).normalize();
    const shaft=new T.CylinderGeometry(.009,.014,length+.09,10);
    shaft.applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),axis));
    prop(hand,'Selfie stick',shaft,dark,grip.clone().addScaledVector(axis,(length-.09)/2));
    const phone=grip.clone().addScaledVector(axis,length);
    prop(hand,'Phone',new T.BoxGeometry(.083,.165,.015),dark,phone);
    prop(hand,'Display',new T.BoxGeometry(.073,.145,.003),new T.MeshBasicMaterial({color:0x527b93}),
      phone.clone().add(v(0,0,-.009)));
  }
  const rest=head.quaternion.clone();
  return {root,owned,props,update(time:number,calm:boolean){
    head.quaternion.copy(rest);
    if(!calm)head.rotateY(.072*Math.sin(time*.72+index*2.1));
  },dispose(){
    root.removeFromParent();
    model.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose();});
    map?.dispose();owned.forEach(m=>m.dispose());props.forEach(g=>g.dispose());
  }};
}

export class VenueMediaGroup {
  readonly group=new T.Group();
  private actors:(ReturnType<typeof fitCompanion>|undefined)[]=[];
  private failed=false;
  update(anchor:Point|null,time:number,calm:boolean,source:(id:number)=>T.Object3D|undefined,
    floor:(x:number,z:number)=>number|null,reserved?:ReadonlySet<string>) {
    this.group.visible=false;
    this.actors.forEach(a=>{if(a)a.root.visible=false;});
    if(!anchor||this.failed)return;
    const visiting=time%70>=44 && time%70<62;
    for(let i=0;i<(visiting?3:2);i++){
      const role=venueMediaRoles[i];
      if(reserved?.has(role.id))continue;
      const x=anchor.x+role.dx,z=anchor.z+role.dz;
      const y=floor(x,z);
      if(y===null||!Number.isFinite(y)||Math.abs(y-anchor.y)>.32){
        if(i<2)return;
        break;
      }
      if(!this.actors[i]){
        const original=source(role.citizen);
        if(!original){if(i<2)return;break;}
        try{
          const a=fitCompanion(original,i);
          this.actors[i]=a;this.group.add(a.root);
        }catch{this.failed=true;this.dispose();return;}
      }
      const a=this.actors[i]!;
      a.root.visible=true;
      a.root.position.set(x,y,z);a.root.rotation.y=role.yaw;
      a.update(time,calm);
    }
    this.group.visible=this.actors.some(a=>!!a?.root.visible);
  }
  dispose(){
    this.actors.forEach(a=>a?.dispose());
    this.actors.length=0;this.group.removeFromParent();
  }
}

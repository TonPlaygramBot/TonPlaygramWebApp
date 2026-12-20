import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Span = {x:number; z:number; yaw:number; length:number};
const width = 2.30;
const plate = {w:.52, h:.14, y:.792, z:.018};

// One welded section, centred on the street. Only the links reach the ends
// of the section, so adjacent frames don't share a post or overlap feet.
function steelwork() {
  const parts:T.BufferGeometry[] = [];
  const zinc = 0xb7c4ce, joint = 0x8695a2, shoe = 0x45525d;
  function add(g:T.BufferGeometry, colour:number) {
    const rgb = new T.Color(colour);
    const {position,normal} = g.attributes;
    const tint = new T.BufferAttribute(new Float32Array(position.count*3),3);
    for (let i=0;i<position.count;i++) {
      // Cooler, darker undersides and road grime around the sockets.
      const light = (.9+.1*normal.getY(i)) * (.7+.3*Math.min(1,position.getY(i)/.26));
      tint.setXYZ(i,rgb.r*light,rgb.g*light,rgb.b*light);
    }
    g.setAttribute('color',tint);
    g.deleteAttribute('uv');
    parts.push(g);
  }
  function tube(radius:number, length:number, sides=8) {
    return new T.CylinderGeometry(radius,radius,length,sides,1,true);
  }
  function block(x:number,y:number,z:number,w:number,h:number,d:number,colour:number) {
    add(new T.BoxGeometry(w,h,d).translate(x,y,z),colour);
  }

  // Quarter bends meet the straight sections tangentially.
  const rail = .022, bend = .09, post = 1.08, top = 1.1-rail, bottom = .19;
  for (const y of [bottom,top])
    add(tube(rail,2*(post-bend)).rotateZ(Math.PI/2).translate(0,y,0),zinc);
  for (const side of [-1,1]) {
    const x = side*post;
    add(tube(rail,top-bottom-2*bend).translate(x,(top+bottom)/2,0),zinc);
    for (const up of [-1,1]) {
      const y = up===1 ? top-bend : bottom+bend;
      const angle = Math.atan2(up,side)-Math.PI/4;
      add(new T.TorusGeometry(bend,rail,8,4,Math.PI/2)
        .rotateZ(angle).translate(side*(post-bend),y,0),zinc);
    }

    // Two mating lugs per joint with the downward pin on the right.
    for (const y of [.35,.87]) {
      block(side*1.115,y,0,.07,.038,.04,joint);
      if (side===1)
        add(new T.CylinderGeometry(.013,.013,.101,6).translate(1.136,y-.014,0),zinc);
    }
    // Short reflective sleeves on the handrail.
    for (const off of [-.043,.043])
      add(tube(.023,.05).rotateZ(Math.PI/2).translate(side*.85+off,top,0),0xf1f4ef);
    add(tube(.023,.036).rotateZ(Math.PI/2).translate(side*.85,top,0),0x26599a);

    const foot = side*.945;
    block(foot,.016,0,.084,.026,.60,joint);
    for (const end of [-1,1]) {
      block(foot,.017,end*.30,.09,.034,.04,shoe);
      add(tube(.012,.24,6).rotateX(-end*Math.PI/4).translate(foot,.105,end*.085),joint);
    }
    add(new T.CylinderGeometry(.03,.035,.057,8).translate(foot,.052,0),joint);
    add(tube(.019,bottom-.06).translate(foot,(bottom+.06)/2,0),zinc);
  }
  for (let i=-7;i<=7;i++)
    add(tube(.0105,top-bottom,6).translate(i*.135,(top+bottom)/2,0),0xabb9c3);
  block(0,plate.y,0,plate.w+.008,plate.h+.008,2*plate.z-.002,joint);

  const frame = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return frame;
}

function lettering(count:number) {
  const canvas = document.createElement('canvas');
  canvas.width=512;
  canvas.height=128;
  const c=canvas.getContext('2d')!;
  c.fillStyle='#122d50';
  c.fillRect(0,0,512,128);
  c.fillStyle='#f4f7fa';
  c.font='900 96px sans-serif';
  c.textAlign='center';
  c.fillText('POLICIA',256,99,400);
  for (const x of [18,494]) {
    c.fillStyle='#071a2e';
    c.fillRect(x-6,58,12,13);
    c.fillStyle='#bfccd5';
    c.fillRect(x-5,58,10,10);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  // Separate outward-facing prints keep the lettering readable on both sides.
  const front=new T.PlaneGeometry(plate.w,plate.h).translate(0,plate.y,plate.z);
  const back=front.clone().rotateY(Math.PI);
  const faces=mergeGeometries([front,back])!;
  front.dispose();
  back.dispose();
  return new T.InstancedMesh(faces,new T.MeshLambertMaterial({map,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),count);
}

export function createStreetRails(spans:readonly Span[]) {
  const group=new T.Group();
  group.name='Street · police barriers';
  const sections=(length:number)=>length>0 && Number.isFinite(length) ? Math.max(1,Math.round(length/width)) : 0;
  const total=spans.reduce((n,span)=>n+sections(span.length),0);
  if (!total) return {group,dispose(){ group.removeFromParent(); }};

  const frames=new T.InstancedMesh(steelwork(),new T.MeshPhongMaterial({
    vertexColors:true, specular:0x727d89, shininess:31
  }),total);
  frames.name='Galvanized rails';
  frames.castShadow=frames.receiveShadow=true;
  const signs=lettering(total);
  signs.name='POLICIA plates';
  group.add(frames,signs);

  const pose=new T.Matrix4(), scale=new T.Vector3(1,1,1);
  let index=0;
  for (const {x,z,yaw,length} of spans) {
    const n=sections(length);
    if (!n) continue;
    const pitch=length/n, dx=Math.cos(yaw), dz=-Math.sin(yaw);
    scale.x=pitch/width;
    pose.makeRotationY(yaw).scale(scale);
    for (let i=0;i<n;i++) {
      const offset=(i+.5)*pitch-length/2;
      pose.setPosition(x+dx*offset,0,z+dz*offset);
      frames.setMatrixAt(index,pose);
      signs.setMatrixAt(index,pose);
      index++;
    }
  }

  let disposed=false;
  return {group,dispose(){
    if (disposed) return;
    disposed=true;
    group.removeFromParent();
    signs.material.map?.dispose();
    for (const batch of [frames,signs]) {
      batch.dispose();
      batch.geometry.dispose();
      batch.material.dispose();
    }
    group.clear();
  }};
}

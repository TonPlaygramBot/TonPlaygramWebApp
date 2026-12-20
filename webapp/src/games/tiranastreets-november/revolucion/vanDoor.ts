import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vanDoorway as bay, type GlassContact } from './parkedVan.mjs';

const front = bay.z-bay.width/2-.046, rear = bay.z+bay.width/2+.046;
const sill = bay.floor-.038, top = bay.header+.048;
const skin = -.79, aisle = .821;
const opening = new T.Box3(new T.Vector3(-2,sill,front),new T.Vector3(aisle,top,rear));

// The Sprinter is batched by material, not by moving part. Split triangles
// once in the centred van frame. Keep the original UVs (including its crest),
// smooth normals and materials. All frame/door pairs share their attributes.
function cut(mesh:T.Mesh, local:T.Matrix4, frame:T.Group, door:T.Group) {
  const src=mesh.geometry;
  if (!src.index || !src.attributes.normal || !src.attributes.uv) return false;
  if (!src.boundingBox) src.computeBoundingBox();
  if (!src.boundingBox!.clone().applyMatrix4(local).intersectsBox(opening)) return false;
  const p=src.attributes.position.clone().applyMatrix4(local);
  // Bits 0–4 mark geometry outside the door opening. Bit 5 separates
  // the sliding exterior skin from the aisle behind it.
  const flags=new Uint8Array(p.count);
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    flags[i]=(z<front ? 1 : z>rear ? 2 : 0) | (y<sill ? 4 : y>top ? 8 : 0)
      | (x>aisle ? 16 : 0) | (x>skin ? 32 : 0);
  }
  const idx=src.index.array;
  const fixed:number[] = [], sliding:number[] = [];
  const planes = [[2,front,1],[2,rear,-1],[1,sill,1],[1,top,-1],[0,aisle,-1],[0,skin,-1]];
  const vertex = () => {
    const n=src.attributes.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(local));
    return [Array.from(p.array),Array.from(n.array),Array.from(src.attributes.uv.array)];
  };
  let data: ReturnType<typeof vertex>|undefined;
  function triangles(poly:number[],out:number[]) {
    for (let j=2;j<poly.length;j++) out.push(poly[0],poly[j-1],poly[j]);
  }
  for (let i=0;i<idx.length;i+=3) {
    const a=idx[i], b=idx[i+1], c=idx[i+2];
    if (flags[a]&flags[b]&flags[c]&31) { fixed.push(a,b,c); continue; }
    const mask=flags[a]|flags[b]|flags[c];
    if (!mask) { sliding.push(a,b,c); continue; }
    if (mask===32) continue;
    const attributes=data??=vertex();
    let poly=[a,b,c];
    for (let j=0;j<planes.length && poly.length;j++) {
      if (!(mask & (1<<j))) continue;
      const [axis,limit,sign]=planes[j];
      const inside:number[]=[], outside:number[]=[];
      let prev=poly[poly.length-1];
      let d=(attributes[0][prev*3+axis]-limit)*sign;
      for (const v of poly) {
        const e=(attributes[0][v*3+axis]-limit)*sign;
        if (d*e<0) {
          const k=attributes[0].length/3, t=d/(d-e);
          for (let m=0;m<3;m++) {
            const values=attributes[m], stride=m===2?2:3;
            for (let q=0;q<stride;q++) values.push(T.MathUtils.lerp(values[prev*stride+q],values[v*stride+q],t));
          }
          inside.push(k); outside.push(k);
        }
        if (e>=0) inside.push(v);
        if (e<=0) outside.push(v);
        d=e; prev=v;
      }
      // Drop upholstery inside the walkway, keeping seats on the far side.
      if (j<5) triangles(outside,fixed);
      poly=inside;
    }
    triangles(poly,sliding);
  }
  if (!data && !sliding.length && fixed.length===idx.length) return false;
  const [positions,normals,uv]=(data??vertex()).map((a,i)=>new T.Float32BufferAttribute(a,i===2?2:3));
  function piece(group:T.Group,index:number[]) {
    if (!index.length) return;
    const geometry=new T.BufferGeometry().setIndex(index);
    geometry.setAttribute('position',positions);
    geometry.setAttribute('normal',normals);
    geometry.setAttribute('uv',uv);
    const part=new T.Mesh(geometry,mesh.material);
    part.castShadow=mesh.castShadow;
    part.receiveShadow=mesh.receiveShadow;
    group.add(part);
  }
  piece(frame,fixed);
  piece(door,sliding);
  return true;
}

type Triple=[number,number,number];

function finishDoor(frame:T.Group,door:T.Group) {
  const trim = new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.18});
  const parts:T.BufferGeometry[]=[];
  function box(tint:number, at:Triple, size:Triple, radius=0) {
    const shape=radius ? new RoundedBoxGeometry(...size,1,radius) : new T.BoxGeometry(...size).toNonIndexed();
    shape.translate(...at);
    const colour=new T.Color(tint), n=shape.attributes.position.count;
    const rgb=new T.BufferAttribute(new Float32Array(3*n),3);
    for (let i=0;i<n;i++) rgb.setXYZ(i,colour.r,colour.g,colour.b);
    parts.push(shape.setAttribute('color',rgb));
  }
  function join(parent:T.Group,name:string) {
    const mesh=new T.Mesh(mergeGeometries(parts)!,trim);
    for (const shape of parts) shape.dispose();
    parts.length=0;
    mesh.receiveShadow=mesh.castShadow=true;
    mesh.name=name;
    parent.add(mesh);
    return mesh;
  }
  const dark=0x11161b, steel=0x626f78, edge=0xa5afb4, paint=0x1c3253, rubber=0x1a1e21;
  const height=top-sill, width=rear-front, mid=(top+sill)/2;
  // Rubber returns, recessed vestibule and a ribbed non-slip floor.
  box(dark,[-.061,bay.floor-.046,bay.z],[1.776,.091,width]);
  box(dark,[0,bay.header+.035,bay.z],[1.674,.07,width]);
  box(0x71808b,[.448,2.174,bay.z],[.061,.067,.584]);
  box(0xeaf2de,[.412,2.174,bay.z],[.016,.043,.542]);
  for (const end of [front,rear]) {
    box(0x242c32,[.05,mid,end],[1.591,height,.061]);
    const sign=end===front?1:-1;
    for (const h of [.662,1.356,1.989]) {
      box(0x353e46,[.05,h,end+sign*.034],[1.542,.039,.024]);
    }
    box(dark,[.022,1.724,end+sign*.033],[.901,.409,.024],.011);
    box(0x192128,[.022,1.724,end+sign*.044],[.846,.36,.013]);
    box(dark,[-.81,mid,end],[.16,height,.081]);
    box(steel,[-.894,mid,end],[.013,height,.021]);
  }
  for (let i=-8;i<=8;i++) box(0x343a3d,[-.072,bay.floor+.005,bay.z+i*.074],[1.702,.012,.031]);
  box(rubber,[-.903,bay.floor-.042,bay.z],[.15,.081,width]);
  box(edge,[-.952,bay.floor,bay.z],[.069,.017,width]);
  box(steel,[-.903,bay.header+.023,bay.z],[.14,.048,width]);
  box(rubber,[-.951,mid,front],[.055,height,.063]);
  // Vertical hand grip just behind the forward post.
  box(0xd6a54e,[-.772,1.305,front+.077],[.032,.713,.032]);
  for (const h of [.952,1.652]) box(steel,[-.793,h,front+.047],[.079,.054,.093]);
  box(0x232931,[.806,mid,bay.z],[.058,height,width]);
  box(0x0c1014,[.777,1.769,bay.z],[.011,.732,1.297]);
  box(0x172128,[.768,1.769,bay.z],[.015,.682,1.216]);
  box(rubber,[.754,1.769,bay.z],[.024,.71,.046]);
  for (const z of [bay.z-.34,bay.z+.34]) {
    box(0x191f25,[.683,1.197,z],[.148,.766,.532],.064);
    box(0x333d42,[.603,1.198,z],[.054,.643,.368],.026);
    for (const h of [1.045,1.212,1.377]) box(0x23292d,[.575,h,z],[.008,.013,.35]);
    for (const offset of [-.074,.074]) box(steel,[.658,1.602,z+offset],[.018,.097,.013]);
    box(0x22292f,[.646,1.739,z],[.16,.214,.353],.048);
    box(0x272e32,[.534,.815,z],[.464,.138,.531],.054);
    box(0x151a20,[.527,.586,z],[.218,.391,.327]);
    box(0x343d43,[.51,.47,z],[.293,.052,.382]);
    box(dark,[.526,.872,z+.227],[.064,.142,.061]);
    box(0xa14e44,[.525,.945,z+.227],[.059,.024,.058]);
  }
  join(frame,'FNSH · vestibule');
  box(dark,[skin+.021,mid,bay.z],[.047,height,width]);
  for (const end of [front,rear]) box(paint,[-.865,mid,end],[.155,height,.03]);
  box(paint,[-.867,sill+.016,bay.z],[.127,.043,width]);
  box(dark,[-1.001,.869,front+.223],[.044,.071,.241],.016);
  box(steel,[-1.032,.878,front+.223],[.037,.031,.209]);
  join(door,'FNSH · door lining');
  box(steel,[bay.stepX,bay.stepY-.045,bay.z],[.463,.084,1.15]);
  box(rubber,[bay.stepX,bay.stepY-.011,bay.z],[.449,.025,1.113]);
  for (let i=-3;i<=3;i++) box(0x42484a,[bay.stepX+i*.052,bay.stepY+.003,bay.z],[.022,.007,1.087]);
  box(0xecad3b,[bay.stepX-.229,bay.stepY-.018,bay.z],[.017,.033,1.144]);
  for (const z of [bay.z-.434,bay.z+.434]) {
    box(dark,[bay.stepX+.195,.095,z],[.64,.064,.08]);
    box(dark,[bay.x+.012,.189,z],[.091,.234,.08]);
  }
  return join(frame,'FNSH · boarding step');
}

export function createVanDoor(root:T.Group,model:T.Group) {
  const frame=new T.Group(), door=new T.Group();
  frame.name='FNSH · access';
  door.name='FNSH · sliding door';
  const original:T.Mesh[]=[];
  model.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert();
  model.traverse(node=>{
    if (node instanceof T.Mesh && cut(node,inv.clone().multiply(node.matrixWorld),frame,door)) original.push(node);
  });
  const step=finishDoor(frame,door);
  const chipOrigins=new WeakMap<GlassContact,T.Vector3>();
  frame.add(door);
  frame.visible=false;
  root.add(frame);
  return function update(amount:number, glass?:T.Group, hits?:readonly GlassContact[]) {
    const open=T.MathUtils.clamp(amount,0,1);
    frame.visible=open>0;
    for (const part of original) part.visible=!frame.visible;
    // First lift clear of the body, then travel along the outside rail.
    const out=T.MathUtils.smoothstep(open,0,.22);
    door.position.set(-.252*out,0,(rear-front+.107)*T.MathUtils.smoothstep(open,.12,1));
    step.position.x=.531*(1-T.MathUtils.smoothstep(open,.13,.64));
    glass?.children.forEach((patch,i)=>{
      const hit=hits?.[i];
      const flank=hit?.flank && hit.x<0;
      const moving=flank && hit.z>=front && hit.z<=rear;
      if (moving) patch.position.copy(door.position);
      else patch.position.set(0,0,0);
      // The GLB bakes this entire side window into one pane. Trim the
      // fracture at the physical cut so it never floats in the doorway.
      const bounds=patch.userData.paneBounds as T.Vector2|undefined;
      if (flank && open>0) bounds?.set(moving ? front : hit.z>rear ? rear : -100,
        moving ? rear : hit.z<front ? front : 100);
      else bounds?.set(-100,100);
      // Glass which has detached keeps its launch point, even while the
      // damaged panel is sliding or its contact has moved to a new slot.
      const chips=patch.children[0];
      if (hit && chips?.visible) {
        let origin=chipOrigins.get(hit);
        if (!origin) chipOrigins.set(hit,origin=patch.position.clone());
        chips.position.copy(origin).sub(patch.position);
      } else if (chips) chips.position.set(0,0,0);
    });
  };
}

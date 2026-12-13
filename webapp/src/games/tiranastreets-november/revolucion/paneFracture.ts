import * as T from 'three';
import {crackLimit, type GlassContact} from './parkedVan.mjs';

// A single transparent stamp. The outer texels stay empty even with clamp
// sampling, so a fissure never repeats across a large window.
function stamp(seed:number) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d')!;
  let state=seed+29;
  const random=()=> (state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296;
  ctx.lineJoin=ctx.lineCap='round';
  const rays=Array.from({length:17},(_,i)=>(i+random()*.66)*Math.PI*2/17);
  let previous=rays.map(()=>[128,128]);
  for (let j=0;j<6;j++) {
    const next=rays.map(a=>{
      const r=(5+j*j*4)*(random()*.32+.74);
      const t=a+.15*(random()-.5);
      return [128+Math.cos(t)*r,128+Math.sin(t)*r];
    });
    next.forEach(([x,y],i)=>{
      const k=(i+1)%next.length;
      ctx.beginPath();
      ctx.moveTo(previous[i][0],previous[i][1]);
      ctx.lineTo(x,y);
      if (random()>j*.16) ctx.lineTo(next[k][0],next[k][1]);
      ctx.lineWidth=j<2 ? 2.6 : .85+random()*.88;
      ctx.strokeStyle=random()>.34?'#f3fbffeb':'#a7d9ffad';
      ctx.stroke();
      if (j>3) return;
      ctx.lineTo(previous[k][0],previous[k][1]);
      ctx.fillStyle=j===0?'#081021':random()>.5?'#d2f5ff48':'#02253f45';
      ctx.fill();
    });
    previous=next;
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  map.center.set(.5,.5);
  return map;
}

// Weld coincident UV seams to find the original disconnected panes in
// the GLB. A neighbouring pane may be coplanar and just millimetres away.
function paneGroups(geometry:T.BufferGeometry) {
  const positions=geometry.attributes.position;
  const components=Uint32Array.from({length:positions.count},(_,i)=>i);
  function parent(i:number) {
    while (components[i]!==i) i=components[i]=components[components[i]];
    return i;
  }
  const seams=new Map<string,number>();
  for (let i=0;i<positions.count;i++) {
    const key=positions.getX(i).toFixed(4)+'/'+positions.getY(i).toFixed(4)+'/'+positions.getZ(i).toFixed(4);
    const prev=seams.get(key);
    if (prev==null) seams.set(key,i);
    else components[i]=prev;
  }
  const index=geometry.index?.array ?? Uint32Array.from({length:positions.count},(_,i)=>i);
  for(let i=0;i<index.length;i+=3) {
    const p=parent(index[i]);
    components[parent(index[i+1])]=p;
    components[parent(index[i+2])]=p;
  }
  for(let i=0;i<components.length;i++) components[i]=parent(i);
  return {positions,index,components};
}

const flecks=11;
function chips() {
  const vertices=new T.BufferAttribute(new Float32Array(flecks*9),3).setUsage(T.DynamicDrawUsage);
  const mesh=new T.Mesh(new T.BufferGeometry().setAttribute('position',vertices),
    new T.MeshBasicMaterial({color:0xcbf1ff,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false}));
  mesh.frustumCulled=false;
  mesh.name='Glass · falling chips';
  mesh.renderOrder=2;
  return mesh;
}

export function paneFractures(surface:T.BufferGeometry, label:string) {
  const {positions,index,components}=paneGroups(surface);
  const group=new T.Group();
  group.name=label+' · contact marks';
  function makePatch(slot:number) {
    const map=stamp(slot);
    const uv=new T.BufferAttribute(new Float32Array(positions.count*2),2);
    const faces=new T.BufferAttribute(positions.count>65535?new Uint32Array(index.length):new Uint16Array(index.length),1)
      .setUsage(T.DynamicDrawUsage);
    const geometry=new T.BufferGeometry().setAttribute('position',positions).setAttribute('uv',uv).setIndex(faces);
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
      toneMapped:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-1}));
    mesh.name=label;
    mesh.renderOrder=1;
    group.add(mesh);
    const fragments=chips();
    mesh.add(fragments);
    const hit=new T.Vector3(),normal=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
    const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),point=new T.Vector3();
    let last:GlassContact|undefined, matched=false;

    // Project an already resolved contact inward onto the same visible
    // surface. Never jump across an empty door post to the opposite window.
    function place(h:GlassContact) {
      const side=h.flank?Math.sign(h.x):Math.sign(h.z);
      const ray=new T.Ray(new T.Vector3(h.x,h.y,h.z),new T.Vector3(h.flank?-side:0,0,h.flank?0:-side));
      ray.origin.addScaledVector(ray.direction,-.21);
      let nearest=Infinity, pane=-1;
      for(let i=0;i<index.length;i+=3) {
        a.fromBufferAttribute(positions,index[i]);
        b.fromBufferAttribute(positions,index[i+1]);
        c.fromBufferAttribute(positions,index[i+2]);
        if (!ray.intersectTriangle(a,b,c,false,point)) continue;
        const depth=ray.origin.distanceTo(point);
        if (depth>=nearest || (h.flank?point.x:point.z)*side<=0) continue;
        nearest=depth;
        pane=components[index[i]];
        hit.copy(point);
        T.Triangle.getNormal(a,b,c,normal);
      }
      if (pane<0) return false;
      if(normal.dot(ray.direction)>0) normal.negate();
      u.set(normal.z,0,-normal.x).normalize();
      v.crossVectors(normal,u).normalize();
      let count=0;
      for(let i=0;i<index.length;i+=3) if (components[index[i]]===pane) {
        for(let j=0;j<3;j++) faces.setX(count++,index[i+j]);
      }
      geometry.setDrawRange(0,count);
      faces.needsUpdate=true;
      for(let i=0;i<positions.count;i++) if (components[i]===pane) {
        point.fromBufferAttribute(positions,i).sub(hit);
        uv.setXY(i,.5+point.dot(u)/.43,.5+point.dot(v)/.43);
      }
      uv.needsUpdate=true;
      return true;
    }

    function update(h:GlassContact|undefined,time:number,calm:boolean) {
      if (h && h!==last) matched=place(h);
      last=h;
      mesh.visible=!!h && matched && time>=h.at;
      fragments.visible=false;
      if (!mesh.visible || !h) return;
      const t=calm?1:time-h.at;
      const open=T.MathUtils.smoothstep(t,0,.16);
      map.repeat.setScalar(1/(.2+.8*open));
      mesh.material.opacity=.96-.11*open;
      if (t>=.57 || t<=0) return;
      fragments.visible=true;
      fragments.material.opacity=.84*(1-T.MathUtils.smoothstep(t,.22,.57));
      const pos=fragments.geometry.attributes.position;
      for (let i=0;i<flecks;i++) {
        const ang=i*2.4+t*(8+i);
        const radius=.009+.003*(i%5);
        point.copy(hit).addScaledVector(normal,.012+t*(.18+.07*(i%4))).addScaledVector(u,t*Math.sin(5*i)*.52);
        point.y+=t*(.57*Math.cos(i*3.7)+.18-3.33*t);
        for(let j=0;j<3;j++) {
          const theta=ang+2.094*j;
          a.copy(point).addScaledVector(u,radius*Math.cos(theta)).addScaledVector(v,radius*1.7*Math.sin(theta));
          pos.setXYZ(i*3+j,a.x,a.y,a.z);
        }
      }
      pos.needsUpdate=true;
    }
    return {update,dispose(){
      geometry.dispose(); mesh.material.dispose(); map.dispose();
      fragments.geometry.dispose(); fragments.material.dispose();
    }};
  }
  const patches:ReturnType<typeof makePatch>[]=[];
  surface.computeBoundingBox();
  const box=surface.boundingBox!;
  // Scripted, empty patrol hatchbacks have a timed scene cue and no
  // contact coordinates. Give each one a single mark on the front pane.
  const staged={x:box.getCenter(new T.Vector3()).x+.21,y:T.MathUtils.lerp(box.min.y,box.max.y,.76),z:box.min.z,flank:false,at:0};
  return {group,staged,update(hits:readonly GlassContact[],time:number,calm:boolean) {
    group.updateWorldMatrix(true,false);
    for (let i=patches.length;i<Math.min(crackLimit,hits.length);i++) patches.push(makePatch(i));
    for (let i=0;i<patches.length;i++) patches[i].update(hits[i],time,calm);
  },dispose(){
    group.removeFromParent();
    for(const patch of patches)patch.dispose();
    surface.dispose();
  }};
}

export function modelFractures(car:T.Group,name:string,label:string) {
  const pane=car.getObjectByName(name);
  if (!(pane instanceof T.Mesh)) return;
  pane.updateWorldMatrix(true,false);
  const local=pane.matrixWorld.clone();
  if (car.parent) local.premultiply(car.parent.matrixWorld.clone().invert());
  return paneFractures(pane.geometry.clone().applyMatrix4(local),label);
}

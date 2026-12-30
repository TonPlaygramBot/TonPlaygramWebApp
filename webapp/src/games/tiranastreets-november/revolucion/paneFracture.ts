import * as T from 'three';
import {crackLimit, type GlassContact} from './parkedVan.mjs';

// The fracture grows along fixed lines. Matching contacts paint the same
// pattern even if an older mark falls out of the three-slot replay buffer.
const diameter=.69;
function stamp() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function paintCrack(map:T.CanvasTexture,h:GlassContact) {
  const canvas=map.image as HTMLCanvasElement;
  canvas.width=512; // clear the old slot, including the transparent margin
  const ctx=canvas.getContext('2d')!;
  drawPaneCrack(ctx,Math.round(h.x*2267+h.y*4103+h.z*6029+h.at*911));
  map.needsUpdate=true;
}

// The caller maps this 512-unit stamp to the UVs of its own curved pane.
export function drawPaneCrack(ctx:CanvasRenderingContext2D,state:number) {
  const random=()=> (state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296;
  ctx.lineJoin=ctx.lineCap='round';
  type Point=[number,number];
  const origin:Point=[256,256];
  function segment(a:Point,b:Point,w:number,colour:string,offset=0) {
    ctx.beginPath();
    ctx.moveTo(a[0]+offset,a[1]+offset);
    ctx.lineTo(b[0]+offset,b[1]+offset);
    ctx.lineWidth=w;
    ctx.strokeStyle=colour;
    ctx.stroke();
  }
  function facet(a:Point,b:Point,c:Point,colour:string) {
    ctx.beginPath();
    ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c);
    ctx.fillStyle=colour;
    ctx.fill();
  }
  // The two lips of a fissure catch different amounts of light. Longer
  // radial cracks kink, branch and taper into the undamaged glass.
  function fissure(a:Point,b:Point,w:number) {
    const x=b[0]-a[0], y=b[1]-a[1], bend=(random()-.5)*.19;
    const p:Point=[a[0]+x*.47-y*bend,a[1]+y*.47+x*bend];
    segment(a,b,w*2.1,'#020b15a4',.94);
    segment(a,p,w,random()<.4?'#a1d1e6ca':'#edfcfff4');
    segment(p,b,w*.87,random()<.45?'#b0def0bf':'#e9faffee');
    if (w>1.65) segment(a,p,w*.52,'#b9dcf793',-1.4);
  }
  const rays:Point[][]=[];
  const count=23;
  const turn=random()*Math.PI;
  for (let i=0;i<count;i++) {
    let angle=turn+(i+.74*random())*Math.PI*2/count;
    const line=[origin];
    const length= i%4===0 ? 12 : 6+Math.floor(7*random());
    for (let j=1;j<=length;j++) {
      const r=(2.4+j*j*1.47)*(.89+random()*.21);
      angle+=.129*(random()-.5);
      line.push([256+r*Math.cos(angle),256+r*Math.sin(angle)]);
    }
    rays.push(line);
  }
  rays.forEach((line,i)=>{
    const neighbour=rays[(i+1)%count];
    for (let j=1;j<line.length;j++) {
      const a=line[j-1], b=line[j], c=neighbour[j];
      const w=Math.max(.43,(2.58-.166*j)*(.68+.53*random()));
      if (c && (j<4 || random()<(j<7?.58:.14))) {
        facet(a,b,c,random()<.5?'#09203353':j<5?'#c5eeff4e':'#e1fcff18');
        fissure(b,c,w*.72);
      }
      fissure(a,b,w);
      if (j<4 || j>11 || random()>.45) continue;
      let prev=b;
      const phi=Math.atan2(b[1]-a[1],b[0]-a[0])+(random()<.5?-1:1)*(.44+.63*random());
      for (let k=0;k<3;k++) {
        const dir=phi+.72*(random()-.5), reach=4+11*random();
        const tip:Point=[prev[0]+reach*Math.cos(dir),prev[1]+reach*Math.sin(dir)];
        fissure(prev,tip,w*(.68-.16*k));
        prev=tip;
      }
    }
  });
  // Crushed centre with dark pits, flaked glass and short splinters.
  for (let i=0;i<200;i++) {
    const dir=i*2.4, r=4+random()**2*31, l=1+random()*5;
    const x=256+r*Math.cos(dir), y=256+r*Math.sin(dir);
    facet([x,y],[x+l*Math.cos(dir),y+l*Math.sin(dir)],
      [x-2.5*Math.sin(dir),y+2.5*Math.cos(dir)],random()<.28?'#04101db5':'#e3f8ffcf');
  }
  for (const [i,line] of rays.entries()) {
    const next=rays[(i+1)%count];
    facet(origin,line[2],next[2],random()<.72?'#06111cef':'#31506ac9');
  }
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

// Each tumbling chip is two uneven faces and a narrow reflective rim.
// Animate one small buffer per recent contact, with no physics objects or
// per-frame allocations. Absolute age also supports seeking and replay.
const flecks=23;
function chips() {
  const vertices=new T.BufferAttribute(new Float32Array(flecks*27),3).setUsage(T.DynamicDrawUsage);
  const colours=new T.BufferAttribute(new Float32Array(flecks*36),4).setUsage(T.DynamicDrawUsage);
  const geometry=new T.BufferGeometry().setAttribute('position',vertices).setAttribute('color',colours);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    transparent:true,depthWrite:false,toneMapped:false}));
  mesh.material.forceSinglePass=true;
  mesh.frustumCulled=false;
  mesh.name='Glass · falling chips';
  mesh.renderOrder=2;
  const centre=new T.Vector3(), across=new T.Vector3(), up=new T.Vector3(), p=new T.Vector3();
  function vertex(index:number,x:number,y:number,light:number,alpha:number) {
    p.copy(centre).addScaledVector(across,x).addScaledVector(up,y);
    vertices.setXYZ(index,p.x,p.y,p.z);
    colours.setXYZW(index,light*.71,light*.9,light,alpha);
  }
  function animate(t:number,hit:T.Vector3,normal:T.Vector3,u:T.Vector3,v:T.Vector3) {
    mesh.visible=t>0 && t<.66;
    if (!mesh.visible) return;
    for (let i=0;i<flecks;i++) {
      const k=i*2.399+hit.z*2.8, spin=k+t*(12+i*.81), tilt=k*1.77-t*(18+i*.53);
      const size=.004+.011*((i*13)%flecks)/flecks;
      const radial=.015+t*(.29+.14*(i%6));
      centre.copy(hit).addScaledVector(normal,.01+t*(.27+.19*(i%5)))
        .addScaledVector(u,radial*Math.sin(k)).addScaledVector(v,radial*Math.cos(k)+.21*t);
      centre.y-=4.905*t*t;
      // Stop at the paving. Fade one flake at a time as it settles.
      const floor=T.MathUtils.smoothstep(centre.y,0,.125);
      const fade=floor*(1-T.MathUtils.smoothstep(t,.31+.034*(i%6),.66));
      centre.y=Math.max(.028,centre.y);
      across.copy(u).multiplyScalar(Math.cos(spin)).addScaledVector(v,Math.sin(spin)).multiplyScalar(size);
      up.copy(u).multiplyScalar(-Math.sin(spin)*Math.cos(tilt)).addScaledVector(v,Math.cos(spin)*Math.cos(tilt))
        .addScaledVector(normal,Math.sin(tilt)).multiplyScalar(size);
      const flash=Math.pow(Math.abs(Math.cos(tilt+.46)),10), base=i*9;
      const light=.24+.74*flash, alpha=fade*(.55+.4*flash);
      vertex(base,-.65,-.24,light,alpha); vertex(base+1,.18,-1.26,.19,alpha);
      vertex(base+2,.82,.31,light*.7,alpha);
      vertex(base+3,-.65,-.24,.46,alpha); vertex(base+4,.82,.31,.69,alpha);
      vertex(base+5,-.21,1.36,light,alpha*.7);
      vertex(base+6,-.65,-.24,1,fade); vertex(base+7,-.21,1.36,1,fade);
      vertex(base+8,-.44,-.16,.87,fade);
    }
    vertices.needsUpdate=colours.needsUpdate=true;
  }
  return {mesh,animate};
}

export function paneFractures(surface:T.BufferGeometry, label:string) {
  const {positions,index,components}=paneGroups(surface);
  // Most windows are intact. Cache just the connected pane actually
  // contacted, once across the three recent decals and their replay.
  const panes=new Map<number,{faces:number[];vertices:number[]}>();
  function region(id:number){
    const known=panes.get(id);
    if(known)return known;
    const faces:number[]=[],vertices:number[]=[];
    for(let i=0;i<index.length;i+=3)if(components[index[i]]===id)
      faces.push(index[i],index[i+1],index[i+2]);
    for(let i=0;i<components.length;i++)if(components[i]===id)vertices.push(i);
    const entry={faces,vertices};
    panes.set(id,entry);
    return entry;
  }
  const group=new T.Group();
  group.name=label+' · contact marks';
  function makePatch() {
    const map=stamp();
    const uv=new T.BufferAttribute(new Float32Array(positions.count*2),2).setUsage(T.DynamicDrawUsage);
    let assigned=-1;
    const faces=new T.BufferAttribute(positions.count>65535?new Uint32Array(index.length):new Uint16Array(index.length),1)
      .setUsage(T.DynamicDrawUsage);
    const geometry=new T.BufferGeometry().setAttribute('position',positions).setAttribute('uv',uv).setIndex(faces);
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
      toneMapped:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-1}));
    mesh.name=label;
    mesh.material.forceSinglePass=true;
    mesh.renderOrder=1;
    group.add(mesh);
    const {mesh:fragments,animate}=chips();
    mesh.add(fragments);
    const age={value:1};
    const bounds=new T.Vector2(-100,100);
    // Reveal the branches from the centre out. A short bright glint travels
    // with the advancing crack, then leaves only the fractured edges.
    mesh.material.onBeforeCompile=shader=>{
      shader.uniforms.fractureAge=age;
      shader.uniforms.paneBounds={value:bounds};
      shader.vertexShader='varying float paneZ;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\n paneZ=position.z;');
      shader.fragmentShader='varying float paneZ; uniform float fractureAge; uniform vec2 paneBounds;\n'+
        shader.fragmentShader.replace('#include <map_fragment>',`
          if (paneZ < paneBounds.x || paneZ > paneBounds.y) discard;
          #include <map_fragment>
          float r=length(vMapUv-.5);
          float wave=.04+fractureAge*4.9;
          diffuseColor.a*=1.-smoothstep(wave-.037,wave,r);
          float glint=1.-smoothstep(.0,.125,abs(r-wave+.043));
          diffuseColor.rgb+=vec3(.38,.53,.6)*glint;
        `);
    };
    mesh.userData.paneBounds=bounds;
    const hit=new T.Vector3(),normal=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
    const faceNormal=new T.Vector3();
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
        // Through the bevel of the A-pillar a side ray could otherwise
        // find the sloping windscreen behind the solid bodywork.
        T.Triangle.getNormal(a,b,c,faceNormal);
        if ((Math.abs(faceNormal.x)>Math.abs(faceNormal.z))!==h.flank) continue;
        nearest=depth;
        pane=components[index[i]];
        hit.copy(point);
        normal.copy(faceNormal);
      }
      if (pane<0) return false;
      paintCrack(map,h);
      if(normal.dot(ray.direction)>0) normal.negate();
      u.set(normal.z,0,-normal.x).normalize();
      v.crossVectors(normal,u).normalize();
      const zone=region(pane);
      if(assigned!==pane){
        faces.array.set(zone.faces);
        geometry.setDrawRange(0,zone.faces.length);
        faces.clearUpdateRanges();
        faces.addUpdateRange(0,zone.faces.length);
        faces.needsUpdate=true;
        assigned=pane;
      }
      for(const i of zone.vertices){
        point.fromBufferAttribute(positions,i).sub(hit);
        uv.setXY(i,.5+point.dot(u)/diameter,.5+point.dot(v)/diameter);
      }
      const first=zone.vertices[0],end=zone.vertices[zone.vertices.length-1]+1;
      uv.clearUpdateRanges();
      uv.addUpdateRange(first*2,(end-first)*2);
      uv.needsUpdate=true;
      return true;
    }

    function update(h:GlassContact|undefined,time:number,calm:boolean) {
      // A resynchronised event can have a new object identity. Conversely
      // a pooled contact may change in place. Compare the authoritative data.
      if(h&&(!last||last.at!==h.at||last.x!==h.x||last.y!==h.y||last.z!==h.z||last.flank!==h.flank)){
        matched=place(h);
        last={...h};
      }
      if(!h)last=undefined;
      mesh.visible=!!h && matched && time>=h.at;
      fragments.visible=false;
      if (!mesh.visible || !h) return;
      const t=calm?1:time-h.at;
      age.value=Math.min(t,1);
      mesh.material.opacity=1-.09*T.MathUtils.smoothstep(t,.02,.22);
      animate(t,hit,normal,u,v);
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
    for (let i=patches.length;i<Math.min(crackLimit,hits.length);i++) patches.push(makePatch());
    for (let i=0;i<patches.length;i++) patches[i].update(hits[i],time,calm);
  },dispose(){
    group.removeFromParent();
    panes.clear();
    for(const patch of patches)patch.dispose();
    patches.length=0;group.clear();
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

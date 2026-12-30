import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createOfficerBaton } from './officerBaton.mjs';
import { createShield } from './shield';
import { kitDropLimit as capacity, kitReadyAge as readyAt, kitPickupRadius, spraySocket, type KitDrop } from './equipmentDrops.mjs';

type Drop = Readonly<KitDrop>;
const { PI, sin, cos } = Math;
const road = .018;
// Start at the belt and meet the street on the cylinder's side.
const sprayImpact=.48, canRadius=.038;
const sprayLaunch=(4.905*sprayImpact**2+canRadius+road-spraySocket.y)/sprayImpact;

function paint(size:number, draw:(ctx:CanvasRenderingContext2D)=>void) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  draw(canvas.getContext('2d')!);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

// A small, rolled steel can with a moulded thumb lever and recessed jet.
// Reserve one white texel outside the wrap for the vertex-coloured parts.
export function createPepperSpray() {
  const map=paint(256,c=>{
    c.fillStyle='#f56d27';
    c.fillRect(0,0,256,256);
    c.fillStyle='#ffd568';
    for (const y of [8,220]) c.fillRect(0,y,256,22);
    c.fillStyle='#192739';
    c.fillRect(75,45,106,154);
    c.textAlign='center';
    c.fillStyle='#fff9ed';
    c.font='900 81px sans-serif';
    c.fillText('OC',128,132,82);
    c.font='bold 30px sans-serif';
    c.fillText('FNSH',128,177,78);
    c.fillStyle='#fff';
    c.fillRect(0,245,10,11);
  });
  const pieces:T.BufferGeometry[]=[];
  function part(geometry:T.BufferGeometry, tint:number, label=false) {
    const g=geometry.index ? geometry.toNonIndexed() : geometry;
    if (g!==geometry) geometry.dispose();
    const uv=g.getAttribute('uv'), color=new T.Color(tint);
    const colors=new Float32Array(uv.count*3);
    for (let i=0;i<uv.count;i++) {
      if (!label) uv.setXY(i,.02,.02);
      color.toArray(colors,3*i);
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    pieces.push(g);
  }
  const black=0x1b2027, steel=0xb9c4ce;
  part(new T.CylinderGeometry(.036,.036,.17,24).translate(0,-.022,0),black);
  part(new T.CylinderGeometry(.0365,.0365,.131,24,1,true).translate(0,-.025,0),0xffffff,true);
  for (const y of [-.105,.061]) part(new T.CylinderGeometry(.038,.038,.008,24).translate(0,y,0),steel);
  part(new T.CylinderGeometry(.026,.036,.015,16).translate(0,.072,0),steel);
  part(new RoundedBoxGeometry(.054,.045,.06,1,.007).translate(0,.098,0),black);
  part(new RoundedBoxGeometry(.042,.014,.045,1,.005).translate(0,.123,.006),0xfa5624);
  part(new T.CylinderGeometry(.011,.011,.014,12).rotateX(PI/2).translate(0,.097,-.031),0xe14122);
  part(new T.CircleGeometry(.005,12).rotateY(PI).translate(0,.097,-.039),black);
  const geometry=mergeGeometries(pieces)!;
  for (const piece of pieces) piece.dispose();
  return new T.Mesh(geometry,new T.MeshPhongMaterial({map,vertexColors:true,shininess:48}));
}

function streetMark(ring:boolean) {
  const map=paint(256,c=>{
    const tint=c.createRadialGradient(128,128,0,128,128,128);
    if (ring) {
      tint.addColorStop(0,'#39fdda00');
      tint.addColorStop(.69,'#39fdda04');
      tint.addColorStop(.83,'#39fdda40');
      tint.addColorStop(1,'#39fdda00');
    } else {
      tint.addColorStop(0,'#0a0d15de');
      tint.addColorStop(.53,'#0a0d159e');
      tint.addColorStop(1,'#0a0d1500');
    }
    c.fillStyle=tint;
    c.fillRect(0,0,256,256);
    if (!ring) return;
    c.lineCap='round';
    for (let i=0;i<4;i++) {
      const angle=i*PI/2;
      c.beginPath();
      c.arc(128,128,108,angle+.125,angle+PI/2-.125);
      c.lineWidth=2;
      c.strokeStyle='#84ffe3';
      c.stroke();
      c.beginPath();
      c.arc(128,128,109,angle-.043,angle+.043);
      c.lineWidth=7;
      c.strokeStyle='#ffe187';
      c.stroke();
    }
  });
  return new T.Mesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2
  }));
}

function gleam() {
  // Faceted gold pickup diamond with a white sun-facing edge.
  const g=new T.OctahedronGeometry(1,0);
  const n=g.getAttribute('normal'), color=new T.Color(), colors=new Float32Array(n.count*3);
  for (let i=0;i<n.count;i++) {
    color.setHex(n.getY(i)>0 ? n.getX(i)>0 ? 0xfff9dd : 0xffe480 :
      n.getX(i)>0 ? 0xffbb33 : 0xf39016).toArray(colors,3*i);
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  return new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
}

// A ballistic fall followed by a short, inelastic rebound. Absolute
// simulation age gives identical poses after pause, replay and reordering.
function height(t:number, impact:number, launch:number, bounce:number) {
  if (t<impact) return (impact-t)*(4.905*(impact+t)-launch);
  const since=t-impact;
  return since<bounce ? 4.905*since*(bounce-since) : 0;
}

export function createFallenKit(scene:T.Group) {
  const root=new T.Group();
  root.name='FNSH · Fallen equipment';
  root.visible=false;
  scene.add(root);
  const batches:T.InstancedMesh<T.BufferGeometry,T.Material>[]=[];
  function batch(source:T.Mesh<T.BufferGeometry,T.Material>,name:string,limit=capacity) {
    const mesh=new T.InstancedMesh(source.geometry,source.material,limit);
    mesh.name=name;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
    batches.push(mesh);
    return mesh;
  }
  function build() {
    const shield=createShield();
    const [glass,edge]=shield.children as T.Mesh<T.BufferGeometry,T.Material>[];
    const stick=createOfficerBaton();
    // The wrist pivot is near the butt. Rotate about the centre in flight.
    stick.geometry.translate(0,-.1975,0);
    const shade=batch(streetMark(false),'Kit contact shadows',capacity*5);
    const marker=batch(streetMark(true),'Kit pickup ring');
    const panel=batch(glass,'FNSH shield');
    // A horizontal shield catches much more skylight than an upright
    // one. Keep the original print readable even in the sun's highlight.
    if (glass.material instanceof T.MeshPhongMaterial) glass.material.specular.multiplyScalar(.32);
    panel.renderOrder=1;
    return {
      shade,marker,panel,rim:batch(edge,'FNSH shield rim'),
      baton:batch(stick,stick.name),spray:batch(createPepperSpray(),'Pepper spray'),
      glint:batch(gleam(),'Kit pickup beacon')
    };
  }
  let models:ReturnType<typeof build>|undefined;
  const anchor=new T.Matrix4(), part=new T.Object3D();
  let closed=false;
  function place(mesh:T.InstancedMesh,x:number,y:number,z:number,yaw:number,pitch=0,w=1,h=1,d=1) {
    part.position.set(x,y,z);
    part.rotation.set(pitch,yaw,0,'YXZ');
    part.scale.set(w,h,d);
    part.updateMatrix();
    mesh.setMatrixAt(mesh.count++,part.matrix.premultiply(anchor));
  }
  function update(drops:readonly Drop[],reduced:boolean) {
    if (closed) return;
    root.visible=drops.length>0;
    if (!root.visible) {
      for (const mesh of batches) {
        mesh.count=0;
        mesh.visible=false;
      }
      return;
    }
    const m=models ??= build();
    for (const mesh of batches) mesh.count=0;
    for (let i=0;i<Math.min(capacity,drops.length);i++) {
      const drop=drops[i];
      anchor.makeRotationY(drop.yaw).setPosition(drop.x,road,drop.z);
      const t=reduced ? readyAt : Math.max(0,drop.age);
      const drift=sin(drop.id*7.13);
      const slide=T.MathUtils.smoothstep(t,0,.69);
      // The curved shield falls face up. Its rear handgrips and lower
      // edge support it a little above the asphalt, with a slight lean.
      const a=Math.min(1,t/.467);
      const hop=height(t,.467,.2,.13);
      const pitch=.09+(PI/2-.039-.09)*a+(a===1 ? .84*hop : 0);
      const panelY=Math.max(.126+hop,.58*cos(pitch)+.104*sin(pitch));
      // Turn across the lane and skid ahead of the leading boot, leaving
      // space on both sides of the patient for the helpers' feet.
      const panelX=-.04*(1-slide), panelZ=-.27-.594*slide;
      const yaw=T.MathUtils.lerp(-.11+.08*drift,-PI/2,slide);
      place(m.panel,panelX,panelY,panelZ,yaw,pitch);
      m.rim.setMatrixAt(m.rim.count++,part.matrix);
      place(m.shade,panelX,0,panelZ,yaw,0,.95,1,.83+.71*a);
      const contact=T.MathUtils.smoothstep(a,.77,1);
      if (contact>0) for (let edge=-1;edge<=1;edge+=2) {
        place(m.shade,panelX+edge*.255*cos(yaw),0,panelZ-edge*.255*sin(yaw),yaw,0,.32*contact,1,1.43);
      }

      if (drop.shieldOnly) continue;
      const b=Math.min(1,t/.523);
      const stickX=.32+.128*slide,stickZ=-.15+.135*slide;
      const turn=-.23+drift*.12+.49*(1-slide);
      const bounce=height(t,.523,.55,.176);
      const tip=PI/2+.026-(2*PI+1.16)*(1-b)+(b===1 ? bounce*3 : 0);
      const y=Math.max(.029+bounce,.309*Math.abs(cos(tip))+.022);
      place(m.baton,stickX,y,stickZ,turn,tip);
      place(m.shade,stickX,0,stickZ,turn,0,.127,1,.83);

      if (drop.spray) {
        const c=Math.min(1,t/sprayImpact);
        const x=T.MathUtils.lerp(spraySocket.x,.434,slide),z=T.MathUtils.lerp(spraySocket.z,.468,slide);
        const spin=.35+.48*slide+drift*.14;
        const skip=height(t,sprayImpact,sprayLaunch,.211);
        const angle=PI/2-2.5*PI*(1-c)+(c===1 ? skip*4.7 : 0);
        place(m.spray,x,canRadius+skip,z,spin,angle);
        place(m.shade,x,0,z,spin,0,.16,1,.32);
      }
      if (drop.age<readyAt) continue;
      const pulse=reduced ? 0 : sin(drop.age*3.4+drop.id);
      // The bright stroke sits 108 pixels from the centre of the 256px texture.
      const size=(kitPickupRadius-.02+.014*pulse)*256/108/2;
      place(m.marker,0,.002,0,0,0,size,1,size);
      place(m.glint,.65,.26+.04*pulse,-.295,reduced ? .44 : drop.age*1.8,0,.058,.098,.058);
    }
    for (const mesh of batches) {
      mesh.visible=mesh.count>0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function dispose() {
    if (closed) return;
    closed=true;
    root.removeFromParent();
    for (const mesh of batches) {
      mesh.dispose();
      mesh.geometry.dispose();
      // The shield's colour and emissive channels share one canvas.
      if ('map' in mesh.material && mesh.material.map instanceof T.Texture) mesh.material.map.dispose();
      mesh.material.dispose();
    }
    root.clear();
    batches.length=0;
    models=undefined;
  }
  return {update,dispose};
}

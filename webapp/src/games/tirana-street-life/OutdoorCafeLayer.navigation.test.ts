import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OutdoorCafeLayer} from './OutdoorCafeLayer';
import {cafeFabric,type CafeTerraceSite} from './outdoorCafeCore.mjs';

afterEach(()=>{vi.restoreAllMocks();});

async function originalFurniture(){
 const model=readFileSync('public/assets/tirana-streets/completion/cafe-terrace.glb');
 return new GLTFLoader().parseAsync(new Uint8Array(model).buffer,'');
}
const sites:CafeTerraceSite[]=Array.from({length:32},(_,i)=>({
 id:'node/'+i,buildingId:'host',x:i*2.5,z:0,yaw:.73,scale:.56,radius:1.05
}));
const viewer={x:0,z:0};
const get=(layer:OutdoorCafeLayer,part:string)=>layer.group.getObjectByName('Terrace · '+part) as T.InstancedMesh;
const list=(layer:OutdoorCafeLayer,part:string)=>layer.group.children.filter(
 mesh=>mesh.name==='Terrace · '+part) as T.InstancedMesh[];
const total=(layer:OutdoorCafeLayer,level:string)=>list(layer,level+' · furniture').reduce((sum,m)=>sum+m.count,0);
const matrix=new T.Matrix4();
const vertex=new T.Vector3();

it('keeps the GLB at distance and all close-up vertices inside the verified circular pocket',async()=>{
 const glb=await originalFurniture();
 const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(glb);
 const layer=new OutdoorCafeLayer(sites);
 layer.update({x:-300,z:0},false);
 expect(load).not.toHaveBeenCalled();
 layer.update(viewer,false);
 await Promise.resolve();
 layer.update(viewer,false);
 expect(load).toHaveBeenCalledTimes(1);
 expect(layer.group.children.length).toBeLessThanOrEqual(15);
 const decks=get(layer,'timber plinths');
 expect(decks.count).toBe(22);
 const floor=decks.geometry.getAttribute('position');
 for(let i=0;i<floor.count;i++)expect(Math.hypot(floor.getX(i),floor.getZ(i))).toBeLessThan(1.05);
 decks.geometry.computeBoundingBox();
 expect(decks.geometry.boundingBox!.min.y).toBeLessThan(-.205);
 expect(decks.geometry.boundingBox!.max.y).toBeCloseTo(0,2);
 const near=get(layer,'close · furniture'),far=get(layer,'distant · furniture');
 expect([total(layer,'close'),total(layer,'mid'),far.count]).toEqual([4,6,12]);
 expect(near.castShadow).toBe(true);
 expect(far.castShadow).toBe(false);
 const fabric=get(layer,'distant · fabric').geometry;
 const normals=fabric.attributes.normal;
 // Both halves of each distant canopy panel now have a real surface.
 expect(Array.from({length:normals.count},(_,i)=>vertex.fromBufferAttribute(normals,i).length())
  .every(length=>length>.99)).toBe(true);
 const unique=new Set<number>();
 for(const level of ['close','mid','distant']){
  const furniture=list(layer,level+' · furniture'),cloth=list(layer,level+' · fabric');
  expect(furniture.length).toBe(cloth.length);
  for(let k=0;k<furniture.length;k++){
   const body=furniture[k],canopy=cloth[k];
   expect(body.count).toEqual(canopy.count);
   let triangles=0;
   for(const mesh of [body,canopy]){
    const geo=mesh.geometry,pos=geo.attributes.position;
    triangles+=(geo.index?.count??pos.count)/3;
    mesh.getMatrixAt(0,matrix);
    const origin=new T.Vector3().setFromMatrixPosition(matrix);
    let radius=0;
    for(let i=0;i<pos.count;i++){
     vertex.fromBufferAttribute(pos,i).applyMatrix4(matrix).sub(origin);
     radius=Math.max(radius,Math.hypot(vertex.x,vertex.z));
    }
    expect(radius).toBeLessThan(sites[0].radius);
    expect(radius).toBeGreaterThan(.9);
   }
   if(level==='distant')expect(triangles).toBe(272);
   else expect(triangles).toBeLessThan(level==='close'?2800:960);
   for(let i=0;i<body.count;i++){
    const canopyMatrix=new T.Matrix4();
    body.getMatrixAt(i,matrix);canopy.getMatrixAt(i,canopyMatrix);
    expect(matrix.equals(canopyMatrix)).toBe(true);
    const x=matrix.elements[12],color=new T.Color();
    unique.add(x);canopy.getColorAt(i,color);
    expect(color.getHex()).toBe(cafeFabric(sites[x/2.5].id));
   }
  }
 }
 expect([...unique].sort((a,b)=>a-b)).toEqual(sites.slice(0,22).map(s=>s.x));
 layer.update(viewer,true);
 expect([total(layer,'close'),total(layer,'mid'),far.count]).toEqual([2,3,5]);
 expect(near.castShadow).toBe(false);
 expect(decks.count).toBe(10);
 layer.update({x:0,z:-200},true);
 expect(layer.group.children.every(m=>!m.visible)).toBe(true);
 const dispose=vi.spyOn(near.geometry,'dispose');
 const drop=vi.spyOn(near,'dispose');
 const material=vi.spyOn(near.material as T.Material,'dispose');
 layer.dispose();layer.dispose();
 expect(dispose).toHaveBeenCalledTimes(1);
 expect(drop).toHaveBeenCalledTimes(1);
 expect(material).toHaveBeenCalledTimes(1);
 expect(layer.group.children).toHaveLength(0);
});

it('keeps the far panels solid on plain parasols and cream on striped neighbours',async()=>{
 const glb=await originalFurniture();
 vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(glb);
 const monCheri={...sites[0],id:'node/7791466843',buildingId:'682795211'};
 // The three ordinary IDs exercise each finish, including the solid shade.
 const group=[monCheri,sites[1],sites[2],sites[3]];
 const layer=new OutdoorCafeLayer(group);
 try{
  layer.update(viewer,false);
  await Promise.resolve();
  const body=get(layer,'distant · furniture'),cloth=get(layer,'distant · fabric');
  const mask=body.geometry.getAttribute('cafeStripe');
  expect(mask.count).toBe(body.geometry.attributes.position.count);
  expect(Array.from(mask.array).filter(Boolean)).toHaveLength(60);
  const front=new T.Color(),stripe=new T.Color();
  for(const x of [0,8]){
   layer.update({x,z:68},false);
   expect(body.count).toBe(4);
   for(let i=0;i<body.count;i++){
    body.getMatrixAt(i,matrix);
    const row=group[matrix.elements[12]/2.5];
    cloth.getColorAt(i,front);
    body.getColorAt(i,stripe);
    expect(front.getHex()).toBe(row===monCheri?0x682133:cafeFabric(row.id));
    expect(stripe.getHex()).toBe(row===monCheri||row===sites[2]?front.getHex():0xf3dfbd);
   }
   expect(body.instanceColor!.updateRanges).toEqual([{start:0,count:12}]);
  }
  const release=vi.spyOn(body.material as T.Material,'dispose');
  layer.dispose();
  expect(release).toHaveBeenCalledTimes(1);
 }finally{layer.dispose();}
});

it('holds one level around the transition, never doubles a table and keeps local assets visible offline',async()=>{
 const glb=await originalFurniture();
 const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValueOnce(glb).mockRejectedValueOnce(Error('offline'));
 const first=new OutdoorCafeLayer(sites.slice(0,1));
 first.update(viewer,false);
 await Promise.resolve();
 for(const [z,count,mid] of [[28,1,0],[31,1,0],[33,0,1],[31,0,1],[26,1,0],[52,0,1],[58,0,1],[60,0,0],[56,0,0]]){
  first.update({x:0,z},false);
  expect(get(first,'close · furniture').count).toBe(count);
  expect(total(first,'mid')).toBe(mid);
  expect(get(first,'distant · furniture').count).toBe(1-count-mid);
 }
 first.dispose();
 const missing=new OutdoorCafeLayer(sites);
 missing.update(viewer,false);
 await Promise.resolve();await Promise.resolve();
 missing.update(viewer,false);
 expect(load).toHaveBeenCalledTimes(2);
 expect(missing.group.userData.assetUnavailable).toBe(true);
 expect([total(missing,'close'),total(missing,'mid'),total(missing,'distant')]).toEqual([4,6,0]);
 missing.dispose();
});

it('disposes a late GLB and never remounts a retired terrace',async()=>{
 const glb=await originalFurniture();
 const source=glb.scene.getObjectByProperty('isMesh',true) as T.Mesh;
 const drop=vi.spyOn(source.geometry,'dispose');
 vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValueOnce(glb);
 const layer=new OutdoorCafeLayer(sites);
 layer.update(viewer,false);
 layer.dispose();
 await Promise.resolve();
 layer.update(viewer,false);
 expect(drop).toHaveBeenCalledTimes(1);
 expect(layer.group.children).toHaveLength(0);
});

// Drop embedded textures only. The original skin, mesh and authored joint axes
// are parsed by Three in the test runner without a browser image decoder.
async function citizen(id:number){
 const data=readFileSync('public/assets/tirana-streets/population/citizen-'+id+'.glb');
 const size=data.readUInt32LE(12),json=JSON.parse(data.toString('utf8',20,20+size));
 json.materials=json.materials.map(()=>({}));
 const encoded=new TextEncoder().encode(JSON.stringify(json));
 const copy=new Uint8Array(data);
 copy.fill(32,20,20+size);copy.set(encoded,20);
 return new GLTFLoader().parseAsync(copy.buffer,'');
}

it('seats two citizens with stable hips, idle motion and no extra asset requests in battery mode',async()=>{
 const [glb,a,b]=await Promise.all([originalFurniture(),citizen(0),citizen(1)]);
 const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValueOnce(glb)
  .mockResolvedValueOnce(a).mockResolvedValueOnce(b);
 const layer=new OutdoorCafeLayer(sites,true);
 layer.update(viewer,true);
 expect(load).toHaveBeenCalledTimes(1);
 layer.update(viewer,false);await Promise.resolve();
 const guests=layer.group.getObjectByName('Terrace · seated guests')!;
 expect(guests.children.length).toBe(2);
 expect(guests.visible).toBe(true);
 for(const pose of guests.children){
  const hips=pose.getObjectByName('Hips')!;
  const p=guests.worldToLocal(hips.getWorldPosition(new T.Vector3()));
  expect(Math.abs(p.x)).toBeCloseTo(.61,2);
  expect(p.y).toBeCloseTo(.588,2);
  for(const side of ['Left','Right']){
   const ankle=pose.getObjectByName(side+'Foot')!;
   const q=guests.worldToLocal(ankle.getWorldPosition(new T.Vector3()));
   expect(q.y).toBeCloseTo(.098,2);
   expect(Math.abs(q.x)).toBeLessThan(.35);
  }
 }
 const head=guests.getObjectByName('Head')!;
 const start=head.quaternion.clone();
 layer.time(7);
 expect(start.angleTo(head.quaternion)).toBeGreaterThan(.01);
 layer.update({x:2.5,z:0},false);
 expect(guests.position.x).toBe(0);
 layer.update(viewer,true);
 expect(guests.visible).toBe(false);
 layer.update(viewer,false);
 expect(load).toHaveBeenCalledTimes(3);
 const body=guests.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh;
 const dispose=vi.spyOn(body.skeleton,'dispose');
 layer.dispose();layer.dispose();
 expect(dispose).toHaveBeenCalledTimes(1);
});

it('guests take turns speaking, change wardrobe by venue and respect motion preferences',async()=>{
 const [glb,a,b]=await Promise.all([originalFurniture(),citizen(0),citizen(1)]);
 vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValueOnce(glb)
  .mockResolvedValueOnce(a).mockResolvedValueOnce(b);
 const reduced={matches:false};
 vi.stubGlobal('matchMedia',()=>reduced);
 const layer=new OutdoorCafeLayer([sites[0],{...sites[1],x:50,deckLevel:.237}],true);
 try{
  layer.update(viewer,false);await Promise.resolve();
  const guests=layer.group.getObjectByName('Terrace · seated guests')!;
  const [left,right]=guests.children;
  const arms=[left.getObjectByName('LeftForeArm')!,right.getObjectByName('RightForeArm')!];
  const idle=arms.map(bone=>bone.quaternion.clone());
  const jacket=left.getObjectByName('Wolf3D_Outfit_Top') as T.SkinnedMesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const color=jacket.material.color.getHex(),speakers=new Set<number>();
  for(let frame=0;frame<110;frame++){
   layer.time(frame*.1);
   const active=arms.map((b,i)=>b.quaternion.angleTo(idle[i])>.025);
   expect(active.filter(Boolean).length).toBeLessThanOrEqual(1);
   if(active.some(Boolean))speakers.add(active.indexOf(true));
  }
  expect(speakers.size).toBe(2);
  reduced.matches=true;layer.time(12);
  expect(arms.every((b,i)=>b.quaternion.angleTo(idle[i])<1e-6)).toBe(true);
  layer.update({x:50,z:0},false);
  expect(guests.position.y).toBeCloseTo(.237,4);
  expect(jacket.material.color.getHex()).not.toBe(color);
  expect(guests.children[0]).toBe(left);
 }finally{layer.dispose();vi.unstubAllGlobals();}
});

it('keeps the paired seats under a wall awning without reintroducing a parasol at distance',async()=>{
 const glb=await originalFurniture();
 vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(glb);
 const layer=new OutdoorCafeLayer([{...sites[0],underAwning:true}]);
 try{
  layer.update(viewer,false);
  await Promise.resolve();
  for(const x of [0,45,80]){
   layer.update({x,z:0},false);
   const seats=get(layer,'sheltered · furniture');
   expect(seats.count).toBe(1);
   seats.geometry.computeBoundingBox();
   const box=seats.geometry.boundingBox!;
   expect(box.max.y).toBeLessThan(1.6);
   expect(box.max.x-box.min.x).toBeGreaterThan(1.4);
   expect(total(layer,'close')+total(layer,'mid')+total(layer,'distant')).toBe(0);
  }
 }finally{layer.dispose();}
});

it('keeps the distant pedestal, both seat supports and the parasol attached after a detail change',async()=>{
 const glb=await originalFurniture();
 vi.spyOn(GLTFLoader.prototype,'loadAsync').mockResolvedValue(glb);
 const site={...sites[0],x:18,z:-9,deckLevel:.237};
 const layer=new OutdoorCafeLayer([site]);
 try{
  layer.update(site,false);
  await Promise.resolve();
  layer.update({...site,z:site.z+85},false);
  const deck=get(layer,'timber plinths'),body=get(layer,'distant · furniture'),cloth=get(layer,'distant · fabric');
  expect(body.count).toBe(1);
  const toLocal=new T.Matrix4();
  deck.getMatrixAt(0,toLocal);toLocal.invert();
  deck.geometry.computeBoundingBox();
  const floor=deck.geometry.boundingBox!.max.y;
  function points(mesh:T.InstancedMesh){
   const m=new T.Matrix4(),p=mesh.geometry.attributes.position;
   mesh.getMatrixAt(0,m);m.premultiply(toLocal);
   return Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(m));
  }
  const all=points(body);
  for(const side of [-1,0,1]){
   const base=all.filter(v=>Math.abs(v.x-side*.595)<.04&&Math.abs(v.y-floor)<1e-5);
   expect(base.length).toBeGreaterThan(3);
   if(!side)continue;
   const seat=all.filter(v=>v.x*side>.35&&Math.abs(v.y-.49)<1e-5);
   const pivot=new T.Vector3(.595*side,.49,side>0?.04:-.034);
   for(const vertices of [base,seat]){
    expect(vertices.length).toBeGreaterThan(3);
    const centre=new T.Box3().setFromPoints(vertices).getCenter(new T.Vector3());
    expect(Math.hypot(centre.x-pivot.x,centre.z-pivot.z)).toBeLessThan(.0001);
   }
  }
  const top=Math.max(...points(cloth).map(v=>v.y));
  const mast=all.filter(v=>Math.hypot(v.x,v.z)>.01&&Math.hypot(v.x,v.z)<.02);
  expect(Math.max(...mast.map(v=>v.y))).toBeCloseTo(top,5);
 }finally{layer.dispose();}
});

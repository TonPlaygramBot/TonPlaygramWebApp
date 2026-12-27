// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {BENCH_FINISHES,BENCH_WIDTH,benchKit} from './BenchKits';
import {BENCHES} from './benchSites.mjs';
import {ParkFurniture} from './ParkFurniture';

const meshes=(layer:ParkFurniture)=>layer.group.children as T.InstancedMesh[];

it.each([0,4])('rests every backrest board against the face of the tilted posts (finish %i)',style=>{
  const g=benchKit(style);
  const p=g.getAttribute('position'),n=g.getAttribute('normal');
  const post:number[]=[],boards:number[]=[];
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),y=p.getY(i);
    const depth=p.getZ(i)*Math.cos(.152)-y*Math.sin(.152);
    if(y>.88&&x>.58&&x<.65)post.push(depth);
    if(y>.54&&x>.8&&n.getZ(i)>.95)boards.push(depth);
  }
  expect(post.length).toBeGreaterThan(0);
  expect(boards).toHaveLength((style===0?3:5)*6);
  for(const depth of boards)expect(depth).toBeCloseTo(Math.min(...post),6);
  g.dispose();
});

// Independently select from every mapped seat. Instance order can change,
// but the visible finish, transform, colour and resident priority must agree.
function checkView(layer:ParkFurniture,x:number,z:number,battery=false){
  layer.update({x,z},battery);
  const distance=(p:typeof BENCHES[number])=>Math.hypot(p[1]-x,p[2]-z);
  const sites=BENCHES.filter(p=>distance(p)<(battery?110:200))
    .sort((a,b)=>distance(a)-distance(b)).slice(0,battery?24:48);
  const pose=new T.Object3D();
  const expected=sites.map(([id,bx,bz,yaw,width,style,pavement])=>{
    pose.position.set(bx,groundHeight(bx,bz)+pavement/100,bz);
    pose.rotation.set(0,yaw,0);
    pose.scale.set(width/100/BENCH_WIDTH,1,1);
    pose.updateMatrix();
    const tone=Math.fround(.86+(id%11)*.017);
    return ['Mapped bench · '+BENCH_FINISHES[style],...new Float32Array(pose.matrix.elements),tone,tone,tone];
  });
  const visible=meshes(layer).flatMap(m=>{
    expect(m.visible).toBe(m.count>0);
    expect(m.castShadow).toBe(!battery);
    return Array.from({length:m.count},(_,i)=>[m.name,
      ...m.instanceMatrix.array.slice(16*i,16*i+16),...m.instanceColor!.array.slice(3*i,3*i+3)]);
  });
  expect(visible.sort()).toEqual(expected.sort());
  expect(layer.seats).toEqual(sites.filter(p=>p[4]>=135).map(([id,x,z,yaw,,style,pavement])=>({
    id,x,z,yaw:yaw+Math.PI,shelter:false,y:groundHeight(x,z)+pavement/100+([2,3].includes(style)?.483:.478)
  })));
}

it('keeps still views unchanged and only writes displaced benches along an 18 m walk',()=>{
  const layer=new ParkFurniture();
  const x=-14,z=-192.05;
  checkView(layer,x,z);
  const attributes=meshes(layer).flatMap(m=>[m.instanceMatrix,m.instanceColor!]);
  const versions=()=>attributes.map(a=>a.version);
  const start=versions();
  for(const a of attributes){
    a.onUploadCallback();
    expect(a.updateRanges).toHaveLength(0);
  }
  const matrix=vi.spyOn(T.InstancedMesh.prototype,'setMatrixAt');
  const colour=vi.spyOn(T.InstancedMesh.prototype,'setColorAt');
  try{
    for(let i=0;i<60;i++)layer.update({x,z},false);
    expect(versions()).toEqual(start);
    expect(matrix).not.toHaveBeenCalled();
    expect(colour).not.toHaveBeenCalled();
    let bytes=0;
    for(let i=1;i<=60;i++){
      checkView(layer,x+i*.3,z);
      for(const a of attributes){
        for(const r of a.updateRanges)bytes+=r.count*a.array.BYTES_PER_ELEMENT;
        a.clearUpdateRanges();
      }
    }
    expect(matrix.mock.calls.length).toBeGreaterThan(0);
    expect(matrix.mock.calls.length).toBeLessThan(24);
    expect(colour).toHaveBeenCalledTimes(matrix.mock.calls.length);
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(48*19*4);
  }finally{
    matrix.mockRestore();colour.mockRestore();layer.dispose();
  }
});

it('respects exact radius crossings, battery switches, teleports and queued updates',()=>{
  const layer=new ParkFurniture();
  try{
    for(const battery of [false,true]){
      // This metal seat stays below both density caps at the radius boundary.
      const [id,x,z]=BENCHES.find(p=>p[0]===11875150364)!;
      for(const dx of [0,.01,-.01,15.99,16]){
        checkView(layer,x-(battery?110:200)+dx,z,battery);
        expect(layer.seats.some(s=>s.id===id)).toBe(dx>0);
      }
    }
    checkView(layer,0,0);
    checkView(layer,0,0,true);
    checkView(layer,0,0);
    checkView(layer,1e5,1e5);
    checkView(layer,-14,-192.05);
    for(const mesh of meshes(layer)){
      for(const a of [mesh.instanceMatrix,mesh.instanceColor!]){
        expect(a.updateRanges).toHaveLength(1);
        const range=a.updateRanges[0];
        expect(range.start).toBe(0);
        expect(range.count).toBeGreaterThanOrEqual(mesh.count*a.itemSize);
        expect(range.count).toBeLessThanOrEqual(a.array.length);
      }
    }
  }finally{layer.dispose();}
});

it.each([0,4])('fastens both arm sockets entirely on solid slats (finish %i)',style=>{
  const g=benchKit(style),material=new T.MeshBasicMaterial();
  const p=g.getAttribute('position'),finish=g.getAttribute('benchFinish');
  const mesh=new T.Mesh(g,material);
  try{
    // Gather the outer flange vertices at the mounting plane. Each point
    // must contact a slat face, including across the narrower metal strips.
    const tilt=.152;
    const front=new T.Vector3(0,Math.sin(tilt),-Math.cos(tilt));
    const up=new T.Vector3(0,1,0);
    const rear=new T.Vector3(0,.73,.263+(.73-.652)*Math.tan(tilt)-.051/Math.cos(tilt))
      .addScaledVector(front,.021);
    for(const x of [-.615,.615]){
      const foot=new T.Vector3(x,.478,style===0?-.22:-.171875);
      rear.x=x;
      for(const [centre,axis] of [[rear,front],[foot,up]]){
        const ring=new Set<string>();
        for(let i=0;i<p.count;i++){
          if(finish.getX(i)!==0)continue;
          const point=new T.Vector3().fromBufferAttribute(p,i);
          const delta=point.clone().sub(centre);
          if(Math.abs(delta.dot(axis))>1e-5||Math.abs(delta.length()-(style===0?.033:.024))>1e-5)continue;
          ring.add(point.toArray().join('/'));
          const ray=new T.Raycaster(point.addScaledVector(axis,.001),axis.clone().negate(),0,.002);
          expect(ray.intersectObject(mesh).some(hit=>finish.getX(hit.face!.a)===(style===0?1:3))).toBe(true);
        }
        expect(ring.size).toBe(6);
      }
    }
  }finally{g.dispose();material.dispose();}
});

it.each([0,1,4,5])('keeps all eight anchors on the rigid part of the four moving plates (finish %i)',style=>{
  const g=benchKit(style),p=g.getAttribute('position');
  try{
    const depth=style===1?.12:.185;
    for(const x of [-.615,.615])for(const z of [-depth,depth])for(const side of [-1,1]){
      let head=0;
      for(let i=0;i<p.count;i++){
        const dx=(p.getX(i)-x)*side,dz=Math.abs(p.getZ(i)-z);
        if(dx<.03||dx>.063||dz>.015)continue;
        expect(p.getY(i)).toBeLessThan(.044);
        expect(Math.abs(p.getZ(i))).toBeGreaterThan(.04);
        head=Math.max(head,p.getY(i));
      }
      expect(head).toBeCloseTo(.03,5);
    }
  }finally{g.dispose();}
});

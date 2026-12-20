import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { createArenaSpectators } from './arenaSpectators.js';

const seats = Array.from({length:240}, (_,i) => {
  const sectionAngle = Math.floor(i/30)*Math.PI/4;
  const theta = sectionAngle + ((i%6)-2.5)*.08;
  return {x:Math.sin(theta)*6,y:.72,z:-Math.cos(theta)*6,yaw:-theta,sectionAngle};
});

test('all arena fans share a bounded mesh, match the seat transform and share stand clipping',()=>{
  const crowd = createArenaSpectators(THREE,seats);
  try {
    expect(crowd.group.children).toHaveLength(1);
    const [mesh] = crowd.group.children;
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.count).toBe(seats.length);
    expect(mesh.geometry.index.count/3).toBeLessThanOrEqual(620);
    expect(mesh.material.uniforms.arenaEye.value).toBe(crowd.eye);
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    const {kit,complexion,haircut} = mesh.geometry.attributes;
    const jerseys = new Set(), faces = new Set();
    for(let i=0;i<seats.length;i++) {
      jerseys.add(kit.getX(i));
      faces.add(complexion.getX(i));
      mesh.getMatrixAt(i,m);
      const {x,y,z,sectionAngle} = seats[i];
      expect(p.setFromMatrixPosition(m).distanceTo({x,y,z})).toBeLessThan(1e-5);
      expect(p.set(0,0,1).transformDirection(m).dot({x,y:0,z})).toBeCloseTo(-6);
      expect(kit.getW(i)).toBeCloseTo(Math.sin(sectionAngle));
      expect(haircut.getW(i)).toBeCloseTo(-Math.cos(sectionAngle));
    }
    expect(jerseys.size).toBeGreaterThan(9);
    expect(faces.size).toBeGreaterThan(4);
    expect(new THREE.Raycaster().intersectObject(crowd.group)).toHaveLength(0);
  } finally { crowd.dispose(); }
});

test('gestures are deterministic and applause, cheering and reduced motion reuse the same buffers',()=>{
  const crowd = createArenaSpectators(THREE,seats.slice(0,12));
  const [mesh] = crowd.group.children;
  const pose = mesh.geometry.attributes.gesture.data;
  const parent = new THREE.Group();
  parent.add(crowd.group);
  const releases = [mesh,mesh.geometry,mesh.material].map(o=>vi.spyOn(o,'dispose'));
  crowd.update(0,0,true);
  const idle = pose.array.slice();
  crowd.update(2,1,false);
  const cheered = pose.array.slice(), version = pose.version;
  expect(cheered).not.toEqual(idle);
  crowd.update(2.001,1,false);
  expect(pose.version).toBe(version);
  crowd.update(3,1,true);
  expect(pose.array).toEqual(idle);
  crowd.update(6,0,true);
  expect(pose.version).toBe(version+1);
  crowd.update(2,1,false);
  expect(pose.array).toEqual(cheered);
  crowd.dispose();
  crowd.dispose();
  crowd.update(10,1,false);
  expect(pose.version).toBe(version+2);
  expect(parent.children).toHaveLength(0);
  for(const release of releases)expect(release).toHaveBeenCalledTimes(1);
});

test('the full audience varies faces and outfits without exceeding mobile attribute limits',()=>{
  const crowd = createArenaSpectators(THREE,seats);
  try {
    const [mesh] = crowd.group.children;
    const {attributes} = mesh.geometry;
    // The instance transform also consumes four attribute locations.
    expect(Object.keys(attributes).length + 4).toBeLessThanOrEqual(15);
    const {gesture,detail,complexion} = attributes;
    const field = (attribute,scale) => Array.from(seats, (_,i)=>Math.floor(attribute.getW(i)*scale));
    const profiles = field(gesture,1);
    expect(new Set(profiles)).toEqual(new Set([0,1,2,3,4,5,6,7]));
    expect(new Set(field(detail,4)).size).toBe(4);
    expect(new Set(field(complexion,4)).size).toBe(4);
    const idlePitch = Array.from(seats,(_,i)=>gesture.getZ(i));
    crowd.update(2,1);
    expect(field(gesture,1)).toEqual(profiles);
    expect(Array.from(seats,(_,i)=>gesture.getZ(i))).not.toEqual(idlePitch);
    expect(gesture.data.array.every(Number.isFinite)).toBe(true);
    expect(gesture.data.array.byteLength).toBe(240*16*4);
  } finally { crowd.dispose(); }
});

test('venue creates one shared portrait atlas and releases its texture once',()=>{
  const ctx = {
    addColorStop(){}, createRadialGradient(){ return this; }, fillRect(){}, save(){}, restore(){},
    translate(){}, scale(){}, beginPath(){}, rect(){}, clip(){}, ellipse(){}, fill(){}, stroke(){}
  };
  const canvas = vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx);
  vi.stubGlobal('Path2D', class {});
  try {
    const crowd = createArenaSpectators(THREE,seats);
    const binding = crowd.group.children[0].material.uniforms.portraitMap;
    expect(binding.value.isCanvasTexture).toBe(true);
    expect(binding.value.image.width).toBe(512);
    const release = vi.spyOn(binding.value,'dispose');
    crowd.update(2,1);
    crowd.update(3,0);
    expect(canvas).toHaveBeenCalledTimes(1);
    crowd.dispose();
    crowd.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    expect(binding.value).toBeNull();
  } finally {
    canvas.mockRestore();
    vi.unstubAllGlobals();
  }
});

test('tier height and gallery offset guide head turns in venue units',()=>{
  const chairs = [
    {x:0,y:.72,z:-6,yaw:0},
    {x:0,y:1.98,z:-8.79,yaw:0},
    {x:7,y:2,z:4,yaw:-Math.PI/2},
    {x:7,y:2,z:-4,yaw:-Math.PI/2}
  ];
  const unit = 3.5;
  const crowd = createArenaSpectators(THREE,chairs);
  const scaled = createArenaSpectators(THREE,chairs.map(({x,y,z,yaw})=>({
    x:x*unit,y:y*unit,z:z*unit,yaw
  })),unit);
  try {
    crowd.update(7,0,true);
    scaled.update(7,0,true);
    const {gesture} = crowd.group.children[0].geometry.attributes;
    const scaledPose = scaled.group.children[0].geometry.attributes.gesture;
    expect(scaledPose.data.array).toEqual(gesture.data.array);
    // Lean and neck pitch combine to give a world-space sightline.
    const pitch = i=>Math.asin(gesture.getX(i))+Math.asin(gesture.getZ(i));
    expect(pitch(0)).toBeLessThan(0);
    expect(pitch(1)).toBeLessThan(pitch(0)-.05);
    expect(gesture.getY(2)).toBeLessThan(-.25);
    expect(gesture.getY(3)).toBeGreaterThan(.25);
  } finally {
    crowd.dispose();
    scaled.dispose();
  }
});

test('applause unfolds arms, preserves unit rotations and freezes blink timing on reduced motion',()=>{
  const crowd = createArenaSpectators(THREE,seats);
  try {
    const [mesh]=crowd.group.children;
    const {gesture,reach}=mesh.geometry.attributes;
    const {showTime}=mesh.material.uniforms;
    const folded=()=>seats.filter((_,i)=>reach.getY(i)<-.85 && reach.getW(i)>.85);
    crowd.update(5,0,true);
    expect(folded().length).toBeGreaterThan(10);
    expect(showTime.value).toBe(0);
    crowd.update(5,1);
    expect(folded()).toHaveLength(0);
    expect(showTime.value).toBe(5);
    const {array,stride}=gesture.data;
    let maxError=0;
    for(let base=0;base<array.length;base+=stride) {
      for(let offset=base+4;offset<base+stride;offset+=2){
        maxError=Math.max(maxError,Math.abs(Math.hypot(array[offset],array[offset+1])-1));
      }
    }
    expect(maxError).toBeLessThan(1e-6);
    crowd.update(6,1,true);
    expect(showTime.value).toBe(0);
    expect(folded().length).toBeGreaterThan(10);
  } finally { crowd.dispose(); }
});

test('front-row profiles include recessed eye sockets and keep both shoes on the tread',()=>{
  const crowd=createArenaSpectators(THREE,seats.slice(0,1));
  try {
    const [fan]=crowd.group.children;
    const {position,part}=fan.geometry.attributes;
    const contours=[];
    let toes=0;
    for(let i=0;i<position.count;i++){
      const joint=part.getX(i),material=part.getY(i);
      if(joint===2 && material===2 && position.getZ(i)>0 && Math.abs(position.getX(i))<1e-4){
        contours.push([position.getY(i),position.getZ(i)]);
      }
      if(joint===0 && position.getY(i)<-.44)toes=Math.max(toes,position.getZ(i));
    }
    const brow=contours.findIndex(([y])=>y>.76);
    expect(brow).toBeGreaterThan(2);
    expect(contours[brow][1]).toBeGreaterThan(contours[brow-1][1]);
    expect(contours[brow-2][1]).toBeGreaterThan(contours[brow-1][1]);
    expect(toes).toBeGreaterThan(.4);
    expect(toes).toBeLessThan(.46);
  } finally {crowd.dispose();}
});

test('applause narrows to a palm-width gap across shoulder variations and reduced motion clears expressions',()=>{
  const crowd=createArenaSpectators(THREE,seats.slice(0,32));
  try {
    const [fan]=crowd.group.children;
    const {gesture,armL,armR,reach}=fan.geometry.attributes;
    const gaps=new Map();
    for(let frame=0;frame<48;frame++){
      crowd.update(1+frame/24,1);
      for(let i=0;i<fan.count;i++){
        if(Math.abs(armL.getX(i)-Math.cos(.83))>.0001 || Math.abs(armR.getX(i)-Math.cos(.83))>.0001)continue;
        const shoulder=.17+.022*(gesture.getW(i)%1-.5);
        const gap=2*shoulder-.321*(reach.getW(i)-reach.getY(i));
        gaps.set(i,Math.min(gaps.get(i)??Infinity,gap));
      }
    }
    expect(gaps.size).toBeGreaterThan(6);
    for(const gap of gaps.values()) {
      expect(gap).toBeGreaterThan(.05);
      expect(gap).toBeLessThan(.056);
    }
    expect(fan.material.uniforms.response.value).toBe(1);
    crowd.update(4,1,true);
    expect(fan.material.uniforms.response.value).toBe(0);
  } finally {crowd.dispose();}
});

test('pondering fans keep either hand under a moving chin rather than at a fixed elbow angle',()=>{
  const crowd=createArenaSpectators(THREE,seats);
  try{
    const [mesh]=crowd.group.children;
    const {gesture,armL,armR,reach}=mesh.geometry.attributes;
    const x=new THREE.Vector3(1,0,0), y=new THREE.Vector3(0,1,0), z=new THREE.Vector3(0,0,1);
    const tip=new THREE.Vector3(), chin=new THREE.Vector3(), elbow=new THREE.Vector3();
    const holds=new Map();
    for(let frame=0;frame<120;frame++) {
      crowd.update(frame/12);
      for(let i=0;i<mesh.count;i++){
        for(const side of [-1,1]){
          const arm=side<0?armL:armR;
          if(arm.getZ(i)>-.88)continue;
          const tilt=side<0?reach.getY(i):reach.getW(i);
          const shoulder=.17+.022*(gesture.getW(i)%1-.5);
          // Mirror the ring, joint and neck transforms independently in
          // chest space. Leaning after both transforms preserves contact.
          elbow.set(0,-.267,0).applyAxisAngle(x,-Math.atan2(arm.getY(i),arm.getX(i)));
          tip.set(-side*.015,-.388,-.008).applyAxisAngle(z,-Math.asin(tilt))
            .applyAxisAngle(x,-Math.atan2(arm.getW(i),arm.getZ(i))).add(elbow);
          tip.x+=side*shoulder;
          tip.y+=.49;
          tip.z+=.008;
          chin.set(side*.019,-.047,.076).applyAxisAngle(x,-Math.asin(gesture.getZ(i)))
            .applyAxisAngle(y,Math.asin(gesture.getY(i)));
          chin.y+=.654;
          chin.z+=.027;
          if(tip.distanceTo(chin)>.001)continue;
          const hold=holds.get(i)??{side,count:0,low:1,high:-1};
          hold.count++;
          hold.low=Math.min(hold.low,chin.x);
          hold.high=Math.max(hold.high,chin.x);
          holds.set(i,hold);
        }
      }
    }
    for(const side of [-1,1]){
      const sustained=[...holds.values()].filter(h=>h.side===side && h.count>=8 && h.high-h.low>.004);
      expect(sustained.length).toBeGreaterThan(8);
    }
  }finally{crowd.dispose();}
});

test('each palm ends in four separate tapered fingertips mirrored across both forearms',()=>{
  const crowd=createArenaSpectators(THREE,seats.slice(0,1));
  try {
    const {geometry}=crowd.group.children[0];
    const {position,part,normal}=geometry.attributes;
    const hand=bone=>{
      const tips=[];
      for(let i=0;i<position.count;i++){
        if(part.getX(i)!==bone || position.getY(i)>-.35)continue;
        const point=new THREE.Vector3().fromBufferAttribute(position,i);
        expect(new THREE.Vector3().fromBufferAttribute(normal,i).length()).toBeCloseTo(1);
        expect(part.getY(i)).toBe(2);
        tips.push(point);
      }
      const centres=[];
      for(let i=0;i<tips.length;i+=2){
        const width=tips[i+1].z-tips[i].z;
        expect(width).toBeGreaterThan(.01);
        expect(width).toBeLessThan(.02);
        expect(tips[i].y).toBe(tips[i+1].y);
        if(i)expect(tips[i].z).toBeGreaterThan(tips[i-1].z);
        centres.push(tips[i].clone().lerp(tips[i+1],.5));
      }
      expect(centres).toHaveLength(4);
      const [index,middle,ring,little]=centres.map(point=>-point.y);
      expect(middle).toBeGreaterThan(index);
      expect(middle).toBeGreaterThan(ring);
      expect(ring).toBeGreaterThan(little);
      return centres;
    };
    const left=hand(4),right=hand(6);
    for(let i=0;i<4;i++){
      left[i].x*=-1;
      expect(left[i].distanceTo(right[i])).toBeCloseTo(0);
    }
  } finally { crowd.dispose(); }
});

test('fans follow play with bounded, staggered head turns without moving their seats or hands',()=>{
  const row=Array.from({length:6},()=>({x:0,y:.72,z:-6,yaw:0}));
  const fans=createArenaSpectators(THREE,row);
  const idle=createArenaSpectators(THREE,row);
  const target=new THREE.Vector3(2,.8,0);
  const sample=vi.fn(()=>target);
  const [mesh]=fans.group.children;
  const pose=mesh.geometry.attributes.gesture;
  const stable=idle.group.children[0].geometry.attributes.gesture;
  const placements=mesh.instanceMatrix.array.slice();
  function tick(frame,reduced=false){
    fans.update(frame/24,0,reduced,null,null,sample);
    idle.update(frame/24,0,reduced);
  }
  try{
    tick(1);
    const first=pose.getY(0);
    expect(first).toBeLessThan(.2);
    for(let i=2;i<=24;i++)tick(i);
    expect(sample).toHaveBeenCalledTimes(24);
    tick(24);
    expect(sample).toHaveBeenCalledTimes(24);
    for(let i=0;i<row.length;i++){
      expect(pose.getY(i)).toBeGreaterThan(.25);
      const start=i*16;
      // Keep portrait, applause and the original instance transform.
      expect(pose.data.array.slice(start+3,start+16)).toEqual(stable.data.array.slice(start+3,start+16));
    }
    const pitch=()=>Math.asin(pose.getX(0))+Math.asin(pose.getZ(0));
    const low=pitch();
    target.set(-2,2.6,0);
    tick(25);
    expect(pose.getY(0)).toBeGreaterThan(0);
    expect(pose.getY(0)).toBeLessThan(pose.getY(2));
    for(let i=26;i<=48;i++)tick(i);
    expect(pitch()).toBeGreaterThan(low+.19);
    for(let i=0;i<row.length;i++)expect(pose.getY(i)).toBeLessThan(-.25);
    expect(mesh.instanceMatrix.array).toEqual(placements);
    tick(49,true);
    expect(pose.data.array).toEqual(stable.data.array);
    expect(sample).toHaveBeenCalledTimes(48);
  }finally{fans.dispose();idle.dispose();}
});

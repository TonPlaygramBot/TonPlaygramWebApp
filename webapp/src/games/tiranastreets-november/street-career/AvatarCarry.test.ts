import {expect,test} from 'vitest';
import {Box3,BoxGeometry,Group,Mesh,MeshStandardMaterial,Vector3} from 'three';
import {AvatarCarry,legacyDisplayModel,shadeAvatarArtwork} from './AvatarCarry';
import {avatarArtwork,finishArtwork,finishSlot} from './avatarArtwork';

const channels=(a:AvatarCarry)=>[a.turn,a.tilt,a.sway,a.lift,a.release,a.entry,a.fingers];

test('the first-person gesture follows the action clock across render rates and comes to rest',()=>{
  for (const compact of [false,true]) {
    const pose=new AvatarCarry();
    for (const t of [0,.2,.4,.6,.8,1]) {
      const expected=channels(pose.sample('a',t,compact,1/30));
      for (const fps of [60,120]) {
        const copy=new AvatarCarry();
        for (let i=0;i<=Math.round(t*fps);i++) copy.sample('a',i/fps,compact,1/fps);
        channels(copy).forEach((value,index)=>expect(value).toBeCloseTo(expected[index],12));
      }
      if (t===0 || t===1) expect(expected.every(x=>Math.abs(x)<1e-8)).toBe(true);
    }
    pose.sample('a',.45,compact,1/60);
    expect(pose.release).toBe(1);
    expect(pose.lift).toBeGreaterThan(0);
    expect(pose.sample('a',.8,compact,1/60).release).toBeLessThan(.15);
  }
});

test('interruption eases to neutral, pauses retain the display, and switching clears the old pose',()=>{
  const pose=new AvatarCarry().sample('a',.4,true,.01);
  const prev=channels(pose);
  expect(channels(pose.sample('a',undefined,true,0))).toEqual(prev);
  pose.sample('a',undefined,true,1/60);
  expect(pose.release).toBeGreaterThan(0);
  expect(pose.release).toBeLessThan(1);
  pose.sample('b',undefined,false,1/60,false);
  expect(pose.release).toBe(0);
  expect(pose.entry).toBe(1);
  pose.sample('b',undefined,false,.1);
  expect(pose.entry).toBeCloseTo(.5);
  pose.sample('b',undefined,false,0);
  expect(pose.entry).toBeCloseTo(.5);
  pose.sample('b',undefined,false,.1);
  expect(pose.entry).toBe(0);
  pose.sample('c',.56,true,.01);
  pose.reset();
  expect(channels(pose)).toEqual([0,0,0,0,0,0,0]);
});

test('animated palm targets stay distinct and never write back into the shared pose',()=>{
  const right=Object.freeze({x:0,y:0,z:0}), left=Object.freeze({x:0,y:0,z:0});
  const pose=new AvatarCarry();
  pose.contacts(right,left,true);
  expect(pose.palm.distanceTo(pose.other)).toBeGreaterThan(.03);
  const first=pose.other.clone();
  pose.contacts(right,left,true);
  expect(pose.other.equals(first)).toBe(true);
});

test('the oversized display proxies fit the portrait foreground without modifying world or pickup art',()=>{
  const world=new Group();
  const mesh=new Mesh(new BoxGeometry(.5,.4,.72));
  mesh.position.set(.1,.07,.12);
  world.add(mesh);
  const original=new Box3().setFromObject(world,true);
  for(const [file,span] of [['grenade',.18],['launcher',.47]] as const) {
    const view=legacyDisplayModel(world,'/assets/tirana-streets/living/'+file+'.glb')!;
    const size=new Box3().setFromObject(view,true).getSize(new Vector3());
    expect(Math.max(size.x,size.y,size.z)).toBeCloseTo(span);
    const copy=view.getObjectByProperty('isMesh',true) as Mesh;
    expect(copy).not.toBe(mesh);
    expect(copy.geometry).toBe(mesh.geometry);
    expect(copy.material).toBe(mesh.material);
    expect(world.parent).toBeNull();
    expect(new Box3().setFromObject(world,true).equals(original)).toBe(true);
  }
  expect(legacyDisplayModel(world,'/other/launcher.glb')).toBeUndefined();
  expect(legacyDisplayModel(new Group(),'/living/grenade.glb')).toBeUndefined();
  mesh.material.dispose();
  mesh.geometry.dispose();
});

test('artwork tints reuse flat materials, retaining authored vertex colours and unrelated assets',()=>{
  const primary=new MeshStandardMaterial();
  const secondary=new MeshStandardMaterial();
  const authored=new MeshStandardMaterial({vertexColors:true});
  const geometry=new BoxGeometry();
  const art=new Group().add(new Mesh(geometry,[primary,secondary,authored]),new Mesh(geometry,primary));
  shadeAvatarArtwork(art,'/other/model.glb');
  expect(primary.color.getHex()).toBe(0xffffff);
  shadeAvatarArtwork(art,'/living/q-smg.glb');
  expect(primary.color.getHex()).not.toBe(0xffffff);
  expect(secondary.color.getHex()).not.toBe(primary.color.getHex());
  expect(authored.color.getHex()).toBe(0xffffff);
  for(const material of [primary,secondary,authored]) material.dispose();
  geometry.dispose();
});

test('the authored luminous overlay is suppressed only on the duplicate artwork',async()=>{
  const {Texture}=await import('three');
  const map=new Texture();
  const material=new MeshStandardMaterial({emissiveMap:map});
  const mesh=new Mesh(new BoxGeometry(),material);
  const art=new Group().add(mesh);
  shadeAvatarArtwork(art,'/weapons/other.glb');
  expect(material.emissiveIntensity).toBe(1);
  shadeAvatarArtwork(art,'/weapons/adaptiveCombatRifleAttack.glb');
  expect(material.emissiveIntensity).toBe(0);
  expect(material.emissiveMap).toBe(map);
  mesh.geometry.dispose();
  material.dispose();
  map.dispose();
});

test('the hand takes a curved return path with fingers leading the movement',()=>{
  const pose=new AvatarCarry();
  for (const compact of [false,true]) {
    pose.sample('a',0,compact,.01);
    const start=pose.hand.clone();
    pose.sample('a',.15,compact,.01);
    expect(pose.fingers).toBeGreaterThan(pose.release);
    const down=pose.sample('a',.4,compact,.01).hand.clone();
    const rising=pose.sample('a',.65,compact,.01).hand.clone();
    expect(down.x).toBeLessThan(rising.x);
    expect(down.y).toBeLessThan(rising.y);
    expect(down.z).toBeLessThan(rising.z);
    expect(pose.sample('a',1,compact,.01).hand.distanceTo(start)).toBeLessThan(1e-7);
    expect(pose.fingers).toBe(0);
  }
});


test('display aliases share credited art without affecting unknown and reserved names',()=>{
  for(const name of ['polyPistol01Attack','polyRevolver01Attack','polyRevolver02Attack',
                     'polySmg01Attack','polyAssaultRifle01Attack']){
    expect(avatarArtwork(name)).not.toBe(name);
    expect(avatarArtwork(avatarArtwork(name))).toBe(avatarArtwork(name));
  }
  for (const name of ['','constructor','toString','unused']) expect(avatarArtwork(name)).toBe(name);
});

test('the fallback finish bakes once, preserving existing colour buffers and material maps',()=>{
  const asset=new Group();
  const part=new Mesh(new BoxGeometry(),new MeshStandardMaterial({name:'Wood'}));
  asset.add(part);
  finishArtwork(asset,'/unrelated.glb');
  expect(part.material.vertexColors).toBe(false);
  const path='/imported/polyShotgun01Attack.glb';
  finishArtwork(asset,path);
  const tint=part.geometry.getAttribute('color');
  expect(tint.normalized).toBe(true);
  expect(tint.count).toBe(part.geometry.getAttribute('position').count);
  expect(new Set(tint.array).size).toBeGreaterThan(4);
  expect(part.material.vertexColors).toBe(true);
  finishArtwork(asset,path);
  expect(part.geometry.getAttribute('color')).toBe(tint);
  part.geometry.dispose();
  part.material.dispose();
});

test('alternate colours do not overwrite the cached source, texture or geometry',()=>{
  const source=new Group(), original=new Mesh(new BoxGeometry(),new MeshStandardMaterial());
  source.add(original,original.clone());
  const local=source.clone(true);
  finishSlot(local,'polyRevolver02Attack');
  const [first,second]=local.children as Mesh<BoxGeometry,MeshStandardMaterial>[];
  expect(first.material).toBe(second.material);
  expect(first.geometry).toBe(original.geometry);
  expect(first.material.color.getHex()).not.toBe(original.material.color.getHex());
  expect(original.material.color.getHex()).toBe(0xffffff);
  first.material.dispose();
  original.material.dispose();
  original.geometry.dispose();
});

import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { humanoidBoneGroups, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';

const { PI, sin, cos } = Math;
const { lerp, smoothstep } = T.MathUtils;
const red = 0xe00f24, seam = 0xff6054, fold = 0x91031b;
const graphite = 0x222938;
const sides = ['left','right'] as const;
type JointMap = Map<string,T.Bone>;
type Surface = (u:number,v:number)=>[number,number,number];

// Local metres, +Z forward in the bind pose. All panels of an accessory
// share one material and one draw, even at the closest animation tier.
function accessory(name:string) {
  const parts:T.BufferGeometry[] = [];
  function append(g:T.BufferGeometry, colour:number) {
    g.deleteAttribute('uv');
    const tint = new T.Color(colour);
    const count = g.getAttribute('position').count;
    const rgb = new T.BufferAttribute(new Float32Array(3*count),3);
    for (let i=0;i<count;i++) rgb.setXYZ(i,tint.r,tint.g,tint.b);
    g.setAttribute('color',rgb);
    parts.push(g);
  }
  function panel(width:number,height:number,shade:number,sample:Surface) {
    const shape = new T.PlaneGeometry(1,1,width,height);
    const points = shape.getAttribute('position'), uv = shape.getAttribute('uv');
    for (let i=0;i<points.count;i++) points.setXYZ(i,...sample(uv.getX(i),uv.getY(i)));
    shape.computeVertexNormals();
    append(shape,shade);
  }
  function finish() {
    const body = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const mesh = new T.Mesh(body,new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide}));
    mesh.name = name;
    return mesh;
  }
  return {append,panel,finish};
}

function faceScarf() {
  const {panel,finish} = accessory('Shamikuqet · shami e kuqe');
  function surface(u:number,v:number,z:number):[number,number,number] {
    const a=PI*(2*u-1), front=Math.max(0,cos(a)), tip=front**7;
    const radius=1+.052*sin(13*v-2.3*front)+.05*(1-v)+z;
    return [.101*sin(a)*radius, .077+.006*cos(2*a)-(1-v)*(.055+.087*tip),
      (.124+.012*tip)*cos(a)*radius+.005];
  }
  panel(26,9,red,(u,v)=>surface(u,v,0));
  panel(26,1,seam,(u,v)=>surface(u,.945+.055*v,.008));
  panel(26,1,fold,(u,v)=>surface(u,.025+.044*v,.008));
  for (const s of [-1,1]) panel(3,5,red,(u,v)=>[
    s*(.039+.056*v+.042*(u-.5)),.05-.16*v+.018*sin(PI*u),-.115-.054*v+.014*sin(6*v)]);
  return finish();
}

function wristRibbon() {
  const {panel,append,finish}=accessory('Shamikuqet · lidhëse dore');
  panel(14,5,red,(u,v)=>[.041*sin(u*2*PI),-.065+.075*v+.004*cos(4*PI*u),.038*cos(u*2*PI)]);
  append(new T.SphereGeometry(.023,8,5).scale(.84,1.15,1).translate(.031,-.025,.022),fold);
  for(const s of [-1,1]) panel(3,5,s<0?red:seam,(u,v)=>[
    .032+.034*v+.007*sin(6*v), -.022-.114*v+.012*cos(5*v),.025+.05*v*s+.038*(u-.5)]);
  return finish();
}

// Borrow Turi's original scene-owned shells, paint and skyline texture.
// Only the transforms belong to this rig. The Quaternius head is broader
// than Turi's and has a higher hairline, including the long-hair variation.
type Headgear=Record<'mask'|'goggles'|'helmet',T.Group>;
// Stable per marcher across changes to the active animation budget.
const headwearById=[0,3,4,7,0,1,6,2];
function protectiveWear(source:Headgear) {
  const rig=new T.Group();
  rig.name='Marcher · headgear';
  function fit(item:T.Group, y:number,z:number,w:number,h:number,d:number) {
    const piece=item.clone();
    piece.position.set(0,y,z);
    piece.scale.set(w,h,d);
    piece.rotation.set(0,0,0);
    rig.add(piece);
    return piece;
  }
  const mask=fit(source.mask,.052,.022,1.1,1.04,1.08);
  mask.rotation.x=.19;
  const goggles=fit(source.goggles,.113,.004,1.12,1.1,1.13);
  const helmet=fit(source.helmet,.231,.018,1.2,1.12,1.2);
  return {rig, equip(flags:number) {
    mask.visible=!!(flags&1);
    goggles.visible=!!(flags&2);
    helmet.visible=!!(flags&4);
  }};
}

// Tailor the local copy in bind space. The athlete's normalized, quantized
// coordinates become metres only after the skin transform. Keep her original
// head, hands and textures and reuse the same weighting for sleeves and boots.
function uniform(source:T.Group) {
  const body=source.getObjectByName('Superhero_Female');
  if (!(body instanceof T.SkinnedMesh) || Array.isArray(body.material)) return;
  source.updateMatrixWorld(true);
  const hair=source.getObjectByName('Hair_Buns');
  if (hair instanceof T.SkinnedMesh) hair.material.color.set(0x412622);
  const g=body.geometry, p=new T.Vector3();
  const colours=g.getAttribute('color');
  const tint=new T.Color();
  const clothed=new Uint8Array(colours.count);
  for(let i=0;i<colours.count;i++) {
    body.getVertexPosition(i,p);
    const x=Math.abs(p.x);
    if (p.y>1.485 || x>.623) continue;
    clothed[i]=1;
    tint.set(p.y<.044?0xb8c6c8:p.y<.151?graphite:p.y<.985?0x2c4054:
      x>.59?graphite:x>.50&&x<.565?0xe5ebd8:0x217470);
    colours.setXYZ(i,tint.r,tint.g,tint.b);
  }
  const skin:number[]=[],fabric:number[]=[];
  const index=g.getIndex()!;
  for(let i=0;i<index.count;i+=3) {
    const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
    (clothed[a]&&clothed[b]&&clothed[c]?fabric:skin).push(a,b,c);
  }
  g.setAttribute('color',colours);
  g.setIndex(skin.concat(fabric));
  g.clearGroups();
  g.addGroup(0,skin.length,0);
  g.addGroup(skin.length,fabric.length,1);
  body.material=[body.material,new T.MeshLambertMaterial({vertexColors:true})];

  const {panel,finish}=accessory('Shamikuqet · jelek');
  function wrap(u:number,v:number,trim=0):[number,number,number] {
    const a=PI*2*u, collar=smoothstep(v,.83,1);
    const w=.18+.028*v-.113*collar, d=.143+.031*sin(PI*v)-.077*collar;
    return [(w+trim)*sin(a),-.31+.493*v,(d+trim)*cos(a)-.045+.071*v];
  }
  panel(24,12,0x19514e,(u,v)=>wrap(u,v));
  for (const y of [.062,.29,.78]) panel(24,1,0xe3e8cb,(u,v)=>wrap(u,y+.046*v,.004));
  panel(2,12,graphite,(u,v)=>wrap(.012*(u-.5),v,.006));
  source.getObjectByName('spine_03')!.add(finish());
  // Cover the athlete's feet with trainers in the foot sockets' local axes.
  const shoe=accessory('Shamikuqet · atlete');
  function shoeSurface(u:number,v:number):[number,number,number] {
    const a=u*2*PI, upper=smoothstep(v,.37,1);
    return [.01+(.07-.013*upper)*sin(a),-.074+.16*v,.065*(1-upper)+(.157-.093*upper)*cos(a)];
  }
  shoe.panel(18,6,graphite,shoeSurface);
  shoe.panel(18,1,0xd9ded9,(u,v)=>{
    const [x,y,z]=shoeSurface(u,.025+.155*v);
    return [x*1.028,y,z*1.022];
  });
  const trainer=shoe.finish();
  trainer.geometry.scale(1.024,1,1.024);
  for(const side of ['l','r']) {
    const foot=source.getObjectByName('foot_'+side)!;
    const item=trainer.clone();
    foot.getWorldQuaternion(item.quaternion).invert();
    if(side==='r') item.scale.x=-1;
    foot.add(item);
  }
}

// The bundled CC0 Quaternius athlete has its own full-size skeleton. Its
// original hair is skinned to a duplicate armature, so animate both groups.
export async function loadVolunteer(signal:AbortSignal) {
  const bytes=await loadCityAssetBytes('/assets/table-tennis/athlete-female.glb',{signal});
  const {scene}=await new GLTFLoader().parseAsync(bytes,'');
  return scene;
}

type Rescue = {aiding?:number; injury?:number; eyeSting?:number};
function volunteer(source:T.Group,face:T.Mesh,ribbon:T.Mesh) {
  const model=clone(source);
  model.name='Shamikuqet';
  model.rotation.y=PI;
  const limbs=humanoidBoneGroups(model);
  const bones=limbs[0];
  bones.get('head')!.add(face.clone());
  bones.get('righthand')!.add(ribbon.clone());
  const hips=bones.get('hips')!, head=bones.get('head')!, back=bones.get('spine1')!;
  const origin=hips.position.clone();
  const rotations=[back,head];
  for(const side of sides) for (const part of ['arm','forearm','hand','upleg','leg','foot']) rotations.push(bones.get(side+part)!);
  const rest=rotations.map(b=>b.quaternion.clone());
  const point = new T.Vector3(), footRotation = new T.Quaternion();
  const copies:{joint:T.Bone;hair:T.Bone}[]=[];
  // GLTFLoader suffixes the second armature's names. Match the moving
  // ancestors of the bun socket once rather than renaming animated bones.
  for (const joint of [hips, back, head]) {
    const hair = model.getObjectByName(joint.name+'_1');
    if (hair instanceof T.Bone) copies.push({joint,hair});
  }
  function pose(status:Rescue, time:number, stride:number, phase:number, fall:number, calm:boolean) {
    const eyes=smoothstep(status.eyeSting ?? 0,0,.4)*(1-fall);
    const hurt=smoothstep(status.injury ?? 0,0,.4)*(1-fall);
    const aid=(status.aiding ?? 0)*(1-fall)*(1-eyes);
    const reach=calm?0:sin(time*5.5)*aid;
    const gait=stride*(1-fall)*(1-aid);
    const drop=.15*aid+.53*fall+.07*hurt+.022*gait*(1-cos(phase*2));
    for(let i=0;i<rotations.length;i++) rotations[i].quaternion.copy(rest[i]);
    hips.position.copy(origin);
    // The asset root has a -90 degree X rotation, so hip height is local Z.
    hips.position.z-=drop;
    back.rotateX(.32*aid+.41*fall+.19*hurt+.025*reach);
    head.rotateX(.1*aid+.15*eyes-.11*fall);
    model.updateWorldMatrix(true,true);
    for (const side of sides) {
      const s=side==='left'?1:-1;
      const foot=bones.get(side+'foot')!;
      foot.getWorldQuaternion(footRotation);
      point.set(.112*s,.072+Math.max(0,s*cos(phase))*.094*gait,-.076+s*(sin(phase)*.237*gait+.085*aid));
      solveHumanoidLimb(model,bones,side,model.localToWorld(point),true);
      foot.quaternion.copy(foot.parent!.getWorldQuaternion(pointRotation).invert().multiply(footRotation));
      point.set(s*.217, .95-drop+.048*gait, .02-s*.19*gait*sin(phase));
      if (aid) {
        point.x=lerp(point.x,s*.158,aid);
        point.y=lerp(point.y,1.2-s*.142+.031*reach,aid);
        point.z=lerp(point.z,.545,aid);
      }
      if (eyes && s<0) {
        point.x=lerp(point.x,-.077,eyes);
        point.y=lerp(point.y,1.57-drop,eyes);
        point.z=lerp(point.z,.21,eyes);
      }
      point.z+=.35*fall;
      solveHumanoidLimb(model,bones,side,model.localToWorld(point));
    }
    for (const {joint,hair} of copies) {
      hair.position.copy(joint.position);
      hair.quaternion.copy(joint.quaternion);
    }
  }
  const pointRotation = new T.Quaternion();
  return {model,pose};
}

// Ownership stays with loadCrowd's existing single resource collection.
// Return rare helper rigs to a pool as the camera culls them. Never allocate
// a second concurrent renderer, mixer or crowd simulation for helpers.
export function crowdWardrobe(source:T.Group|undefined, owned:T.Object3D[]) {
  const face=faceScarf(), ribbon=wristRibbon();
  let shared:Headgear | undefined;
  const borrowed=new Set<T.Group>();
  const coveredHair=new Map<T.BufferGeometry,T.BufferGeometry>();
  const pool:ReturnType<typeof volunteer>[]=[];
  owned.push(face,ribbon);
  if (source) {uniform(source); owned.push(source);}
  function outfitFor(group:T.Group,frame:T.Group,bones:JointMap) {
    const body=frame.getObjectByName('Marcher') as T.SkinnedMesh | undefined;
    const original=body?.geometry;
    let helper:ReturnType<typeof volunteer> | undefined;
    let gear:ReturnType<typeof protectiveWear>|undefined;
    let scarf:T.Mesh|undefined;
    let wrist:T.Mesh|undefined;
    function clear() {
      frame.visible=true;
      if (body && original) body.geometry=original;
      gear?.rig.removeFromParent();
      scarf?.removeFromParent();
      wrist?.removeFromParent();
      if (helper) {
        helper.model.removeFromParent();
        pool.push(helper);
        helper=undefined;
      }
    }
    function assign(id:number, isHelper:boolean) {
      clear();
      if (isHelper && source) {
        helper=pool.pop();
        if (!helper) {
          helper=volunteer(source,face,ribbon);
          owned.push(helper.model);
        }
        helper.model.scale.setScalar(id%2?.962:1);
        group.add(helper.model);
        frame.visible=false;
        return;
      }
      const head=bones.get('head')!;
      // A missing optional skin keeps the red scarves on the regular rig.
      if (isHelper) {
        scarf ??= face.clone();
        scarf.scale.setScalar(1.15);
        head.add(scarf);
        wrist ??= ribbon.clone();
        bones.get('righthand')!.add(wrist);
        return;
      }
      const flags=headwearById[id%headwearById.length];
      if (!flags || !shared) return;
      if (!gear) {
        gear=protectiveWear(shared);
        borrowed.add(gear.rig);
      }
      // Tuck the fringe under the brim instead of scaling up the shell.
      // The two shared variants retain the authored scalp and longer back.
      if ((flags&4) && body && original?.userData.hair) {
        let fitted=coveredHair.get(original);
        if (!fitted) {
          fitted=original.clone();
          const p=fitted.getAttribute('position');
          const {start,count}=original.userData.hair;
          for (let i=start;i<start+count;i++) {
            const u=smoothstep(p.getY(i),1.653,1.745);
            p.setXYZ(i,p.getX(i)*(1-.17*u),p.getY(i)-.03*u,lerp(p.getZ(i),.052,.21*u));
          }
          coveredHair.set(original,fitted);
          // Both geometries may be detached when scene teardown runs.
          owned.push(new T.Mesh(fitted,body.material),new T.Mesh(original,body.material));
        }
        body.geometry=fitted;
      }
      gear.equip(flags);
      head.add(gear.rig);
    }
    return {assign,clear,get volunteer(){return helper;}};
  }
  outfitFor.shareHeadgear=(models:Headgear)=>{shared=models;};
  outfitFor.detach=()=>{
    // Remove even active pieces before the crowd's recursive disposal.
    for (const rig of borrowed) rig.removeFromParent();
    borrowed.clear();
    coveredHair.clear();
    pool.length=0;
    shared=undefined;
  };
  return outfitFor;
}

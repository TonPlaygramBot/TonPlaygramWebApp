import * as T from 'three';
import { streetJacket } from './streetJacket';
import { marchColour } from './marchPalette.mjs';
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

// One silhouette belongs to the first volunteer, regardless of which pooled
// body she borrows. A scalloped crown and curled locks use one vertex palette.
function goldenCurls() {
  const {panel,append,finish}=accessory('Shamikuqet · kaçurrela');
  const shades=[0xb67b3a,0xe6b268,0xc98e46,0xf3cb85,0xd99d52];
  function crown(angle:number,v:number):[number,number,number] {
    const front=smoothstep(cos(angle),.4,.96);
    const low=-.95+1.3*front;
    const phi=lerp(low,PI/2,v);
    const ripple=.005*cos(13*angle+3*sin(8*v))+.003*sin(25*angle);
    return [(.109+ripple)*sin(angle)*cos(phi),.112+.127*sin(phi),
      (.129+ripple)*cos(angle)*cos(phi)-.006];
  }
  panel(42,12,0xa56833,(u,v)=>crown(2*PI*u,v));
  for(let i=0;i<32;i++) {
    const a=i*2*PI/32;
    const front=smoothstep(cos(a),.47,.94);
    const length=(1-front)*(.088+.062*cos(8*i));
    const nodes:T.Vector3[]=[];
    for(let j=0;j<=24;j++) {
      const v=j/24,phase=i*2.4+v*(16+7*sin(i));
      const [x,y,z]=crown(a+.25*(1-v),.89*(1-v));
      const curl=.013*(1-front*.57)*(.58+.42*v);
      nodes.push(new T.Vector3(x+curl*cos(phase)+.012*sin(a)*v,y-length*v*v,
        z+curl*sin(phase)+.009*cos(a)*v));
    }
    const path=new T.CatmullRomCurve3(nodes);
    const strand=new T.TubeGeometry(path,24,.0125+.004*cos(a*3),5,false);
    const p=strand.attributes.position,tip=new T.Vector3();
    for(let row=20;row<=24;row++) {
      const centre=path.getPointAt(row/24);
      for(let j=0;j<6;j++) {
        const k=row*6+j;
        tip.fromBufferAttribute(p,k).lerp(centre,(row-20)/4);
        p.setXYZ(k,tip.x,tip.y,tip.z);
      }
    }
    append(strand,shades[i%5]);
  }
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
  // Seat the shell over the raised hood, just clear of the lens trim.
  const helmet=fit(source.helmet,.262,.001,1.28,1.16,1.34);
  return {rig, equip(hooded:boolean) {
    // The inner wrap is thicker across the nose and cheeks. Move both
    // filters forward with it when a pooled rig changes rows.
    mask.scale.set(hooded?1.18:1.1,hooded?1.14:1.04,hooded?1.15:1.08);
    mask.position.z=hooded?.04:.022;
    goggles.scale.set(hooded?1.21:1.12,hooded?1.39:1.1,hooded?1.17:1.13);
    goggles.position.z=hooded?.009:.004;
    mask.visible=goggles.visible=true;
    helmet.visible=hooded;
    rinse(0);
  },rinse};
  function rinse(elapsed:number) {
    // Expose the eyes while the volunteer rinses them. The hooded group
    // removes the lens entirely because the brim covers their foreheads.
    const lift=smoothstep(elapsed,0,.18);
    goggles.visible=!(helmet.visible && lift>.35);
    goggles.position.y=.113+.079*lift;
    goggles.rotation.x=-.15*lift;
  }
}

// Keep the skinned seam shading and weights of the original CC0 operator.
// Tuck away the whole hair primitive (including the long ponytail) instead
// of scaling the head or permanently editing a geometry shared with others.
function hoodedBody(original:T.BufferGeometry) {
  const fitted=original.clone();
  const range=original.userData.hair;
  const index=original.getIndex();
  if (range && index) {
    const visible=[];
    for(let i=0;i<index.count;i+=3) {
      const a=index.getX(i);
      if(a<range.start || a>=range.start+range.count) visible.push(a,index.getX(i+1),index.getX(i+2));
    }
    fitted.setIndex(visible);
  }
  const {position,uv}=fitted.attributes;
  for(let i=0;i<position.count;i++) {
    const slot=Math.floor(uv.getX(i)*8);
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const reach=Math.abs(x);
    // Both cuffs and all ten fingers come from the original operator's
    // outstretched hands. Pad those surfaces in bind space, keeping every
    // joint weight and shared seam intact as the fingers curl.
    if ((slot===0 || slot===5) && reach>.55) {
      const cuff=1-smoothstep(reach,.581,.616);
      const loft=1.055+.094*cuff;
      const knuckle=smoothstep(reach,.663,.699)*(1-smoothstep(reach,.707,.726));
      const back=smoothstep(y,1.434,1.461);
      const knit=.045*cos(490*reach+39*z);
      position.setXYZ(i,x,1.435+(y-1.435)*loft+.002*knuckle*back,.085+(z-.085)*(1.018+.11*cuff));
      uv.setXY(i,4.5/8,slot===5 ? .53+knit : .35+back*(.29+.24*knuckle)-.25*cuff+knit);
      continue;
    }
    if(slot===2){
      // Taper the suit legs into ribbed jogger cuffs and ease the fabric
      // over the knees. Keep the boot opening and the hip seam welded.
      const cuff=1-smoothstep(y,.15,.25);
      const knee=1-smoothstep(Math.abs(y-.51),.056,.20);
      const crease=Math.cos(79*y+24*x-16*z);
      const pad=1-.23*cuff+(.12+.068*crease)*knee;
      position.setXYZ(i,Math.sign(x)*.10+(x-Math.sign(x)*.10)*pad,y,.055+(z-.055)*pad);
      uv.setY(i,uv.getY(i)+.16*crease*knee-.15*cuff);
      continue;
    }
    if(slot!==1 && slot!==4 && slot!==5) continue;
    if (slot===5 && reach>.51) {
      // The cuff shares its inner rim with the sleeve and its outer rim
      // with the glove. Preserve coincident vertices at both joins.
      uv.setXY(i,4.5/8,.27+.11*cos(460*reach));
      continue;
    }
    const fall=(1-smoothstep(Math.abs(x),.14,.19))*(1-smoothstep(y,1.35,1.51));
    const rib=.052*cos(y*60+x*18);
    position.setXYZ(i,x*(1+.075*fall),y,z+fall*(z-.045)*(.059+rib));
    uv.setXY(i,1.5/8,uv.getY(i)+rib*fall);
  }
  return fitted;
}

// The hood follows the head while the lower cowl, cord tips and stitching
// follow the chest. Their overlapping rims remain closed as the neck turns.
function raisedHood() {
  const {panel,finish}=accessory('Marcher · raised hood');
  function hood(u:number,v:number,offset=0):[number,number,number] {
    const brow=smoothstep(v,.566,.714);
    const opening=(.65+.42*smoothstep(v,.25,.53))*(1-brow);
    const a=opening+(2*PI-2*opening)*u;
    const dome=Math.max(0,(v-.58)/.42)*PI*.5;
    const radius=cos(dome)*(.66+.34*smoothstep(v,0,.24))*(1+.034*sin(a*8+v*7)*(1-v)+offset);
    const height=-.082+.375*Math.min(v,.58)+.136*sin(dome)-.005*cos(a*3)*(1-v);
    return [.143*sin(a)*radius, height, (.171+.018*brow)*cos(a)*radius-.017];
  }
  panel(28,18,0x222329,(u,v)=>hood(u,v));
  for(const side of [-1,1]) {
    const edge=(u:number)=>side===1?u:1-u;
    panel(2,16,0x454448,(u,v)=>hood(edge(u*.016),v*.715,.016));
    panel(1,16,0x131418,(u,v)=>hood(edge(.018+u*.011),v*.715,.011));
  }
  panel(1,16,0x39383c,(u,v)=>hood(.496+.008*u,v,.01));

  // The elastic band has to cross the outside of the hood, not vanish
  // into the temples. Keep the adjuster and piping in the hood's draw.
  function strap(u:number,v:number,extra=0):[number,number,number] {
    const a=1.025+(2*PI-2.05)*u;
    const y=.117+(.5-v)*.046-.008*cos(a);
    const edge=1-smoothstep(Math.min(u,1-u),0,.065);
    const r=1-.047*edge+.023*sin(8*a+3.65)+extra;
    return [.145*sin(a)*r,y,.174*cos(a)*r-.017+.024*edge];
  }
  panel(40,3,0x14181e,(u,v)=>strap(u,v));
  for(const v0 of [.08,.85])
    panel(40,1,0x555e69,(u,v)=>strap(u,v0+.064*v,.009));
  for(const sign of [-1,1]){
    const side=(u:number)=>sign<0?1-u:u;
    panel(6,5,0x383e46,(u,v)=>strap(side(.021+.074*u),v*1.19-.095,.017+.014*sin(PI*u)));
    for(const offset of [.03,.072])panel(2,2,0x101114,(u,v)=>strap(side(offset+.014*u),.08+.84*v,.036));
    for(let i=0;i<3;i++)panel(2,1,0x4a4d55,(u,v)=>wrap(.5+sign*(.13+.086*u),.631-.047*i+.03*u+.016*v,.002));
  }

  // A separate inner knit surface smooths over the jaw, lips and nose
  // beneath the mirrored lens. Both layers share the hood's head socket
  // and draw. The long lower edge tucks into the moving chest collar.
  function wrap(u:number,v:number,padding=0):[number,number,number] {
    const a=(u-.5)*3.53, front=Math.max(0,cos(a));
    const bridge=front**17, cheek=smoothstep(v,.15,.86);
    const gather=sin(24*v+3*front+.45*sin(4*a))*.0045*(1-.55*cheek);
    const depth=.098+.027*smoothstep(v,.08,.54)+gather+padding;
    const nose=.017*bridge*smoothstep(v,.58,.85);
    return [(.085+.021*cheek+gather+padding)*sin(a),
      -.117+v*(.205+.018*bridge+.007*(1-front))+.004*sin(2*a)*(1-v),
      .012+depth*cos(a)+nose];
  }
  panel(24,13,0x1b1c22,(u,v)=>wrap(u,v));
  panel(24,1,0x393b42,(u,v)=>wrap(u,.956+.021*v,.0013));
  for (const sign of [-1,1]) {
    // Double-stitched diagonal darts shape the panels over the cheeks.
    panel(1,8,0x292b32,(u,v)=>wrap(.5+sign*(.29-.202*v+.005*u),.33+.59*v,.0015));
  }
  panel(20,5,0x1b1c22,(u,v)=>{
    const a=(u-.5)*3.45, r=1-.18*v*v;
    return [.108*sin(a)*r,.135+.086*v+.003*cos(a*3),.009+.132*cos(a)*r];
  });
  return finish();
}

function sweatshirtCollar() {
  const {panel,finish}=accessory('Marcher · hoodie collar');
  function foldAt(u:number,v:number,extra=0):[number,number,number] {
    const a=2*PI*u, depth=cos(a);
    const radius=1+.19*sin(PI*v)+.04*cos(a*6+v*7)+extra;
    return [.147*sin(a)*radius,.063+.127*v-.056*depth-.069*(1-v)*depth*depth,.134*depth*radius];
  }
  panel(28,8,0x222329,(u,v)=>foldAt(u,v));
  panel(28,6,0x191b22,(u,v)=>{
    const [x,y,z]=foldAt(u,v);
    return [x*.81,y-.057,z*.83];
  });
  panel(28,1,0x3c3c40,(u,v)=>foldAt(u,.77+.053*v,.011));
  for(const side of [-1,1]) {
    function cord(u:number,v:number,width:number):[number,number,number] {
      const a=PI*2*u;
      return [side*(.044+.012*sin(v*4)) + width*sin(a),
        .118-(side<0?.217:.193)*v,.123+.067*smoothstep(v,0,.36)-.022*v+width*cos(a)];
    }
    panel(6,7,0x96938e,(u,v)=>cord(u,v,.0034));
    panel(6,1,0xb3222c,(u,v)=>cord(u,.88+.12*v,.0051));
  }
  return finish();
}

// Tailor the local copy in bind space. The athlete's normalized, quantized
// coordinates become metres only after the skin transform. Keep her original
// head, hands and textures and reuse the same weighting for sleeves and boots.
function uniform(source:T.Group) {
  const body=source.getObjectByName('Superhero_Female');
  if (!(body instanceof T.SkinnedMesh) || Array.isArray(body.material)) return;
  source.updateMatrixWorld(true);
  const hair=source.getObjectByName('Hair_Buns');
  const brows=source.getObjectByName('Eyebrows');
  if (brows instanceof T.SkinnedMesh) {
    brows.material=brows.material.clone();
    brows.material.color.set(0x693f26);
  }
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
function volunteer(source:T.Group,face:T.Mesh,ribbon:T.Mesh,curls:T.Mesh) {
  const model=clone(source);
  model.name='Shamikuqet';
  model.rotation.y=PI;
  const limbs=humanoidBoneGroups(model);
  const bones=limbs[0];
  bones.get('head')!.add(face.clone());
  const wrist=bones.get('righthand')!;
  wrist.add(ribbon.clone());
  const locks=curls.clone(), buns=model.getObjectByName('Hair_Buns');
  bones.get('head')!.add(locks);
  function fit(id:number,blonde:boolean) {
    locks.visible=blonde;
    if (buns) buns.visible=!blonde;
    if (blonde) model.scale.set(.835,.907,.866);
    else model.scale.setScalar(id%2?.962:1);
  }
  const hips=bones.get('hips')!, head=bones.get('head')!, back=bones.get('spine1')!;
  const origin=hips.position.clone();
  const rotations=[back,head];
  for(const side of sides) for (const part of ['arm','forearm','hand','upleg','leg','foot']) rotations.push(bones.get(side+part)!);
  const grip:T.Bone[]=[];
  for(const digit of ['index','middle','ring','pinky']) for(const n of [1,2,3]) {
    const bone=bones.get('righthand'+digit+n);
    if (bone) {grip.push(bone);rotations.push(bone);}
  }
  // +Y points along the fingers in the athlete hand. Turn the thumb up
  // and close the fingers toward the palm as the bottle is lifted.
  const palm=new T.Quaternion(0,Math.SQRT1_2,Math.SQRT1_2,0);
  const rest=rotations.map(b=>b.quaternion.clone());
  const point = new T.Vector3(), footRotation = new T.Quaternion();
  const copies:{joint:T.Bone;hair:T.Bone}[]=[];
  // GLTFLoader suffixes the second armature's names. Match the moving
  // ancestors of the bun socket once rather than renaming animated bones.
  for (const joint of [hips, back, head]) {
    const hair = model.getObjectByName(joint.name+'_1');
    if (hair instanceof T.Bone) copies.push({joint,hair});
  }
  function pose(status:Rescue, time:number, stride:number, phase:number, fall:number, calm:boolean, rinse=false, collapsed=false) {
    const eyes=smoothstep(status.eyeSting ?? 0,0,.4)*(1-fall);
    const hurt=smoothstep(status.injury ?? 0,0,.4)*(1-fall);
    const aid=(status.aiding ?? 0)*(1-fall)*(1-eyes);
    const reach=calm?0:sin(time*5.5)*aid;
    const gait=stride*(1-fall)*(1-aid);
    const kneel=collapsed ? aid : 0;
    const lift=rinse ? aid : 0;
    const drop=.15*aid+.35*kneel-.11*lift+.53*fall+.07*hurt+.022*gait*(1-cos(phase*2));
    for(let i=0;i<rotations.length;i++) rotations[i].quaternion.copy(rest[i]);
    hips.position.copy(origin);
    // The asset root has a -90 degree X rotation, so hip height is local Z.
    hips.position.z-=drop;
    back.rotateX(.32*aid+.14*kneel-.21*lift+.41*fall+.19*hurt+.025*reach);
    head.rotateX(.1*aid+.15*kneel-.23*lift+.15*eyes-.11*fall);
    model.updateWorldMatrix(true,true);
    for (const side of sides) {
      const s=side==='left'?1:-1;
      const foot=bones.get(side+'foot')!;
      foot.getWorldQuaternion(footRotation);
      point.set(.112*s,.072+Math.max(0,s*cos(phase))*.094*gait,-.076+s*(sin(phase)*.237*gait+.085*aid));
      point.z+=s<0 ? -.41*kneel : .24*kneel;
      solveHumanoidLimb(model,bones,side,model.localToWorld(point),true);
      foot.quaternion.copy(foot.parent!.getWorldQuaternion(pointRotation).invert().multiply(footRotation));
      if (s<0 && kneel) foot.rotateX(1.11*kneel);
      point.set(s*.217, .95-drop+.048*gait, .02-s*.19*gait*sin(phase));
      if (aid) {
        point.x=lerp(point.x,s*.158,aid);
        point.y=lerp(point.y,1.2-s*.142+.031*reach,aid)-.53*kneel+(s<0?.155:.085)*lift;
        point.z=lerp(point.z,.545,aid)+.067*kneel-.114*lift;
        if (s<0) point.x+=.049*lift;
      }
      if (eyes && s<0) {
        point.x=lerp(point.x,-.077,eyes);
        point.y=lerp(point.y,1.57-drop,eyes);
        point.z=lerp(point.z,.21,eyes);
      }
      point.z+=.35*fall;
      solveHumanoidLimb(model,bones,side,model.localToWorld(point));
    }
    if (lift) {
      model.getWorldQuaternion(footRotation).multiply(palm);
      wrist.quaternion.slerp(wrist.parent!.getWorldQuaternion(pointRotation).invert().multiply(footRotation),lift);
      for(let i=0;i<grip.length;i++) grip[i].rotateX((i%3===0?.82:1.01)*lift);
    }
    for (const {joint,hair} of copies) {
      hair.position.copy(joint.position);
      hair.quaternion.copy(joint.quaternion);
    }
  }
  const pointRotation = new T.Quaternion();
  function support(shoulder:T.Bone,weight:number) {
    shoulder.getWorldPosition(point);
    model.worldToLocal(point);
    point.z-=.104;
    point.y+=.025;
    wrist.getWorldPosition(target).lerp(model.localToWorld(point),weight);
    solveHumanoidLimb(model,bones,'right',target);
  }
  const target=new T.Vector3();
  return {model,pose,wrist,fit,support};
}

// Ownership stays with loadCrowd's existing single resource collection.
// Return rare helper rigs to a pool as the camera culls them. Never allocate
// a second concurrent renderer, mixer or crowd simulation for helpers.
export function crowdWardrobe(source:T.Group|undefined, owned:T.Object3D[]) {
  const face=faceScarf(), ribbon=wristRibbon();
  let shared:Headgear | undefined;
  const borrowed=new Set<T.Group>();
  const hood=raisedHood(), collar=sweatshirtCollar();
  let jacketPattern:T.BufferGeometry|undefined;
  let rainPattern:T.BufferGeometry|undefined;
  const slickers=new Map<number,T.MeshPhongMaterial>();
  const coveredBody=new Map<T.BufferGeometry,T.BufferGeometry>();
  // Three small luminous wristbands share one unlit material. They read
  // clearly at dusk without adding a point light or a flashing effect.
  const band=new T.Mesh(new T.CylinderGeometry(.047,.048,.035,14,1,true).translate(0,-.022,0),
    new T.MeshBasicMaterial({color:0xffe4a1, toneMapped:false, side:T.DoubleSide}));
  band.name='Marcher · light band';
  owned.push(hood,collar,band);
  const pool:ReturnType<typeof volunteer>[]=[];
  let curls:T.Mesh|undefined;
  owned.push(face,ribbon);
  if (source) {uniform(source); owned.push(source);}
  function outfitFor(group:T.Group,frame:T.Group,bones:JointMap,storyTone?:number) {
    const body=frame.getObjectByName('Marcher') as T.SkinnedMesh | undefined;
    const original=body?.geometry;
    let helper:ReturnType<typeof volunteer> | undefined;
    let gear:ReturnType<typeof protectiveWear>|undefined;
    let jacket:T.SkinnedMesh|undefined;
    let raincoat:T.SkinnedMesh|undefined;
    function coat(tone:number) {
      if (!body || (tone!==0 && tone!==3)) return;
      rainPattern ??= streetJacket(body.skeleton,true);
      let material=slickers.get(tone);
      if(!material) {
        material=new T.MeshPhongMaterial({
          vertexColors:true, side:T.DoubleSide, specular:0x333f46, shininess:35,
          color:tone===0 ? 0x708aa5 : 0x678879
        });
        slickers.set(tone,material);
        owned.push(new T.Mesh(rainPattern,material));
      }
      if (!raincoat) {
        raincoat=new T.SkinnedMesh(rainPattern,material);
        raincoat.name='Marcher · raincoat';
        raincoat.userData.outerwear=true;
        raincoat.bind(body.skeleton,body.bindMatrix);
        raincoat.boundingSphere=body.boundingSphere;
      }
      raincoat.material=material;
      body.add(raincoat);
    }
    function protect(hooded:boolean) {
      if (!shared) return;
      if (!gear) {
        gear=protectiveWear(shared);
        borrowed.add(gear.rig);
      }
      gear.equip(hooded);
      bones.get('head')!.add(gear.rig);
    }
    function storyClothes() {
      if (storyTone==null) return;
      coat(storyTone);
      protect(false);
    }
    storyClothes();
    let scarf:T.Mesh|undefined;
    let wrist:T.Mesh|undefined;
    let lightBand:T.Mesh|undefined;
    let hoodTop:T.Mesh|undefined, neck:T.Mesh|undefined;
    function clear(story=false) {
      frame.visible=true;
      raincoat?.removeFromParent();
      if (body && original) body.geometry=original;
      gear?.rig.removeFromParent();
      scarf?.removeFromParent();
      wrist?.removeFromParent();
      lightBand?.removeFromParent();
      hoodTop?.removeFromParent();
      jacket?.removeFromParent();
      neck?.removeFromParent();
      if (helper) {
        helper.model.removeFromParent();
        pool.push(helper);
        helper=undefined;
      }
      if(story) storyClothes();
    }
    function assign(id:number, isHelper:boolean, frontRow?:number|null, part?:string, blonde=false) {
      clear();
      if (isHelper && source) {
        helper=pool.pop();
        if (!helper) {
          curls ??= goldenCurls();
          helper=volunteer(source,face,ribbon,curls);
          owned.push(helper.model);
        }
        helper.fit(id,blonde);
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
      const featured=frontRow!=null && Number.isInteger(frontRow) && frontRow>=0;
      if(featured) {
        if (body && original) {
          let fitted=coveredBody.get(original);
          if (!fitted) {
            fitted=hoodedBody(original);
            coveredBody.set(original,fitted);
            // Only retain geometry. The active palette is borrowed from
            // dynamicCast and is released there when the tiers reset.
            owned.push(new T.Mesh(fitted,hood.material),new T.Mesh(original,hood.material));
          }
          body.geometry=fitted;
          if (!jacketPattern) {
            jacketPattern=streetJacket(body.skeleton);
            owned.push(new T.Mesh(jacketPattern,hood.material));
          }
          if (!jacket) {
            jacket=new T.SkinnedMesh(jacketPattern,hood.material);
            jacket.name='Marcher · black zip jacket';
            jacket.bind(body.skeleton,body.bindMatrix);
            jacket.boundingSphere=body.boundingSphere;
          }
          body.add(jacket);
        }
        neck ??= collar.clone();
        bones.get('chest')?.add(neck);
        if (part==='light') {
          lightBand ??= band.clone();
          bones.get('righthand')?.add(lightBand);
        }
        hoodTop ??= hood.clone();
        head.add(hoodTop);
      }
      if(!featured && storyTone!=null) coat(marchColour(id));
      protect(featured);
    }
    return {assign,clear,rinse:(elapsed:number)=>gear?.rinse(elapsed),get volunteer(){return helper;}};
  }
  outfitFor.shareHeadgear=(models:Headgear)=>{shared=models;};
  outfitFor.detach=()=>{
    // Remove even active pieces before the crowd's recursive disposal.
    for (const rig of borrowed) rig.removeFromParent();
    borrowed.clear();
    coveredBody.clear();
    pool.length=0;
    shared=undefined;
  };
  return outfitFor;
}

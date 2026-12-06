import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const CAST=[
  {skin:0xc08360,hair:0x282331,top:0xe78060,trim:0xffbd73,pants:0x334665,style:0},
  {skin:0x956044,hair:0x241f2a,top:0x55a8a4,trim:0xb5e7cf,pants:0x273f59,style:1},
  {skin:0xe1ad84,hair:0x634337,top:0x8a71bd,trim:0xe8bd84,pants:0x34334d,style:2},
  {skin:0x7e513c,hair:0x272031,top:0xe6af51,trim:0xffdd92,pants:0x4a4056,style:3},
  {skin:0xc99880,hair:0x392735,top:0x6488c8,trim:0xb9d7e7,pants:0x323853,style:4},
  {skin:0xe8b690,hair:0x583a37,top:0x75ac88,trim:0xe1dca1,pants:0x3c4c58,style:5}
];
const TURI={skin:0xc88f70,hair:0x27242d,top:0x354159,trim:0xbb6161,pants:0x343d50,style:6};
const TURI_OUTFITS={
  navy:[0x33496b,0x262c37],olive:[0x546045,0x403e35],
  stone:[0x6b6462,0x424b54],ember:[0x8d5645,0x373140]
};
const ROYALE_ORDER=['royale-adrian','royale-maya','royale-operator','royale-tactical','royale-polish'];
const UNIFORMS={police:[0x2e4c76,0xc3d5ef],soldier:[0x596e59,0xe0cb85]};
const SHOE=0x262538,WHITE=0xfff1d9,INK=0x30334e;
function stableSeed(id){
  let n=2166136261;
  for(const c of String(id))n=Math.imul(n^c.charCodeAt(0),16777619);
  return n>>>0;
}
export function cartoonHumanProfile(id,role='civilian',isTuri=false,outfit='original'){
  const hash=stableSeed(id),roster=ROYALE_ORDER.indexOf(id);
  const base=isTuri?TURI:CAST[roster===-1?hash%CAST.length:roster],uniform=UNIFORMS[role];
  const garment=isTuri?(TURI_OUTFITS[outfit]??(outfit.includes('ember')?TURI_OUTFITS.ember:undefined)):undefined;
  return {...base,top:garment?.[0]??uniform?.[0]??base.top,pants:garment?.[1]??base.pants,trim:uniform?.[1]??base.trim,
    role:isTuri?'turi':role,width:isTuri?1:0.9+((hash>>>8)%9)/40};
}
export function buildCartoonHuman(id,role='civilian',isTuri=false,outfit='original'){
  const look=cartoonHumanProfile(id,role,isTuri,outfit);
  const root=new T.Group();root.name='procedural-cartoon-human';
  root.userData.cartoonHuman=true;
  const bones=[],parts=[],color=new T.Color(),world=new T.Vector3();
  const bone=(parent,name,x,y,z=0)=>{
    const b=new T.Bone();
    b.name=name;b.position.set(x,y,z);parent.add(b);
    bones.push(b);return b;
  };
  const hips=bone(root,'hips',0,.91);
  const spine=bone(hips,'spine',0,.17);
  const chest=bone(spine,'spine1',0,.22);
  const neck=bone(chest,'neck',0,.12);
  const head=bone(neck,'head',0,.11);
  const joints=[];
  for(const [side,sign] of [['left',1],['right',-1]]){
    const shoulder=bone(chest,side+'shoulder',sign*.16*look.width,.015);
    const arm=bone(shoulder,side+'arm',sign*.085*look.width,0);
    const fore=bone(arm,side+'forearm',sign*.045,-.245,.017);
    const hand=bone(fore,side+'hand',sign*.012,-.215,.029);
    const thigh=bone(hips,side+'upleg',sign*.11*look.width,0);
    const leg=bone(thigh,side+'leg',0,-.416,.014);
    const foot=bone(leg,side+'foot',0,-.414,-.014);
    joints.push({sign,arm,fore,hand,thigh,leg,foot});
  }
  root.updateMatrixWorld(true);
  const part=(b,g,x,y,z,sx,sy,sz,tone)=>{
    b.getWorldPosition(world);
    g.scale(sx,sy,sz);g.translate(world.x+x,world.y+y,world.z+z);
    const n=g.attributes.position.count,indices=new Uint16Array(n*4),weights=new Float32Array(n*4),rgb=new Float32Array(n*3);
    color.setHex(tone);
    const iBone=bones.indexOf(b);
    for(let i=0;i<n;i++){
      indices[i*4]=iBone;weights[i*4]=1;
      const painted=Math.max(.89,Math.min(1.08,1+(g.attributes.position.getY(i)-world.y-y)/(sy||1)*.18));
      rgb[i*3]=color.r*painted;rgb[i*3+1]=color.g*painted;rgb[i*3+2]=color.b*painted;
    }
    g.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
    g.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
    g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
  };
  const oval=(b,x,y,z,sx,sy,sz,c,w=10,h=6)=>part(b,new T.SphereGeometry(.5,w,h),x,y,z,sx,sy,sz,c);
  const box=(b,x,y,z,sx,sy,sz,c)=>part(b,new T.BoxGeometry(1,1,1),x,y,z,sx,sy,sz,c);
  const column=(b,x,y,z,sx,sy,sz,c)=>{
    part(b,new T.CylinderGeometry(.49,.39,1,8),x,y,z,sx,sy,sz,c);
  };
  // Layered silhouette with one draw call. The narrow waist keeps arms
  // readable on a phone even when the avatar is only a few pixels wide.
  oval(hips,0,.035,0,.39*look.width,.26,.255,look.pants);
  oval(spine,0,.055,0,.426*look.width,.43,.275,look.top);
  oval(chest,0,-.027,0,.445*look.width,.225,.278,look.top);
  column(neck,0,-.02,0,.14,.14,.135,look.skin);
  box(spine,0,-.11,.103,.354*look.width,.044,.056,SHOE);
  box(chest,-.091,.013,.142,.103,.064,.016,look.trim);
  box(chest,-.091,.013,.153,.055,.017,.01,WHITE);
  if(isTuri)box(spine,0,.032,.134,.027,.252,.017,INK);
  oval(head,0,.062,0,.294,.359,.277,look.skin);
  for(const sign of [-1,1]){
    oval(head,sign*.146,.049,.005,.054,.101,.052,look.skin,6,4);
    oval(head,sign*.052,.074,.132,.056,.039,.023,WHITE,8,5);
    oval(head,sign*.052,.074,.145,.024,.028,.012,INK,6,4);
    oval(head,sign*.052,.110,.138,.062,.013,.015,look.hair,6,3);
  }
  oval(head,0,.034,.137,.066,.057,.054,look.skin,8,5);
  if(look.style===6||look.style===2){
    oval(head,0,-.059,-.002,.251,.117,.254,look.hair,10,5);
    box(head,0,-.048,.123,.068,.012,.015,look.skin);
  }else box(head,0,-.042,.125,.063,.012,.012,0x714a45);
  if(role==='police'||role==='soldier'||look.style===3){
    const cap=role==='police'?look.top:role==='soldier'?0x647b5a:look.trim;
    oval(head,0,.184,-.013,.302,.13,.295,cap);
    box(head,0,.145,.112,.255,.024,.164,cap);
  }else{
    oval(head,0,.165,-.031,.304,look.style===1?.164:.129,.284,look.hair);
    if(look.style===1||look.style===5)oval(head,.01,.085,-.116,.235,.27,.109,look.hair);
    if(look.style===4)oval(head,-.038,.234,-.053,.156,.098,.152,look.hair);
  }
  for(const {sign,arm,fore,hand,thigh,leg,foot} of joints){
    oval(arm,sign*.009,-.084,.003,.162,.255,.17,look.top,8,5);
    oval(fore,0,-.077,.012,.14,.233,.126,look.top,8,5);
    box(fore,0,-.183,.011,.11,.042,.107,look.trim);
    oval(hand,0,-.037,.006,.112,.151,.105,look.skin,8,5);
    oval(hand,-sign*.042,-.022,.032,.045,.067,.059,look.skin,6,4);
    column(thigh,0,-.184,.01,.189,.416,.201,look.pants);
    oval(leg,0,-.15,.012,.171,.388,.177,look.pants,8,5);
    box(leg,0,-.312,.014,.137,.083,.14,SHOE);
    oval(foot,0,-.035,.062,.166,.126,.28,SHOE,8,5);
    box(foot,0,-.072,.058,.132,.035,.199,0x454451);
  }
  const geometry=mergeGeometries(parts);
  for(const p of parts)p.dispose();
  if(!geometry)throw Error('Unable to assemble procedural human geometry');
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.91,metalness:0,flatShading:false});
  const skin=new T.SkinnedMesh(geometry,material);
  skin.name='procedural-cartoon-skin';skin.castShadow=true;skin.receiveShadow=true;
  skin.frustumCulled=false;root.add(skin);root.updateMatrixWorld(true);
  skin.bind(new T.Skeleton(bones));
  skin.computeBoundingBox();skin.computeBoundingSphere();
  return root;
}

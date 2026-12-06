import * as T from 'three';

type Vehicle = {model?:string;bikeType?:string;forceVehicle?:string;racingAsset?:string;collectionVehicle?:string;livery?:number};
type Size = {length:number;width:number};
export type CartoonVehicleKind = 'sedan'|'sport'|'utility'|'bike'|'bicycle'|'kart'|'bus';
export type CartoonVehicleProfile = Size & {kind:CartoonVehicleKind;color:number;key:string};
const COLOR=[0xe16956,0x72a88d,0xfbc267,0x699fe1,0xe3a0bf,0x8c87ba,0x63b8bb,0xece0c6];
function colorKey(key:string){let hash=0;for(let i=0;i<key.length;i++)hash=(Math.imul(hash,31)+key.charCodeAt(i))>>>0;return COLOR[hash%COLOR.length];}

export function cartoonVehicleProfile(car:Vehicle,{length,width}:Size):CartoonVehicleProfile {
 const model=car.model??'sedan', mobility=car.bikeType??model;
 const kind:CartoonVehicleKind=model==='tirana-bus'?'bus':car.racingAsset?'kart':
  /bicycle|mtb|cycle-city/.test(mobility)?'bicycle':
  /bike|scooter|motorcycle|moped/.test(mobility)?'bike':
  /sport|super|coupe/.test(model)?'sport':/van|truck|suv/.test(car.forceVehicle??model)?'utility':'sedan';
 const color=kind==='bus'?[0x537ac8,0x298d82,0xcb7041][Math.max(0,Math.floor(car.livery??0)%3)]:
  model==='taxi'?0xfbd043:car.forceVehicle||model==='police'?0x455574:colorKey(car.racingAsset??car.collectionVehicle??mobility);
 return {kind,color,length,width,key:['cartoon-road',kind,color,length,width].join(':')};
}

/** Collision is owned by the existing sim. The visual shell uses those same
 * lengths and widths; the renderer's existing centered axle rig rolls the tires. */
export function cartoonGroundVehicle(profile:CartoonVehicleProfile){
 const {kind,color,length:d,width:w}=profile;
 const g=new T.Group();g.name=profile.key;g.userData.proceduralGroundVehicle=true;
 const paint=new T.MeshStandardMaterial({color,roughness:.84,flatShading:false});
 const trim=new T.MeshStandardMaterial({color:0x344865,roughness:.88,flatShading:true});
 const glass=new T.MeshStandardMaterial({color:0x547e9b,roughness:.84,flatShading:true});
 const tire=new T.MeshStandardMaterial({color:0x263343,roughness:1,flatShading:true});
 const rim=new T.MeshStandardMaterial({color:0xc6d7de,roughness:.81,flatShading:true});
 const warm=new T.MeshStandardMaterial({color:0xffecc3,emissive:0xb9894c,emissiveIntensity:.2,roughness:.85});
 const red=new T.MeshStandardMaterial({color:0xe8595a,roughness:.85});
 const wheelR=kind==='bus'?.51:kind==='kart'?.23:/bike|bicycle/.test(kind)?d*.16:.34;
 const box=(parent:T.Group,m:T.Material,sx:number,sy:number,sz:number,x:number,y:number,z:number)=>{
  const v=new T.Mesh(new T.BoxGeometry(sx,sy,sz),m);v.position.set(x,y,z);v.receiveShadow=true;v.castShadow=true;parent.add(v);return v;
 };
 const sw=kind==='bus'?.26:kind==='kart'?.2:kind==='bicycle'?.064:kind==='bike'?.14:.20;
 const tireGeo=new T.CylinderGeometry(wheelR,wheelR,sw,12).rotateZ(Math.PI/2);
 const hubGeo=new T.CylinderGeometry(wheelR*.58,wheelR*.58,sw*1.1,8).rotateZ(Math.PI/2);
 const wheel=(parent:T.Group,x:number,z:number,front=false)=>{
  const steer=new T.Group();steer.position.set(x,wheelR,z);parent.add(steer);
  const pivot=new T.Group();pivot.userData.rollingWheel={axis:[1,0,0],radius:wheelR,front};steer.add(pivot);
  const body=new T.Mesh(tireGeo,tire),hub=new T.Mesh(hubGeo,rim);body.castShadow=true;body.receiveShadow=true;pivot.add(body,hub);
 };
 const chassis=(parent:T.Group,m:T.Material,wide:number,h:number,deep:number,y:number,z:number)=>{
  const bevel=Math.min(.043,wide*.055,h*.13);
  const x=wide/2-bevel, l=deep/2-bevel, a=Math.min(.20,wide*.18,deep*.12);
  const shape=new T.Shape([[-x+a,-l],[x-a,-l],[x,-l+a],[x,l-a],[x-a,l],[-x+a,l],[-x,l-a],[-x,-l+a]].map(p=>new T.Vector2(...p as [number,number])));
  const geo=new T.ExtrudeGeometry(shape,{depth:h-2*bevel,steps:1,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1}).rotateX(-Math.PI/2);
  const m3=new T.Mesh(geo,m);m3.position.set(0,y+bevel,z);m3.castShadow=true;m3.receiveShadow=true;parent.add(m3);
 };
 const cabin=(parent:T.Group,wide:number,deep:number,y:number,height:number,z:number)=>{
  const x=wide/2,l=deep/2,rx=x*.82,rl=l*.72;
  const geo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([
   -x,y,z-l, x,y,z-l, x,y,z+l, -x,y,z+l,
   -rx,y+height,z-rl,rx,y+height,z-rl,rx,y+height,z+rl,-rx,y+height,z+rl
  ],3));
  geo.setIndex([0,4,1,1,4,5,1,5,2,2,5,6,2,6,3,3,6,7,3,7,0,0,7,4,4,7,5,5,7,6]);
  geo.computeVertexNormals();
  const shape=new T.Mesh(geo,glass);shape.castShadow=true;shape.receiveShadow=true;parent.add(shape);
  box(parent,paint,rx*2+.02,.07,rl*2+.02,0,y+height+.022,z);
 };
 if(kind==='bicycle'||kind==='bike'){
  const f=d*.33,seat=kind==='bicycle'?1:.83;
  wheel(g,0,f,true);wheel(g,0,-f);
  const beam=(from:T.Vector3,to:T.Vector3,r:number,m:T.Material)=>{
   const delta=to.clone().sub(from),mesh=new T.Mesh(new T.CylinderGeometry(r,r,delta.length(),7),m);
   mesh.position.copy(from).lerp(to,.5);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());mesh.castShadow=true;g.add(mesh);
  };
  const back=new T.Vector3(0,wheelR,-f),front=new T.Vector3(0,wheelR,f),mid=new T.Vector3(0,.43,0),post=new T.Vector3(0,seat,-.22),head=new T.Vector3(0,seat+.15,f*.65);
  beam(back,mid,.038,paint);beam(mid,post,.038,paint);beam(back,post,.045,paint);beam(post,head,.044,paint);beam(head,front,.047,trim);
  box(g,trim,Math.min(.26,w*.62),.075,.28,0,seat+.03,-.22);
  box(g,trim,w*.83,.055,.06,0,seat+.15,f*.65);
  if(kind==='bike'){
   chassis(g,paint,w*.72,.24,d*.27,seat-.37,.10);
   box(g,warm,.19,.13,.1,0,seat-.08,f*.79);
  }
 }else if(kind==='bus'){
  const joint=new T.Group();joint.name='cartoon-bus-joint';g.add(joint);
  const section=(parent:T.Group,dir:number)=>{
   const len=d*.495,z=dir*len/2;
   chassis(parent,paint,w,1.03,len,.48,z);
   chassis(parent,glass,w*.98,1.36,len*.985,1.51,z);
   chassis(parent,paint,w*.97,.20,len*.98,2.87,z);
   for(const x of [-w*.48,w*.48])for(const k of [.21,.39,.62,.80]){
    box(parent,paint,.09,1.36,.09,x,2.14,dir*k*len);
   }
  };
  section(g,1);section(joint,-1);
  for(const x of [-w*.41,w*.41]){wheel(g,x,d*.32,true);wheel(joint,x,-d*.25);wheel(joint,x,-d*.37);}
  chassis(g,trim,w*.95,2.55,d*.021,.38,0);
  for(const x of [-w*.31,w*.31])box(g,warm,.31,.14,.08,x,.92,d*.493);
  for(const x of [-w*.31,w*.31])box(joint,red,.24,.14,.08,x,.92,-d*.493);
 }else if(kind==='kart'){
  chassis(g,paint,w*.76,.18,d*.96,.16,0);
  chassis(g,paint,w*.50,.23,d*.24,.28,d*.28);
  box(g,trim,w*.34,.15,d*.22,0,.35,-d*.12);
  const seat=box(g,trim,w*.34,.3,.09,0,.53,-d*.19);seat.rotation.x=-.19;
  box(g,trim,w*.70,.085,.21,0,.54,-d*.37);
  for(const x of [-w*.39,w*.39]){wheel(g,x,d*.32,true);wheel(g,x,-d*.31);}
 }else{
  const utility=kind==='utility',sport=kind==='sport';
  const sill=.23,top=utility?.99:sport?.72:.83;
  chassis(g,paint,w*.97,top-sill,d*.97,sill,0);
  cabin(g,w*.86,d*(utility?.69:.56),top,utility?.71:sport?.41:.54,-d*.048);
  chassis(g,trim,w*.95,.14,d*.96,.3,0);
  for(const x of [-w*.408,w*.408]){wheel(g,x,d*.315,true);wheel(g,x,-d*.315);}
  for(const x of [-w*.33,w*.33]){
   box(g,warm,w*.21,.14,.09,x,top-.15,d*.48);
   box(g,red,w*.17,.135,.09,x,top-.15,-d*.48);
  }
  if(sport)box(g,trim,w*.80,.085,d*.11,0,top+.19,-d*.40);
 }
 return g;
}

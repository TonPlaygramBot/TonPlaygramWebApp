import {unitTwoDoor, type BusinessDoor} from '../tirana-street-life/businessDoor.mjs';
import {createByrektorePair} from './byrektorePair';
import {EastBalconies} from './eastBalconies';
import {VJOSA_HOST} from './eastFronts';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {lejLajFrontage} from './lejLajFrontage.mjs';
import {mountPikLotiFacade} from './pikLotiFacade';
import {PIK_LOTI_ID} from './pikLotiVolume.mjs';
import {mountLamceFrontage} from './lamceFrontage';
import {BIG_LONDON_BUILDING,bigLondonClearance,mountBigLondonFacade} from './bigLondonFacade';
import {mountTabakeveMasonry} from './tabakeveMasonry';
import {tabakeveArchTexture,tintTabakeveArchStone} from './tabakeveArchFinish';
import {createQuarterCassetteSample} from './shutterCassetteSample';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {QUARTER} from './quarterData.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {petroNiniFrontages} from './petroNiniFrontages.mjs';
import {petroMarketRow,petroMarketSteps,petroVjosaBay,PETRO_VJOSA_ID,type MarketBay} from './petroMarketRow.mjs';
import {todiSparFrontages} from './todiSparFrontages.mjs';
import {petroTodiBlockFacades,petroTodiBlockParts} from './petroTodiBlocks.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {BRIDGE,BRIDGE_CURB,bridgeDeckHeight,bridgeDeckSections,currentQuarterFacadeBuildings,quarterFacadeParts} from './quarterCore.mjs';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
/** Additional local architecture, not another set of building shells. Static
 * street identities retain their existing owner. Repeated details are instanced. */
const PETRO_TODI=petroTodiBlockFacades(NEIGHBOURHOOD.buildings).map(b=>({...b,parts:petroTodiBlockParts(b)}));
const TREATMENT_IDS=new Set(PETRO_TODI.map(b=>b.id));
const CURRENT_QUARTER_FACADES=currentQuarterFacadeBuildings(QUARTER.buildings,WORLD.buildings);
export class TabakeveQuarterLayer {
 readonly group=new T.Group();
 readonly bridge=new T.Group();
 readonly ownsTodiSpar:boolean;
 readonly ownsLejLaj:boolean;
 readonly ownsVjosa:boolean;
 get ownsLamce(){return this.lamce!==undefined;}
 shopClearance(ordinary:Parameters<typeof bigLondonClearance>[1]){return bigLondonClearance(this.bigLondon,ordinary);}
 get ownsBigLondon(){return this.bigLondon!==undefined;}
 private residential:EastBalconies;
 private masonry?: ReturnType<typeof mountTabakeveMasonry>;
 private batches=new Map<string,T.InstancedMesh>();
 private bigLondon?:T.Group;
 private lamce?:T.Group;
 private pikLoti?:T.Group;
 private bakeryDoor?:BusinessDoor;
 get roofTankBatch(){return this.batches.get('tank');}
 get bakeryEntrance(){return this.signs.visible?this.bakeryDoor:undefined;}
 private signs=new T.Group();private todiSigns=new T.Group();private materials:T.Material[]=[];private textures:T.Texture[]=[];
 private near=nearbyIndex(CURRENT_QUARTER_FACADES);
 private cache=new Map<string,ReturnType<typeof quarterFacadeParts>>();
 private last=-Infinity;private dead=false;private disposed=false;
 private dummy=new T.Object3D();private color=new T.Color();
 private shutterCassettes?:ReturnType<typeof createQuarterCassetteSample>;
 private blocked:ReturnType<typeof ribbonExclusion>|null;
 constructor(options:StreetDetailOptions={}){
  this.group.name='Tirana:Tabakeve-Petro-Nini-Ali-Demi';
  this.group.userData={accuracy:QUARTER.accuracy,sources:QUARTER.sources,buildings:QUARTER.buildings.length,estimatedTrees:QUARTER.trees.length};
  this.blocked=options.track?ribbonExclusion(options.track):null;
  this.residential=new EastBalconies(this.blocked);this.group.add(this.residential.group);
  const material=new T.MeshStandardMaterial({roughness:.84});this.materials.push(material);
  for(const [key,geometry,capacity] of [['box',new T.BoxGeometry(1,1,1),2400],['tank',new T.CylinderGeometry(.5,.5,1,10),96]] as const){
   const mesh=new T.InstancedMesh(geometry,material,capacity);mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.batches.set(key,mesh);this.group.add(mesh);
  }
  this.pikLoti=mountPikLotiFacade(NEIGHBOURHOOD.buildings,this.blocked??undefined,this.materials,this.textures)??undefined;
  if(this.pikLoti){this.pikLoti.visible=false;this.group.add(this.pikLoti);}
  this.buildBridge(options.tabakeveArchFinish===true&&!options.track);const frontages=petroNiniFrontages();
  const reviewed=petroMarketRow(NEIGHBOURHOOD);
  const vjosa=petroVjosaBay(NEIGHBOURHOOD);
  const clearVjosa=vjosa&&!this.blocked?.(vjosa.x,vjosa.z,Math.max(4,vjosa.width))?vjosa:null;
  const primary=frontages?.bakery.releasedPose&&frontages.office.releasedPose;
  const renderedRow=primary&&reviewed.length===6&&this.buildMarketRow(clearVjosa?[...reviewed,clearVjosa]:reviewed);
  if(options.careerDetail&&renderedRow)this.bakeryDoor=unitTwoDoor(reviewed);
  if(!renderedRow){
   if(frontages)this.buildPetroFrontages(frontages);else this.buildSigns();
  }
  this.ownsVjosa=!!(clearVjosa&&(renderedRow||this.buildMarketRow([clearVjosa])));
  const todi=todiSparFrontages(NEIGHBOURHOOD);
  this.ownsTodiSpar=this.buildMarketRow(todi,this.todiSigns)&&todi.some(b=>b.style==='spar');
  const lej=lejLajFrontage(NEIGHBOURHOOD,this.blocked??undefined);
  this.ownsLejLaj=!!lej&&this.buildMarketRow([lej]);
  this.bigLondon=mountBigLondonFacade(NEIGHBOURHOOD.buildings,QUARTER.storefronts,this.blocked??undefined,this.materials,this.textures)??undefined;
  this.lamce=mountLamceFrontage(NEIGHBOURHOOD.buildings,QUARTER.storefronts,this.blocked??undefined,this.materials,this.textures)??undefined;
  if(this.lamce)this.signs.add(this.lamce);
  this.group.add(this.bridge,this.signs,this.todiSigns);if(this.bigLondon)this.signs.add(this.bigLondon);
  if(options.careerDetail){
   // The market row, Lamçe and Pik Loti own separate printed planes.
   // The merged Big Market glazing and the already lit bakery/office
   // atlas use different materials, so neither gets a second backlight.
   for(const root of [this.signs,this.todiSigns,this.pikLoti])root?.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.geometry instanceof T.PlaneGeometry))return;
    const m=o.material;
    if(!(m instanceof T.MeshStandardMaterial)||!m.map||m.emissiveMap)return;
    m.emissiveMap=m.map;
    m.emissive.set(0xffffff);
    m.emissiveIntensity=0;
    m.userData.environmentLight='business';
    m.userData.nightIntensity=1.15;
   });
  }
  for(const sign of [...this.signs.children,...this.todiSigns.children]){
   const p=sign.position;
   if(this.blocked?.(p.x,p.z,Math.max(4,Number(sign.userData.width)||0)))sign.visible=false;
  }
  if(options.stableParkSurfaces&&options.profile==='street'&&!options.track){
   this.shutterCassettes=createQuarterCassetteSample();this.group.add(this.shutterCassettes.group);
  }
 }
 private buildMarketRow(bays:(MarketBay&{style?:string;furniture?:boolean})[],target=this.signs){
  if(!bays.length)return false;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d');if(!ctx)return false;
  const slot=Math.min(80,Math.floor(512/bays.length));
  const hex=(value:number)=>'#'+value.toString(16).padStart(6,'0');
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const signMaterial=new T.MeshStandardMaterial({map:texture,roughness:.74});
  const structureMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.87});
  this.textures.push(texture);this.materials.push(signMaterial,structureMaterial);
  const paint=(geo:T.BufferGeometry,color:number)=>{
   const c=new T.Color(color),rgb=new Float32Array(geo.getAttribute('position').count*3);
   for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
   geo.setAttribute('color',new T.BufferAttribute(rgb,3));return geo;
  };
  let pair:ReturnType<typeof createByrektorePair>|undefined;
  bays.forEach((bay,i)=>{
   const {base,height,width}=bay;
   const group=new T.Group();group.name=bay.name;
   group.userData={...bay,visualOnly:true};group.position.set(bay.x,bay.y,bay.z);
   group.rotation.y=bay.yaw;
   if(bay.buildingId===VJOSA_HOST&&(bay.name==='BYREKTORE'||bay.name==='CENTURY 21 WEST')){
    pair??=createByrektorePair(this.materials,this.textures);
    pair.mount(group,bay);
    target.add(group);
    return;
   }
   const parts:T.BufferGeometry[]=[];
   // This market shares its footprint with the generic ground floor.
   // A shop window box sits just outside the projected residential sill.
   // Keep the wall anchor and all exterior tread/rail coordinates fixed.
   const reveal = bay.buildingId === VJOSA_HOST ? .35 : 0;
   let face=reveal;
   const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>{
    parts.push(paint(new T.BoxGeometry(w,h,d).translate(x,y-bay.y,z+face),color));
   };
   const vjosa=bay.sourceId===PETRO_VJOSA_ID;
   const lej=bay.style==='lej';
   const top=base+height;
   const glazing=height-.38;
   if(reveal){
    box(0,base+height/2,-reveal/2,width,height,reveal+.003,0x393a36);
    for(const x of [-1,1])box(x*(width/2-.039),base+height/2,-.1,.078,height,reveal+.14,0x534d43);
   }
   box(0,base+glazing/2,.025,width,glazing,.045,lej?0x202522:vjosa?0x1d201d:0x293939);
   for(let panel=0;panel<3;panel++){
    const x=(panel-1)*width/3;
    box(x,base+glazing*.49,.059,width/3-.08,glazing*.87,.022,lej?(panel===1?0x46514a:0x39433e):vjosa?(panel===1?0x837b57:0x675f43):(panel===1?0x425358:0x596b6a));
    box(x,base+glazing*(lej ? .51 : .32),lej ? .128 : .071,width/3-.12,lej ? .065 : .035,.019,lej?0x353735:0x929d93);
   }
   for(const x of [-width/2+.04,-width/6,width/6,width/2-.04])
    box(x,base+glazing/2,.088,.08,glazing,.08,lej?0x252623:vjosa?0x262725:0xb5a894);
   if(lej){
    box(0,base+.08,.117,width,.16,.14,0x292b28);
    box(0,top+.035,.11,width+.04,.09,.16,0x222422);
    for(const x of [-width/3,0,width/3])box(x,top-.43,.11,.58,.025,.038,0x9a8961);
   }
   if(bay.style==='spar'){
    for(let step=0;step<4;step++){
     const ht=.105*(step+1);
     box(.15,ht/2,.88-step*.2,width*.78,ht,.21,step%2?0xc7b398:0xe4d1b3);
    }
    // Bridge the measured gap between the highest 0.42 m tread and
    // the authored door's 0.43 m sill. The original outer step is unchanged.
    box(.15,base-.033,.106,width*.78,.066,.25,0xcbb79a);
    box(.15,base+.007,.055,width*.78,.020,.032,0xaf9c82);
    box(.15,base-.016,.216,width*.78,.030,.033,0xa99374);
    box(0,top+.12,.13,width+.1,.09,.27,0xcb4a46);
    // Local blue-glazed shopfront bay under the retained apartment facade.
    for(let row=0;row<4;row++){
     const yy=top+.5+row*.68;
     for(let col=0;col<4;col++)box((col-1.5)*width/4,yy,.205,width/4-.035,.655,.067,
      (row+col)%3===0?0x476780:0x345371);
     box(0,yy-.337,.24,width,.035,.045,0xb1b6b2);
    }
    for(let col=0;col<=4;col++)box((col-2)*width/4,top+1.51,.242,.042,2.76,.047,0xb1b6b2);
    // Cap and perpendicular returns seat the front-mounted glass grid at
    // the original wall, rather than leaving its shallow layer free-edged.
    for(const x of [-width/2,width/2])box(x,top+1.51,.097,.052,2.76,.209,0x9fa6a4);
    box(0,top+2.89,.110,width+.053,.042,.217,0xa9adaa);
   }else if(!bay.style){
    face=0;
    const steps=petroMarketSteps(bay);
    for(const [i,s] of steps.entries()){
     box(s.x,s.top/2,s.z,s.w,s.top,s.depth,i%2?0x827e75:0xa5a096);
     box(s.x,s.top-.012,s.z+(s.direction==='down'?-.056:.056),s.w,.024,.031,0xc5bdad);
    }
    const down=bay.elevation==='basement', terminal=down?.64:base;
    if(steps.length){
     const s=steps[0];
     // Separate shallow stair flights at opposite sides of stacked shop bays.
     // Treads only: the ground/collision datum is unchanged in both games.
     const last=steps[steps.length-1],dy=last.top-s.top,dz=last.z-s.z;
     for(const side of [-1,1]){
      const x=s.x+side*(s.w/2+.025);
      for(const at of [s,last])box(x,at.top+.30,at.z,.035,.60,.038,0x565850);
      const rail=new T.BoxGeometry(.038,.042,Math.hypot(dy,dz)).rotateX(-Math.atan(dy/dz))
       .translate(x,(s.top+last.top)/2+.57-bay.y,(s.z+last.z)/2);
      parts.push(paint(rail,0x595952));
     }
     if(down){
      // Preserve the Vjosa recessed landing.
      if(vjosa)box(s.x,base-.035,.14,s.w,.07,.22,0x73716b);
      box(s.x,terminal-.035,.95,s.w,.07,.074,0xbcb2a2);
      for(const side of [-1,1])box(s.x+side*(s.w/2+.06),.14,.43,.065,.28,.79,0x817a6c);
     }else{
      box(s.x,base-.035,.043,s.w,.07,.075,0xa39b8b);
     }
    }
   }
   face=reveal;
   if(bay.style==='electric'){
    box(0,2.55,.21,width,.09,.43,0x253f65);
    // Original trade display for the existing electric-market frontage.
    // It is not a claim about a named tenant or exact stock in the shop.
    for(const side of [-1,1]){
     const x=side*width*.32;
     box(x,base+1.19,.094,width*.28,.73,.042,0x343b3c);
     box(x,base+.82,.124,width*.29,.045,.10,0x556065);
     for(let j=0;j<3;j++){
      const u=x+(j-1)*.16;
      box(u,base+1.30,.134,.107,.233,.046,side===1?0x9da29a:0xccc0a8);
      box(u,base+1.04,.129,.090,.084,.051,side===1?0x80785f:0xc1b7a3);
     }
    }
    for(const x of [-.12,.12])box(x,base+1.08,.151,.023,.248,.044,0xadb2a9);
    for(const [j,color] of [0x344786,0x497a9a,0x326e4d,0xbc7135].entries()){
     const coil=new T.TorusGeometry(.16,.036,4,10).rotateX(-Math.PI/2+.14);
     parts.push(paint(coil.translate((j-1.5)*.37,.17-bay.y,.34+(j%2)*.13),color));
    }
   }
   // Pizza Romea is confirmed at this address. This wall-mounted display is
   // original ambient art; leave the separately clearance-checked seating alone.
   if(bay.style==='pizza'&&bay.name==='PIZZA ROMEA'&&String(bay.buildingId)==='682723386'){
    box(0,base+.17,.11,width-.17,.22,.084,0x55463b);
    box(0,base+glazing-.16,.130,width-.16,.06,.070,0x6b5442);
    for(const x of [-.102,.102])box(x,base+.93,.176,.041,.24,.055,0xb8a17d);
    box(-width*.29,base+1.25,.144,.39,.50,.065,0x222824);
    box(-width*.29,base+1.25,.180,.33,.44,.014,0xeee1c0);
    for(let i=0;i<4;i++)box(-width*.29-.02,base+1.10+i*.075,.191,.18+(i%2)*.05,.011,.008,0x9a7c5a);
    box(width*.28,base+.55,.145,width*.27,.07,.123,0x91694b);
   }
   // Keep the reviewed ENERGYM bay pose. The exterior trim is original game
   // art, not an assertion about the precise floor or gym interior.
   if(bay.style==='gym'&&bay.name==='ENERGYM'&&String(bay.buildingId)==='682723386'){
    box(0,base+.18,.097,width-.11,.23,.048,0x363a39);
    box(0,base+glazing-.15,.108,width-.11,.075,.064,0x282f2f);
    for(const x of [-width*.46,width*.46])
     box(x,base+glazing*.51,.109,.051,glazing-.12,.049,0x363b3b);
    box(0,base+glazing*.71,.111,width-.12,.034,.051,0xb07158);
   }
   if(bay.furniture){
    // Compact bistro set with chairs parallel to the wall, not in the walking line.
    box(0,.72,.82,.52,.06,.5,0x99785a);
    box(0,.365,.82,.06,.70,.06,0x3e3e37);
    box(0,.035,.82,.32,.05,.32,0x47463f);
    for(const side of [-1,1]){
     box(side*.57,.45,.82,.35,.05,.38,0x8d6b4d);
     box(side*.73,.69,.82,.035,.41,.38,0x8d6b4d);
     for(const x of [-.13,.13])for(const z of [.69,.95])box(side*.57+x,.22,z,.03,.43,.03,0x44433d);
    }
   }
   // Celular.al's street bay, independently confirmed at this address.
   // Original device silhouettes and showroom strips are illustrative, not replicas.
   if(bay.name==='Celular.al'&&String(bay.buildingId)==='651919189'){
    for(const side of [-1,1]){
     const x=side*width/3;
     box(x,base+.31,.088,width/3-.16,.20,.028,0x343e43);
     box(x,base+.435,.108,width/3-.20,.028,.035,0xafb0a2);
     for(let i=0;i<4;i++){
      const u=x+(i-1.5)*.138;
      box(u,base+.534,.113,.071,.151,.026,0x1e272c);
      box(u,base+.536,.130,.057,.126,.011,i%3===0?0x617688:i%3===1?0x546571:0x788e93);
     }
    }
    box(0,base+.97,.149,width-.15,.046,.052,0x343d41);
   }
   if(vjosa){
    // Frame the photographed dark glazed storefront at its recessed datum.
    // All details stay on the existing wall/threshold; no interior is opened.
    box(0,base+.09,.128,width-.48,.14,.11,0x3f4039);
    box(0,base+glazing-.12,.131,width-.48,.10,.095,0x302d27);
    box(0,base+glazing*.47,.122,.036,glazing*.89,.065,0x39382f);
    box(0,base+glazing*.74,.152,width-.52,.041,.055,0x3b3a2e);
    for(const x of [-.085,.085])
     {
      for(const y of [.747,.893])box(x,base+y,.124,.018,.018,.115,0x634e3a);
      box(x,base+.82,.19,.018,.175,.044,0x998b6b);
     }
    // Lower glass is shaded; retain the original amber/olive upper panes.
    for(const x of [-width*.30,width*.30])
     box(x,base+.31,.101,width*.24,.28,.021,0x524b38);
    // Contrast makes the lower entry legible without raising it to the apron.
    for(const side of [-1,1])box(side*(width*.5-.145),base+glazing*.50,.19,.29,glazing,.34,0x2e2b28);
   }
   if(reveal){
    // Keep the recorded bays and tread coordinates. The earlier central
    // grip at Celular did not meet its descending flight. Match the other
    // stepped displays too. Vjosa
    // retains its double-door kit.
    const frame=vjosa?0x292823:0x434748;
    const tall=bay.elevation!=='basement';
    const stepped=!vjosa;
    const entry=tall?-1:1;
    for(const col of [-1,0,1]){
     const x=col*width/3,w=width/3-.082;
     if(stepped&&col===entry){
      const u=x-entry*(w/2-.093);
      const y=base+Math.min(.84,glazing*.58);
      for(const d of [-.091,.091])box(u,y+d,.111,.025,.023,.09,frame);
      box(u,y,.159,.028,.204,.03,0xdbcbae);
      box(x,base+.080,.087,w,.115,.051,frame);
     }
     if(!vjosa&&bay.name!=='Celular.al'){
      box(x,base+glazing*.79,.078,w,.029,.036,0xa2aea9);
      box(x,base+glazing*.89,.072,w,.15*glazing,.021,0x728483);
     }
    }
    box(0,base+.016,.086,width,.032,.13,frame);
    box(0,top-.39,.088,width,.044,.135,frame);
    box(0,top-.012,.08,width,.026,.195,frame);
   }
   const y=i*slot;
   ctx.fillStyle=hex(bay.fascia);ctx.fillRect(0,y,512,slot);
   ctx.fillStyle=hex(bay.lettering);ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.font='bold 42px system-ui,sans-serif';ctx.fillText(bay.name,256,y+slot/2,465);
   const lowShared=bay.name==='SWISS ECO CLEANING';
   // The office rail projects across the left of each lower sign.
   // Keep the lettering entirely in the unobstructed right-hand part.
   const labelWidth=lej?width*.57:lowShared?width*.50:width-.09;
   const labelX=lej?-width*.14:lowShared?width*.23:0;
   const labelY=top-(reveal?.19:.17);
   const geo=new T.PlaneGeometry(labelWidth,.30),uv=geo.getAttribute('uv');
   for(let j=0;j<uv.count;j++)uv.setY(j,1-(y+slot-2-(slot-4)*uv.getY(j))/512);
   const board=new T.Mesh(geo,signMaterial);
   board.position.set(labelX,labelY-bay.y,(reveal?.146:.157)+reveal);
   // Reach back to the reveal. Previously the back of each board
   // floated 57.5 mm forward, most visible from the next shop.
   if(reveal)box(labelX,labelY,.069,labelWidth+.06,.35,.147,bay.fascia);
   else box(labelX,labelY,.10,labelWidth+.06,.35,.085,bay.fascia);
   const trim=mergeGeometries(parts)!;parts.forEach(g=>g.dispose());
   group.add(new T.Mesh(trim,structureMaterial),board);target.add(group);
  });
  texture.needsUpdate=true;
  return true;
 }
 private buildPetroFrontages(layout:NonNullable<ReturnType<typeof petroNiniFrontages>>){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d');if(!ctx){this.buildSigns();return;}
  const ink=(text:string,x:number,y:number,color:string,weight:number,size:number)=>{
   ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.font=`${weight} ${size}px system-ui,sans-serif`;ctx.fillText(text,x,y,455);
  };
  const fill=(c:string,x:number,y:number,w:number,h:number)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
  // Authored sign and glazing. The fallback also conceals the lower access.
  fill('#d3bc9d',0,0,512,256);fill('#5f4734',15,14,482,225);
  fill('#453024',29,29,454,44);
  ink('BYREKTORE',256,51,'#fff4d6',750,42);
  fill('#a4805a',32,82,448,154);
  fill('#4a574e',42,94,172,130);fill('#9caca1',56,104,151,39);
  fill('#ac7147',42,186,172,37);
  fill('#252b29',248,88,205,147);
  fill('#45504b',268,99,166,126);
  fill('#85958a',281,111,138,34);
  fill('#303a36',348,101,6,122);
  fill('#cabeaa',0,256,512,256);fill('#242729',15,278,482,217);
  fill('#343b3c',30,294,138,125);fill('#4d5756',187,294,138,125);fill('#343b3c',345,294,137,125);
  fill('#242729',30,426,452,56);
  ink('CENTURY 21 WEST',256,455,'#e4cd8e',590,35);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;
  const material=new T.MeshStandardMaterial({map:texture,roughness:.82});
  this.textures.push(texture);this.materials.push(material);
  for(const [i,site] of [layout.bakery,layout.office].entries()){
   const geometry=new T.PlaneGeometry(site.width,i?1.72:2.14);
   const uv=geometry.getAttribute('uv');
   // Half-texel inset prevents the other sign bleeding into this bay.
   for(let j=0;j<uv.count;j++)uv.setY(j,(i?.002:.502)+uv.getY(j)*.496);
   const mesh=new T.Mesh(geometry,material);
   mesh.name=site.name;mesh.position.set(site.x,site.y,site.z);mesh.rotation.y=site.yaw;
   mesh.userData={...site,visualOnly:true};
   this.signs.add(mesh);
  }
 }
 private buildSigns(){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;const ctx=canvas.getContext('2d')!;
  for(const [i,site] of QUARTER.shops.entries()){
   const y=i*128;ctx.fillStyle=i?'#eee3c7':'#20221f';ctx.fillRect(0,y,1024,128);
   ctx.strokeStyle=i?'#a14b28':'#baa879';ctx.lineWidth=7;ctx.strokeRect(5,y+5,1014,118);
   ctx.fillStyle=i?'#903f25':'#cfbd88';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`600 ${i?76:64}px sans-serif`;ctx.fillText(site.name,512,y+64,975);
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;this.textures.push(texture);
  const material=new T.MeshStandardMaterial({map:texture,roughness:.8});this.materials.push(material);
  for(const [i,site] of QUARTER.shops.entries()){
   const geometry=new T.PlaneGeometry(site.width,i?.58:.85),uv=geometry.getAttribute('uv');
   for(let j=0;j<uv.count;j++)uv.setY(j,uv.getY(j)/2+(i?0:.5));
   const mesh=new T.Mesh(geometry,material);mesh.position.set(site.x,site.y,site.z);mesh.rotation.y=site.yaw;mesh.userData={...site};mesh.name=site.name;this.signs.add(mesh);
   // A shallow awning and shop glazing below the bakery identity. The mapped
   // neighboring KMY frontage remains intact to the left of this small unit.
   if(i){
    const m=new T.MeshStandardMaterial({color:0x98623d,roughness:.9});this.materials.push(m);
    const awning=new T.Mesh(new T.BoxGeometry(site.width,.12,.68),m);awning.position.set(site.x+Math.sin(site.yaw)*.3,site.y-.45,site.z+Math.cos(site.yaw)*.3);awning.rotation.y=site.yaw;this.signs.add(awning);
   }
  }
 }
 private buildBridge(archFinish:boolean){
  this.bridge.name='Ura e Tabakëve:authored-stone-pedestrian-bridge';
  this.bridge.position.set(BRIDGE.x,0,BRIDGE.z);this.bridge.rotation.y=-BRIDGE.yaw;
  this.bridge.userData={source:BRIDGE.source,accuracy:'2.5 m walkway and 8 m main arch follow municipal reference; remaining dimensions and stonework authored'};
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d')!;ctx.fillStyle='#686457';ctx.fillRect(0,0,512,512);
  const palette=['#9c9686','#ada694','#898577','#968b78','#b0aa96','#9e9b8e'];
  for(let row=-1;row<=16;row++)for(let col=-1;col<=16;col++){
   // Periodic seed wraps with the UV tile; irregular river stones, not brick courses.
   const i=((row+16)%16)*16+(col+16)%16,r=(n:number)=>(Math.imul((i*149+n*29)^141,48271)>>>9)%101/100;
   const x=col*32+(row&1)*15+r(1)*7,y=row*32+r(2)*8,rx=11+r(3)*4,ry=11+r(4)*4;
   const rim: [number,number][]=[];
   for(let k=0;k<7;k++){const a=k*2*Math.PI/7,rr=.79+r(k+11)*.25;rim.push([x+Math.cos(a)*rx*rr,y+Math.sin(a)*ry*rr]);}
   ctx.fillStyle=palette[(i*19+(i>>2))%palette.length];ctx.beginPath();
   const last=rim.at(-1)!,first=rim[0];ctx.moveTo((last[0]+first[0])/2,(last[1]+first[1])/2);
   rim.forEach((a,k)=>{const b=rim[(k+1)%rim.length];ctx.quadraticCurveTo(a[0],a[1],(a[0]+b[0])/2,(a[1]+b[1])/2);});
   ctx.closePath();ctx.fill();
   if(r(8)>.42){ctx.fillStyle='rgba(240,230,207,0.15)';ctx.fillRect(x-1.4,y-2,3+r(7)*4,1);}
  }
  const texture=new T.CanvasTexture(canvas);texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace;this.textures.push(texture);
  const stone=new T.MeshStandardMaterial({map:texture,color:0xcbbaa0,roughness:1}),rim=new T.MeshStandardMaterial({color:0xb9a181,roughness:1});this.materials.push(stone,rim);
  if(archFinish){rim.map=tabakeveArchTexture();rim.color.set(0xffffff);rim.vertexColors=true;this.textures.push(rim.map);}
  const shape=new T.Shape();shape.moveTo(-BRIDGE.length/2,.02);shape.lineTo(BRIDGE.length/2,.02);
  for(let i=40;i>=0;i--){const x=-BRIDGE.length/2+BRIDGE.length*i/40;shape.lineTo(x,bridgeDeckHeight(x));}shape.closePath();
  for(const [centre,radius,height] of [[0,4,3.5],[-7.1,1.15,1.5],[7.1,1.15,1.5]]){
   const hole=new T.Path();hole.moveTo(centre-radius,.06);hole.lineTo(centre+radius,.06);
   for(let i=0;i<=24;i++){const a=Math.PI*i/24;hole.lineTo(centre+Math.cos(a)*radius,.09+Math.sin(a)*height);}hole.closePath();shape.holes.push(hole);
  }
  const sideGeometry=new T.ShapeGeometry(shape,24);const position=sideGeometry.getAttribute('position'),uv=sideGeometry.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setXY(i,position.getX(i)/4,position.getY(i)/3);
  const left=new T.Mesh(sideGeometry,stone);left.position.z=BRIDGE.width/2;const right=new T.Mesh(sideGeometry.clone(),stone);right.position.z=-BRIDGE.width/2;right.rotation.y=Math.PI;this.bridge.add(left,right);
  const arch:T.BufferGeometry[]=[];
  const deckSections=bridgeDeckSections();
  // One top ribbon; physical support interpolates the exact same section heights.
  const ribbon=(xs:number[],z0:number,z1:number,height=0,normalUp=true)=>{
   const xyz:number[]=[],uv:number[]=[],index:number[]=[];
   for(const x of xs){
    xyz.push(x,bridgeDeckHeight(x)+height,z0,x,bridgeDeckHeight(x)+height,z1);
    uv.push(x/2.8,z0/2.8,x/2.8,z1/2.8);
   }
   for(let i=0;i+1<xs.length;i++){
    const l=i*2,r=l+1,n=l+2,m=l+3;
    if(normalUp)index.push(l,r,n,n,r,m);else index.push(l,n,r,n,m,r);
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
  };
  const deck=[ribbon(deckSections,-BRIDGE.width/2,BRIDGE.width/2)];
  const curbEnd=BRIDGE.length/2-BRIDGE_CURB.endGap;
  const curbSections=[-curbEnd,...deckSections.filter(x=>Math.abs(x)<curbEnd),curbEnd];
  const flank=(zs:number)=>{
   const pts:number[]=[],axes:number[]=[],ix:number[]=[];
   for(const [i,x] of curbSections.entries()){
    const y=bridgeDeckHeight(x);
    pts.push(x,y-.01,zs,x,y+BRIDGE_CURB.height,zs);
    axes.push(x/2.8,0,x/2.8,BRIDGE_CURB.height/2.8);
    if(i){const a=(i-1)*2,b=i*2;ix.push(a,b,a+1,a+1,b,b+1);}
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('uv',new T.Float32BufferAttribute(axes,2));
   g.setIndex(ix);g.computeVertexNormals();return g;
  };
  // Low rock edges flank the real walkway; both ends remain open.
  const curbMaterial=new T.MeshStandardMaterial({map:texture,color:0xad9f7d,roughness:1,side:T.DoubleSide});
  this.materials.push(curbMaterial);
  const curbParts=[];
  for(const side of [-1,1]){
   const centre=side*(BRIDGE.width/2-BRIDGE_CURB.inset),a=centre-BRIDGE_CURB.width/2,b=centre+BRIDGE_CURB.width/2;
   curbParts.push(ribbon(curbSections,a,b,BRIDGE_CURB.height),flank(a),flank(b));
  }
  const curb=mergeGeometries(curbParts)!;curbParts.forEach(g=>g.dispose());
  const curbMesh=new T.Mesh(curb,curbMaterial);curbMesh.castShadow=true;curbMesh.receiveShadow=true;this.bridge.add(curbMesh);
  for(const [course,[centre,radius,height]] of [[0,4,3.5],[-7.1,1.15,1.5],[7.1,1.15,1.5]].entries())for(let i=0;i<32;i++){
   const a=Math.PI*(i+.5)/32,x=centre+Math.cos(a)*radius,y=.09+Math.sin(a)*height,rotation=Math.atan2(Math.cos(a)*height,-Math.sin(a)*radius);
   const step=Math.hypot(Math.sin(a)*radius,Math.cos(a)*height)*Math.PI/32;
   for(const z of [-BRIDGE.width/2,BRIDGE.width/2]){
    const block=new T.BoxGeometry(step+.018,.24,.12).rotateZ(rotation).translate(x,y,z);
    if(archFinish)tintTabakeveArchStone(block,course,i);
    arch.push(block);
   }
  }
  for(const [parts,material] of [[deck,stone],[arch,rim]] as const){const geo=mergeGeometries(parts)!;parts.forEach(p=>p.dispose());const mesh=new T.Mesh(geo,material);mesh.receiveShadow=true;mesh.castShadow=true;this.bridge.add(mesh);}
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false){
  if(this.dead||!viewer||seconds>=this.last&&seconds-this.last<.25)return;this.last=seconds;
  this.residential.update(viewer,battery);
  this.bridge.visible=Math.hypot(viewer.x-BRIDGE.x,viewer.z-BRIDGE.z)<(battery?180:420)&&!this.blocked?.(BRIDGE.x,BRIDGE.z,13);
  // Single shared owner; never request the photo when the track excludes the bridge.
  if(this.bridge.visible&&!this.masonry)this.masonry=mountTabakeveMasonry(this.bridge);
  this.signs.visible=Math.hypot(viewer.x-936,viewer.z-237)<(battery?140:320);
  if(this.pikLoti)this.pikLoti.visible=Math.hypot(viewer.x-this.pikLoti.position.x,viewer.z-this.pikLoti.position.z)<(battery?110:190);
  this.todiSigns.visible=Math.hypot(viewer.x-1197,viewer.z-211)<(battery?140:320);
  const nearby=this.near(viewer,battery?90:170,battery?14:36),parts=[];
  for(const b of nearby){
   // The old 3.2 m Vjosa cornice and plinth cut across the raised
   // market strip. The retained model is now a 22.4 m occupied block.
   // The restored five-storey apartment has its own AgedHousingLayer.
   if(b.id===VJOSA_HOST||(b.id==='1210708943'&&AGED_HOUSING_IDS.has(b.id)))continue;
   if((this.pikLoti&&b.id===PIK_LOTI_ID)||TREATMENT_IDS.has(b.id)||(this.bigLondon&&b.id===BIG_LONDON_BUILDING)||(this.lamce&&b.id==='443994764'))continue;
   if(!this.cache.has(b.id)){
    const edges=b.edges.filter((edge:{a:number[];b:number[]})=>this.residential.keepLegacyEdge(b.id,edge));
    this.cache.set(b.id,quarterFacadeParts({...b,edges},this.ownsLejLaj));
   }
   parts.push(...this.cache.get(b.id)!);
  }
  for(const b of PETRO_TODI)if(Math.hypot(viewer.x-b.x,viewer.z-b.z)<(battery?100:180))parts.push(...b.parts.filter(p=>!this.blocked?.(p.x,p.z,Math.max(2,p.w/2))));
  parts.sort((a,b)=>Math.hypot(a.x-viewer.x,a.z-viewer.z)-Math.hypot(b.x-viewer.x,b.z-viewer.z));
  this.batches.forEach(mesh=>mesh.count=0);
  const replaced=this.shutterCassettes?.update(viewer,parts);
  for(const p of parts){if(replaced?.has(p))continue;const mesh=this.batches.get(p.model)!;if(mesh.count>=Math.min(mesh.instanceMatrix.count,battery?650:Infinity))continue;
   this.dummy.position.set(p.x,p.y,p.z);this.dummy.rotation.set(0,p.yaw,0);this.dummy.scale.set(p.w,p.h,p.d);this.dummy.updateMatrix();mesh.setMatrixAt(mesh.count,this.dummy.matrix);mesh.setColorAt(mesh.count++,this.color.setHex(p.color));
  }
  this.batches.forEach(mesh=>{mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;});
  const keep=new Set(nearby.map(b=>b.id));for(const id of this.cache.keys())if(this.cache.size>64&&!keep.has(id))this.cache.delete(id);
  this.group.userData.visibleBuildings=nearby.length;
 }
 retire(){this.dead=true;this.masonry?.dispose();this.shutterCassettes?.dispose();}
 dispose(){if(this.disposed)return;this.disposed=true;this.retire();this.residential.dispose();this.group.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose();if(o instanceof T.Mesh)o.geometry.dispose();});this.materials.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());this.cache.clear();this.group.clear();this.group.removeFromParent();}
}

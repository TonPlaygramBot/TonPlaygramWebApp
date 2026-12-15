import {WEST_TABLES} from './boulevardBusinesses.mjs';
import {CENTRAL_LINES} from './transitBoards.mjs';
import {centralFinishes,centralStreets,lagunaCounter} from './centralShopfronts.mjs';
import {reviewedCafeAwning} from './outdoorCafeCore.mjs';
import {roadsideBillboard} from './billboardFixtures.mjs';

// Only the full mapped facade owns this trim. This is authored architecture,
// not evidence of the business's materials or opening hours.
export function retailSurfaceEligible(site,type){
 return type==='storefront'&&site.buildingId&&site.width>=2.8&&site.width<=12&&
  !site.facadeEntrance&&!site.visualStyle&&site.placementMatch!=='estimated-adjacent-footprint'&&
  !['building-sign','fuel-sign','car_wash','kiosk'].includes(site.kind);
}
/** Original, metre-sized street furniture. Category styling is approximate;
 * source names/positions do not imply a surveyed shopfront or brand logo. */
const C={metal:0x333c3d,light:0xd7d8ce,wood:0x805634,glass:0x688186,stone:0xb8b5a8,red:0x852f33};

// Original fixtures, not claims about any one tenant. Keep additions inside the
// existing storefront insert, including when viewed from the race corridor.
function commercialDetails(site,use,box){
 const w=site.width;
 let hash=2166136261;
 for(const ch of String(site.id||site.name))hash=Math.imul(hash^ch.codePointAt(0),16777619);
 const variant=(hash>>>0)%3;
 const trim=[0x8e857b,0x66706f,0x7a7467][variant];
 const windowWidth=w*.49,windowX=-w*.17;
 const shelf=(x,y,width,color=0x68645a)=>box(color,x,y,.199,width,.055,.15);
 if(['cafe','restaurant','bar','pub','fast_food','ice_cream','food_court'].includes(use)){
  // Service-counter frontage with inboard trim and a small, unlettered menu.
  shelf(windowX,.94,windowWidth,0x674f40);
  box(0x826451,windowX,.65,.205,windowWidth,.46,.083);
  for(let i=0;i<5;i++)box(0x4e4338,windowX+windowWidth*.18*(i-2),.65,.25,.017,.39,.014);
  box(0x3b3931,-w*.34,1.94,.247,w*.17,.47,.031);
  for(let i=0;i<3;i++)box(0xcec4a4,-w*.34,2.07-i*.1,.268,w*.123,.019,.008);
  box(trim,0,2.7,.311,w-.11,.10,.15);
 }else if(['bakery','pastry','confectionery','cheese','dairy','deli'].includes(use)){
  for(const y of [.73,1.01,1.29]){
   shelf(windowX,y,windowWidth,0x826347);
   for(let i=0;i<3;i++)box([0xbba06d,0xa87a50,0xd4b581][(i+variant)%3],windowX+(i-1)*windowWidth*.29,y+.091,.205,windowWidth*.19,.123,.085);
  }
 }else if(['supermarket','convenience','greengrocer','grocery','marketplace'].includes(use)){
  // Low color-coded crates set behind the glass, clear of the entrance.
  for(const side of [-1,1])for(let i=0;i<2;i++){
   const x=side*w*.34,y=.35+i*.27;
   box(0x83694b,x,y,.185,w*.18,.22,.13);
   box(i?0x687b49:0xa27745,x,y+.10,.206,w*.15,.075,.10);
  }
 }else if(['phone','mobile_phone','telecommunication','office_telecommunication','electronics','computer','photo','camera','appliance','optician'].includes(use)){
  for(const y of [.76,1.18]){
   shelf(windowX,y,windowWidth,0x878c88);
   for(let i=0;i<3;i++){
    const x=windowX+windowWidth*.29*(i-1);
    box(0x313b41,x,y+.092,.203,.107,.171,.031);
    box([0xb6cec4,0x7896a6,0xd8d5b3][(i+variant)%3],x,y+.105,.221,.078,.102,.006);
   }
  }
 }else if(['pharmacy','chemist','clinic','dentist','doctors','office_government','townhall','bank','office_it','office_notary','office_lawyer','post_office'].includes(use)){
  for(const y of [.78,.87,.96])box(0xa9b6ae,windowX,y,.282,windowWidth,.023,.012);
  box(trim,w*.39,1.45,.298,.09,.28,.035);
 }else if(['car_parts','car_repair','car_rental','motorcycle','motorcycle_repair','tyres','hardware','craft_electronics_repair','shoe_repair','craft_shoemaker','copyshop'].includes(use)){
  // Rolled-up shutter cassette. Nothing is marked closed or blocks the door.
  box(0x474b4b,0,2.58,.281,w-.18,.22,.124);
  for(const x of [-w*.45,w*.45])box(0x646a67,x,1.32,.288,.061,2.25,.065);
  for(let i=0;i<3;i++)box(trim,0,2.53+i*.047,.348,w-.39,.012,.011);
 }else{
  box(trim,0,2.61,.274,w-.24,.126,.096);
  for(const y of [.67,1.08])shelf(windowX,y,windowWidth,0x696053);
  for(let i=0;i<4;i++){
   const y=.78+(i%2)*.41,x=windowX+((i%2)*2-1)*w*.11;
   box([0x6f7875,0xa69277,0x4f5c64][(i+variant)%3],x,y,.207,w*.105,.20,.066);
  }
 }
 // Stone threshold and seal give the insert depth where it meets paving.
 box(trim,0,.057,.164,w-.075,.087,.30);
 for(const x of [-w/2+.065,w/2-.065])box(trim,x,1.48,.286,.10,2.81,.093);
}

// Distinguish connected runs of public street fronts, not random citywide
// decoration. Assign by the mapped record's street, not by a loose city radius.
// Design language only: source evidence identifies streets and tenants, not
// existing hardware, actual entrances, or shop opening hours.
const DISTRICT_FRONTS = Object.freeze({
 ...centralFinishes,
 petro:{frame:0x8d7965, base:0x918779, metal:0x3c413e, transom:2.17, plinth:.21, panels:1},
 lana:{frame:0x6f7b7b, base:0x989b91, metal:0x404e51, transom:2.42, plinth:.12, panels:1},
 blloku:{frame:0x68574b, base:0x939185, metal:0x333937, transom:2.23, plinth:.16, panels:1},
 myslym:{frame:0x777a73, base:0xb0a58e, metal:0x41443f, transom:2.37, plinth:.15, panels:2},
 westCorridor:{frame:0x65706a,base:0xa89d8e,metal:0x3e4947,transom:2.31,plinth:.17,panels:2},
 dibra:{frame:0x6c766e,base:0xc2aa87,metal:0x294a4a,transom:2.13,plinth:.20,panels:2},
 northCorridor:{frame:0x77796f,base:0xafa99b,metal:0x484b45,transom:2.26,plinth:.19,panels:1},
 eastCorridor:{frame:0x7f736a,base:0xae9b87,metal:0x4c4841,transom:2.34,plinth:.16,panels:2}
});
export function districtFrontageStyle(site){
 // Generic imported estimates must not be promoted to reviewed doorways.
 if(site.facadeEntrance||site.visualStyle||site.placementMatch==='estimated-adjacent-footprint'||
    !site.buildingId||!Number.isFinite(site.width)||site.width<2.5)return null;
 switch(site.street){
  case 'Rruga Petro Nini Luarasi':return 'petro';
  case 'Rruga Myslym Shyri':return 'myslym';
  case 'Rruga e Durrësit':
  case 'Rruga e Kavajës':return 'westCorridor';
  case 'Rruga e Dibrës':return 'dibra';
  case 'Bulevardi Zogu i Parë':
  case 'Rruga Mine Peza':
  case 'Rruga Bardhyl':return 'northCorridor';
  case 'Rruga e Elbasanit':
  case 'Rruga Ali Demi':
  case 'Rruga Todi Shkurti':return 'eastCorridor';
  case 'Rruga Pjetër Bogdani':
  case 'Rruga Ismail Qemali':
  case 'Rruga Ibrahim Rugova':
   return site.x>=-565&&site.x<=25&&site.z>=600&&site.z<=1050?'blloku':null;
  case 'Bulevardi Bajram Curri':
  case 'Rruga Jul Variboba':
  case 'Rruga Fatmir Haxhiu':
  case 'Bulevardi Dëshmorët e Kombit':
   return site.x>=35&&site.x<=620&&site.z>=215&&site.z<=600?'lana':null;
  default:return centralStreets.get(site.street)??null;
 }
}

// Local Z of the canvas cassette after scaling a shallow storefront.
export const shopCanvasMount=Object.freeze({rolled:.141,open:.344});
const shallowDepth=.62;

// Share the actual game opening with outdoor furniture clearance. The
// source point identifies the business, not the middle of a doorway.
export function retailDoor(site){
  const w=site.width,use=site.shop||site.kind;
  const civic=['bank','bureau_de_change','townhall','office_government','post_office','library','office_insurance'].includes(use);
  const medical=['pharmacy','chemist','optician','clinic','doctors','dentist','veterinary'].includes(use),grocery=['supermarket','convenience','greengrocer','marketplace'].includes(use);
  const centerDoor=(medical||grocery||civic)&&w>=3.25,doorX=centerDoor?0:w*.30,doorW=w*(centerDoor?.35:.27);
  return {civic,medical,grocery,centerDoor,doorX,doorW};
}

export function buildStreetModel(site,type){
 const parts=[],signs=[];
 const box=(color,x,y,z,w,h,d)=>parts.push({shape:color===C.glass?'glass':'box',color,p:[x,y,z],s:[w,h,d]});
 const pole=(x,y,z,h,r=.035,color=C.metal)=>parts.push({shape:'cylinder',color,p:[x,y+h/2,z],s:[r,h,r]});
 const sign=(text,x,y,z,w,h,bg='#263b39',fg='#fff6dd',yaw=0)=>signs.push({text,p:[x,y,z],s:[w,h,1],bg,fg,yaw});
 const bench=(x,z,width=1.7)=>{
  const lift=site.shelter?.07:0;
  for(let i=0;i<4;i++){box(C.wood,x,.49+lift,z+i*.105,width,.065,.075);parts.at(-1).transitFinish='slat';}
  for(let i=0;i<3;i++){box(C.wood,x,.74+lift+i*.13,z-.065,width,.085,.055);parts.at(-1).transitFinish='slat';}
  for(const side of [-1,1]){pole(x+side*width*.36,.05,z+.18,.41+lift,.045);pole(x+side*width*.36,.1,z-.06,.99+lift,.035);}
 };
 if(type==='storefront'&&site.visualStyle==='petro-one-reviewed'){
  // Photo-informed glass and a plum fascia only; no awning, interior or sidewalk props.
  const w=site.width;
  box(0x252229,0,1.3,.043,w,2.54,.08);
  box(C.glass,0,1.39,.095,w-.16,2.22,.025);
  for(const x of [-.48,-.24,0,.24,.48])box(0xaaa6ad,x*w,1.39,.118,.036,2.24,.035);
  box(0x472b76,0,2.78,.092,w,.47,.15);
  sign('One',-.10*w,2.67,.255,1.65,.31,'#472b76','#ffffff');
  signs.at(-1).plain=true;
 }else if(type==='storefront'&&site.visualStyle==='laguna-kiosk'){
  // Low corner kiosk, dark aluminium, a bright service window and a teal fascia.
  const w=site.width;
  box(0x242728,0,1.38,.045,w,2.70,.10);
  // A clear, low threshold below the framed service entrance. Counter and
  // menu remain to the side rather than spanning the apparent doorway.
  const doorX=w*.30,doorW=w*.25,windowCenter=-w*.15,windowWidth=w*.53;
  box(0xdadcd2,windowCenter,1.24,.12,windowWidth+.16,1.88,.09);
  box(C.glass,windowCenter,1.57,.203,windowWidth,1.07,.032);
  box(C.glass,doorX,1.18,.208,doorW,2.17,.032);
  for(const x of [windowCenter-windowWidth/2,windowCenter+windowWidth/2,doorX-doorW/2,doorX+doorW/2]){
   box(0x272c2c,x,1.26,.237,.052,2.22,.048);
  }
  box(0xb3b2a8,doorX,.045,.202,doorW,.07,.29);
  box(0xadb1a9,doorX-doorW*.32,1.05,.243,.039,.16,.05);
  box(0xb3b2a8,windowCenter,.98,.26,windowWidth,.09,.32);
  box(0x796555,windowCenter,.66,.178,windowWidth,.46,.10);
  for(let i=0;i<4;i++)box(i%2?0xa6d1c2:0xd4ab7f,windowCenter+(i-1.5)*windowWidth*.21,1.065,.262,.31,.075,.13);
  box(0x285859,0,2.69,.24,w,.56,.21);
  lagunaCounter(w,box);
  parts.at(-1).awningGlow=true;
  sign('Laguna  ·  PIZZA & ICE CREAM',0,2.69,.351,w-.1,.43,'#285859','#f4f3e9');
 }else if(type==='storefront'&&site.visualStyle==='tower-sushi'){
  // Dark fascia and slatted timber reveals on the retained tower bay.
  const frame=0x232024;
  box(frame,0,1.63,.054,4.79,3.4,.1);
  for(const side of [-1,1]){
   box(C.glass,side*1.092,1.3,.13,2.13,2.46,.04);
   box(frame,side*.67,1.3,.17,.074,2.55,.084);
   box(0xd19e69,side*.115,1.13,.221,.038,.584,.057);
   for(let i=0;i<4;i++)box(0x97563d,side*(2.19+i*.054),1.266,.18,.039,2.57,.092);
   box(0x6c3e31,side*1.421,.226,.18,1.42,.401,.151);
  }
  box(frame,0,2.93,.146,4.78,.806,.181);
  sign(site.name,0,2.939,.246,4.45,.701,'#211f20','#fff7e2');
  signs[0].plain=true;
  box(0xffdc9f,0,2.537,.245,4.628,.038,.043);
  parts.at(-1).awningGlow=true;
 }else if(type==='storefront'&&site.visualStyle==='bar-west-terrace'){
  // A separate pavilion with a full-depth return on every side. The
  // threshold opens onto a central aisle facing the Frashëri memorials.
  const frame=0x1c3433, brass=0xc69d63;
  box(0xbdb4a7,0,-.064,2.56,9.16,.126,9.68);
  box(frame,0,1.59,-.987,9,3.27,2.118);
  box(0x1d302e,0,3.27,-.927,9.18,.19,2.548);
  box(0x536666,0,1.49,-2.074,8.79,2.13,.051);
  for(let i=-4;i<=4;i++)box(frame,i*1.068,1.49,-2.111,.071,2.16,.046);
  for(const side of [-1,1]){
   box(C.glass,side*2.196,1.374,.133,4.32,2.5,.042);
   box(0x4b6264,side*4.518,1.49,-.994,.047,2.13,1.883);
   box(frame,side*4.55,1.49,-.994,.044,2.21,.074);
   for(const x of [.647,2.246,3.315,4.385])box(frame,side*x,1.363,.172,.077,2.64,.069);
   box(brass,side*.093,1.178,.219,.035,.544,.062);
   box(0x855539,side*3.307,.282,.186,2.072,.473,.081);
   box(frame,side*4.396,1.22,3.89,.09,2.6,.09);
  }
  box(frame,0,1.363,.172,.064,2.56,.06);
  box(frame,0,3.045,.188,9.07,.754,.228);
  for(const y of [2.681,3.409])box(brass,0,y,.209,9.08,.033,.23);
  sign('BAR WEST',0,3.072,.322,4.72,.58,'#152f2c','#fff2d6');
  Object.assign(signs[0],{plain:true,westMark:true});
  box(0xffdda4,0,2.393,3.846,8.669,.034,.077);
  parts.at(-1).awningGlow=true;

  // Distant silhouette uses the shared primitive batches. Swap the canopy
  // cloth, table settings and planting together when the viewer approaches.
  const start=parts.length;
  box(0xf5e9d3,0,2.559,2.079,9,.07,3.812);
  parts.at(-1).pitch=.059;
  box(0xeee3c9,0,2.354,3.98,9,.193,.056);
  for(const {x,z} of WEST_TABLES){
   box(0x976342,x,.732,z,.67,.065,.66);
   box(0x343736,x,.345,z,.113,.701,.113);
   for(const side of [-1,1]){
    const zz=z+side*.634;
    box(0x313837,x,.422,zz,.46,.094,.43);
    box(0x614936,x,.451,zz+side*.169,.46,.874,.063);
   }
  }
  for(const side of [-1,1]){
   const x=side*2.19;
   pole(x,-.065,5.79,2.44,.038,0xf0eadb);
   parts.push({shape:'cone',color:0xe7dac1,p:[x,2.274,5.79],s:[1.672,.19,1.672]});
   for(const z of [1.47,3.21,5.02,6.76]){
    box(0xe0dfd6,side*4.19,.163,z,.461,.376,.88);
    box(0x52643a,side*4.19,.493,z,.402,.311,.818);
   }
  }
  for(let i=start;i<parts.length;i++)parts[i].westFurniture=true;
 }else if(type==='storefront'&&site.lowGallery&&site.hostHeight===3.2){
  // Ground-floor link below the towers. The standard 3.49 m cornice would
  // float above its roof. Keep the whole insert inside the storey.
  const w=site.width,harli=site.id==='node/10101347122';
  const bank=site.id==='node/4568853152',manna=site.id==='node/10738839805';
  const frame=harli?0x463735:manna?0x962329:0x292b2c;
  const {doorX,doorW}=retailDoor(site);
  box(frame,0,1.48,.019,w,2.86,.034);
  if(bank){
   for(const side of [-1,1]){
    box(C.glass,side*(w+doorW)*.25,1.34,.147,(w-doorW)*.5-.1,2.34,.018);
    box(frame,side*(w+doorW)*.25,1.34,.178,.038,2.34,.039);
   }
   box(frame,0,1.34,.172,.048,2.35,.034);
   box(0xe0dfd9,0,2.53,.4,w,.12,.7);
  }else box(C.glass,-w*.17,1.34,.147,w*.56,2.34,.018);
  box(C.glass,doorX,1.33,.115,doorW,2.37,.018);
  for(const x of [-w/2+.036,doorX-doorW/2,doorX+doorW/2,w/2-.036])
   box(frame,x,1.34,.176,.056,2.4,.041);
  box(frame,0,.11,.108,w,.09,.17);
  box(frame,0,2.51,.112,w,.08,.15);
  box(harli?0xb28468:bank?0xf7f5ee:frame,0,2.795,.103,w,.504,.164);
  sign(site.name,0,2.826,.19,w-.14,.394,'#383d3f','#ede9df');
  if(harli){
   box(0x672330,0,2.52,.55,w-.12,.08,.84);
   parts.at(-1).pitch=.12;
   box(0x58222e,0,2.416,.953,w-.12,.13,.04);
   for(const x of [-1,1])box(0x352c2b,x*(w/2-.22),2.462,.52,.04,.045,.79);
  }
 }else if(type==='storefront'&&site.facadeEntrance){
  const bank=site.category==='bank',mall=site.category==='mall',w=site.width;
  const frame=bank?0x586167:mall?0x383c40:0x675647;
  const pane=bank?0x354c58:mall?0x3b5056:0x444b49,backing=bank?0x263746:mall?0x353836:0x48382d;
  // Compose shallow slab, sealed glazing, a real-looking pair of doors and
  // fascia. Nothing protrudes a step onto the pavement, and no extra sign or
  // surveyed/interactable doorway is implied by the OSM identity.
  box(frame,0,1.38,.044,w,2.68,.078);
  box(pane,0,1.4,.099,w-.23,2.38,.028);
  box(frame,0,.18,.111,w-.16,.14,.045);
  box(frame,0,2.51,.111,w-.16,.085,.04);
  const aperture=Math.min(mall?2.85:bank?1.85:2.1,w*.56);
  for(const x of [-aperture/2,0,aperture/2])box(frame,x,1.39,.121,.052,2.34,.04);
  for(const x of [-aperture*.12,aperture*.12])box(C.light,x,1.12,.146,.035,.18,.023);
  if(bank||mall)for(const side of [-1,1]){
   const x=side*(aperture/2+w/2)/2,gap=w/2-aperture/2;
   box(bank?0x52616a:0x635a47,x,.69,.113,Math.max(.13,gap-.12),.15,.02);
   box(pane,x,2.18,.116,Math.max(.13,gap-.13),.3,.024);
  }
  if(!bank&&!mall)for(const side of [-1,1])box(0xa19581,side*(w/2-.074),1.41,.121,.095,2.41,.041);
  const h=site.signHeight;
  box(backing,0,site.mountHeight,.103,w,h+.09,.13);
  sign(site.name,0,site.mountHeight,.17,w-.12,h,bank?'#263746':mall?'#353836':'#48382d','#fff6e5');
  Object.assign(signs.at(-1),{plain:true,frontage:true,caption:bank?'SHËRBIME':mall?'QENDËR TREGTARE':'HOTEL'});
 }else if(type==='storefront'&&['building-sign','fuel-sign'].includes(site.kind)){
  if(site.kind==='fuel-sign'){
   for(const x of [-site.width*.36,site.width*.36])pole(x,.03,.75,site.mountHeight,.055);
   box(C.metal,0,site.mountHeight,.76,site.width+.12,site.signHeight+.10,.06);
  }
  // The authored panel and 3D relief share a ground-relative center.
  // StreetLifeLayer applies a 12 cm pavement lift to this batch.
  const y=site.panelDepth===undefined?site.mountHeight:site.mountHeight-.12;
  if(site.wallPlaque){
   // A thin raised sign preserves a mapped identity above a disputed
   // opening. Keep the entire assembly above head height and inside its span.
   box(0x262f32,0,y,.087,site.width,site.signHeight+.085,.108);
   sign(site.name,0,y,site.panelDepth,site.width-.09,site.signHeight,'#f4f1e9','#202526');
   signs.at(-1).frontage=true;
   if(site.atmPlate){
    const x=(site.width+site.atmPlate)/2;
    box(0x153f40,x,y,.087,site.atmPlate,site.signHeight+.085,.108);
    sign('ATM',x,y,site.panelDepth,site.atmPlate-.07,.34,'#00796d','#ffffff');
    signs.at(-1).plain=true;
   }
  }else sign(site.name,0,y,site.panelDepth??.8,site.width,site.signHeight,'#ffffff','#202526');
 }else if(type==='storefront'&&site.kind==='kiosk'&&Number.isFinite(site.hostHeight)){
  const w=site.width,h=Math.min(2.64,site.hostHeight-.11);
  box(C.metal,0,h*.49,.027,w,h*.98,.065);
  box(C.wood,0,.64,.072,w-.17,.93,.05);
  box(C.glass,0,h*.62,.108,w-.27,.94,.04);
  for(const side of [-1,1])box(C.light,side*(w/2-.15),h*.62,.139,.047,.97,.035);
  box(C.metal,0,1.13,.13,w-.15,.083,.20);
  box(0x45605b,0,h-.18,.112,w,.34,.12);
  sign(site.name,0,h-.18,.175,w-.11,.29,'#38534c','#f3eedb');
  // Counter trim, shallow menu panel and register behind the window.
  box(C.light,0,1.205,.131,w-.21,.03,.13);
  box(0x494439,w*.32,1.51,.115,w*.21,.39,.019);
  box(0x303535,-w*.21,1.226,.135,.22,.17,.12);
 }else if(type==='storefront'&&site.kind==='car_wash'&&Number.isFinite(site.hostHeight)){
  // A named, footprint-matched wash receives a shallow portal frame, not
  // a shop window or a new building in its driveway.
  const w=site.width, h=Math.min(site.hostHeight-.12,3.55);
  box(C.metal,-w*.47,h*.39,.085,.12,h*.78,.17);
  box(C.metal,w*.47,h*.39,.085,.12,h*.78,.17);
  box(0x38575d,0,h-.28,.13,w,.43,.22);
  sign(site.name,0,h-.28,.255,w-.11,.37,'#294b50','#f2f3eb');
  Object.assign(signs.at(-1),{caption:'LAVAZH',frontage:true,plain:true});
  box(0xe7dbb4,0,h-.52,.13,w-.42,.035,.055);
  // Recessed drains at each post leave the centre of the driveway clear.
  for(const side of [-1,1]){
   const x=side*w*.442;
   // Split the original seven slats across a short and a long drain.
   const count=side<0?3:4;
   box(0x3f4948,x,.023,.131,w*(count*.013+.014),.023,.16);
   for(let i=0;i<count;i++)box(0x717b77,x+(i-(count-1)/2)*w*.013,.039,.131,.025,.012,.123);
  }
 }else if(type==='storefront'||type==='store-detail'){
  const w=site.width,food=['cafe','restaurant','bar','pub','fast_food'].includes(site.kind),mulliri=/mulliri/i.test(site.name),sophie=/sophie/i.test(site.name);
  const use=site.shop||site.kind;
  const {civic,medical,grocery,centerDoor,doorX,doorW}=retailDoor(site);
  const specialty=['clothes','shoes','jewelry','books','gift','florist','bakery','pastry'].includes(use);
  const phone=['mobile_phone','telecommunication'].includes(use);
  const style=type==='storefront'&&districtFrontageStyle(site);
  const district=style?DISTRICT_FRONTS[style]:null;
  const accent=district?.accent??(mulliri?C.red:food?0x4d4d3b:civic?0x42505c:medical?0x607a71:grocery?0x38534c:phone?0x354651:specialty?0x5b493e:0x566365);
  // Vary the doorway/window proportions without changing footprint or
  // implying interactive access. Storefronts already own these positions.
  const frame=district?.frame??(civic?0x95969a:medical?0xa9bab3:phone?0x8d9ba0:specialty?0xa39480:C.light);
  const surface=retailSurfaceEligible(site,type);
  box(district?.metal??C.metal,0,1.5,.015,w,2.9,.075);
  if(centerDoor){
   for(const side of [-1,1])box(C.glass,side*(w+doorW)*.25,1.58,.265,(w-doorW)*.5-.12,medical?2.22:2.45,.026);
  }else box(C.glass,-w*.17,1.45,.265,w*.56,2.65,.026);
  const doorDepth=surface?.199:.265,glassDepth=.026;
  box(C.glass,doorX,1.4,doorDepth,doorW,2.6,glassDepth);
  if(surface)for(const x of [doorX-doorW/2+.027,doorX+doorW/2-.027])box(0x515554,x,1.42,.235,.037,2.58,.108);
  for(const x of [-w/2+.06,doorX-doorW/2,doorX+doorW/2,w/2-.06])box(frame,x,1.5,.302,.062,2.9,.062);
  if(centerDoor)box(frame,0,1.51,.307,.039,2.67,.051);
  // Replace the generic threshold with a corridor-specific inset masonry base.
  // In a doorway the existing slim threshold remains; the higher plinth belongs
  // to the display only, never across the door. Use existing draw batches.
  box(district?.base??frame,0,.095,.126,w,.1,.18);
  // Retain the wall edge of the lintel. Seat the near canvas rail 2 mm
  // into its front, including shallow inserts scaled below.
  const deployable=food||site.shop==='bakery'||site.kind==='bakery';
  const rolled=site.shallowMount&&(deployable||use==='pastry'||use==='ice_cream');
  const headerFront=rolled?(shopCanvasMount.rolled+.002)/shallowDepth:
    deployable&&!site.shallowMount?shopCanvasMount.open+.002:.215;
  box(district?.metal??C.metal,0,2.92,(.045+headerFront)/2,w,.14,headerFront-.045);
  if(district){
   const paneWidth=centerDoor?(w-doorW)*.5-.18:w*.55-.1;
   const panes=centerDoor?[-(w+doorW)*.25,(w+doorW)*.25]:[-w*.17];
   for(const x of panes){
    // Keep even the deeper masonry bases above the original sill line.
    box(district.base,x,Math.max(.13,.045+district.plinth/2),.281,paneWidth,district.plinth,.029);
    box(frame,x,district.transom,.289,paneWidth,.04,.023);
   }
   if(district.panels===2&&!centerDoor)box(frame,-w*.17,1.45,.29,.033,2.43,.029);
  }
  // Both feet of each pull land on the actual door, even on recessed
  // glazing or when the near trim drops out of the rendering budget.
  const gripZ=surface?.25:.326,faceZ=doorDepth+glassDepth/2;
  for(const side of centerDoor?[-1,1]:[-1]){
   const x=doorX+side*doorW*(centerDoor?.12:.32);
   pole(x,1.02,gripZ,.44,.013,frame);
   parts.at(-1).doorPull=true;
   for(const y of [1.064,1.416])box(C.metal,x,y,(faceZ+gripZ)/2,.027,.028,gripZ-faceZ+.004);
  }
  if(surface){
   const paneW=centerDoor?(w-doorW)*.5-.17:w*.54-.10;
   const panes=centerDoor?[-(w+doorW)*.25,(w+doorW)*.25]:[-w*.17];
   // A partly exposed housing/slat strip over the display, not a closed storefront.
   // The model describes a thin box. StreetLifeLayer reads the surface
   // index first and draws only its textured front in the retail batch.
   for(const x of panes){
    parts.push({shape:'box',surface:0,color:0xa7adae,p:[x,2.698,.314],s:[paneW,.20,.012]});
    parts.push({shape:'box',surface:1,color:0xd9c9af,p:[x,.162,.261],s:[paneW,.15,.012]});
   }
  }
  for(const side of [-1,1]){
    if(centerDoor)box(frame,side*(w+doorW)*.25,medical?.78:.49,.288,(w-doorW)*.5-.12,.043,.018);
  }
  if(!centerDoor)box(frame,-w*.17,1.08,.286,w*.55-.10,.03,.012);
  if(!site.shallowMount)for(let j=0;j<3;j++){box(C.wood,-w*.32+j*w*.18,.65,.145,w*.13,.06,.15);box(j%2?0xcbb58c:0x597064,-w*.32+j*w*.18,.85,.145,w*.08,.3,.12);}
  box(0xffe1b0,0,2.72,.17,w-.22,.045,.08);
  if(surface&&!site.shallowMount&&deployable)parts.at(-1).awningGlow=true;
  box(accent,0,3.21,.11,w+.05,.48,.2);
  sign(site.name,0,3.21,.218,w-.15,.36,mulliri?'#45372f':sophie?'#ded7c7':food?'#303d36':'#536061',mulliri?'#f26558':sophie?'#333735':'#fff6dd');
  const tradeStart=parts.length;
  // Universal barber pole: a trade symbol, independent of business artwork.
  if(site.kind==='hairdresser'||site.shop==='hairdresser'||/barber|berber|hair/i.test(site.name)){
   const x=Math.max(.25,w/2-.25);pole(x,1.8,.35,.88,.105,C.light);
   for(let j=0;j<8;j++)box(j%2?0xb3212b:0x285b98,x,1.86+j*.105,.46,.18,.045,.02);
   for(const y of [1.77,2.73])box(C.metal,x,y,.35,.25,.10,.26);
   for(let i=tradeStart;i<parts.length;i++)parts[i].barberFallback=true;
  }
  if(site.kind==='bakery'||site.shop==='bakery'){
   // The neighbourhood kit has four counter units in the left bay.
   // Keep its shelf on their rim, out of the adjoining glass door.
   const kit=type==='store-detail',x=kit?-w*.18:-w*.17,y=kit?1.10:.70,z=kit?.31:.15;
   box(C.wood,x,y,z,w*.48,.08,kit?.32:.20);
   for(let j=-2;j<=2;j++)box(0xb88b4c,x+j*w*.094,y+.11,z+.04,Math.min(.19,w*.08),.14,.08);
  }
  if(site.kind==='fast_food'){
   box(0x272e2d,w*.29,1.8,.27,Math.min(.75,w*.23),.90,.09);
   for(let j=0;j<5;j++)box(j%2?0xe2af53:0xd7d8ce,w*.29,2.11-j*.14,.325,Math.min(.58,w*.18),.025,.01);
  }
  if(phone){
   box(C.light,-w*.17,1.04,.158,w*.49,.045,.07);
   for(let j=0;j<4;j++){
    const x=-w*.35+j*w*.12;
    box(0x263238,x,1.17,.174,.095,.17,.035);
    box(j%2?0x778c99:0x596c7b,x,1.193,.195,.074,.105,.006);
   }
  }
  if(site.kind==='cafe'){
   for(let j=0;j<3;j++){pole(-.3+j*.3,.78,.23,.12,.05,C.light);box(C.wood,-.3+j*.3,.77,.23,.17,.025,.15);}
  }
  const tradeEnd=parts.length;
  // Openable awnings on café/bakery models: not a claim about branch fabric.
  if(deployable&&!site.shallowMount){
   const reviewed=type==='storefront'?reviewedCafeAwning(site):null;
   if(reviewed){
    const width=Math.min(w-.06,reviewed.maxWidth),depth=reviewed.projection;
    parts.push({shape:'box',color:reviewed.color,p:[0,2.78,.13+depth*.5],s:[width,.075,depth],pitch:.12});
    box(reviewed.color,0,2.68,.13+depth,width,.16,.045);
    for(const x of [-width*.42,width*.42])box(C.metal,x,2.76,.13+depth*.5,.035,.035,depth);
   }else{
   parts.push({shape:'box',color:accent,p:[0,2.78,.65],s:[w-.06,.075,1.05],pitch:.12});
   box(accent,0,2.69,1.15,w-.06,.18,.045);
   for(const x of [-w*.43,w*.43])box(C.metal,x,2.76,.61,.035,.035,1.05);
   }
  }else if(!site.shallowMount){
   // Stock silhouettes behind the display glass, never invented shop copy.
   for(let i=0;i<4;i++)box(i%2?C.wood:C.light,-w*.39+i*w*.11,.6+(i%2)*.13,.105,w*.07,.38+(i%2)*.25,.06);
  }
  if(site.terrace){
   for(const side of [-1,1]){
    const x=side*Math.min(1,w*.25),z=2.03;
    parts.push({shape:'cylinder',color:C.wood,p:[x,.76,z],s:[.43,.07,.43]});pole(x,.08,z,.66,.045);
    for(const dz of [-.7,.7]){box(C.wood,x,.47,z+dz,.48,.06,.44);box(C.wood,x,.75,z+dz+Math.sign(dz)*.17,.48,.28,.045);for(const sx of [-.19,.19])pole(x+sx,.05,z+dz,.4,.025);}
   }
  }
  if(site.shallowMount){
   if(type==='storefront'&&Number.isFinite(w)&&w>=2.1)commercialDetails(site,use,box);
   // Wide rollout uses shallow inserts rather than pretending to know the
   // footprint of a real awning or blocking already narrow walking routes.
   for(const part of parts){part.p[2]*=shallowDepth;part.s[2]*=shallowDepth;}
   for(const face of signs)face.p[2]*=shallowDepth;
  }
  if(type==='store-detail'){parts.splice(tradeEnd);parts.splice(0,tradeStart);signs.length=0;}
 }else if(type==='stop'){
  pole(0,.05,.12,2.7,.045,C.light);box(0x21578a,0,2.35,.13,.58,.76,.08);
  sign('BUS',0,2.46,.18,.51,.31,'#21578a');
  signs.at(-1).busMark=true;
  box(0xe8d3a3,0,2.69,.174,.54,.025,.009);
  box(0x35474e,0,.135,.12,.13,.17,.094);
  sign(site.name,0,2.16,.18,.53,.21,'#21578a');
  // Raised rain cap and metal rails around the pole sign. Keep both rails
  // outside its printed area and every fitting inside the original footprint.
  box(0x334f66,0,2.744,.128,.606,.028,.096);
  for(const side of [-1,1])box(0xc8d5d2,.282*side,2.344,.159,.014,.737,.029);
  if(site.shelter){
   // Keep the support slab inside the existing canopy. Model origins
   // are 12 cm above local terrain. Meet the 23 cm pavement at the lip.
   box(0x938e82,0,-.005,-.71,3.68,.248,1.68);
   parts.at(-1).transitFinish='deck';
   for(const x of [-.92,0,.92])box(0x585750,x,.12,-.71,.009,.002,1.67);
   for(const x of [-1.75,1.75]){pole(x,.05,-1.23,2.42,.045);pole(x,.05,-.15,2.39,.045);}
   box(C.metal,0,2.43,-.71,3.72,.13,1.7);
   box(C.light,0,2.51,-.71,3.52,.055,1.6);
   box(C.glass,0,1.32,-1.24,3.4,2.05,.035);
   for(const x of [-1.75,1.75])box(C.glass,x,1.33,-.75,.035,2,1);
   for(const y of [.45,1.7])box(C.light,0,y,-1.215,3.42,.03,.015);
   // Reuse the existing shelter, bench and roof envelope. The header is
   // offset so the stop pole never cuts through the station name.
   box(0x244460,0,2.408,.146,3.685,.199,.026);
   box(0x98c6ce,0,2.315,.155,3.66,.018,.012);
   for(const side of [-1,1]){
    box(0xc0c5bf,side*.549,1.312,-1.211,.034,2.019,.041);
    box(0x26363d,side*1.741,1.086,-.747,.045,.104,.993);
    box(0xf6dfa6,side*.873,2.348,-.802,1.371,.03,.146);
    parts.at(-1).awningGlow=true;
   }
   // High-contrast safety strip on the rear glazing, interruption at the
   // vertical mullions. No invented route numbers or arrival times.
   for(const x of [-1.11,0,1.11])box(0x659091,x,1.083,-1.21,1.046,.082,.016);
   // Raised aluminium seams, metal glass clamps and lower kick rails.
   for(let i=-4;i<=4;i++)box(0xa5b7b8,.389*i,2.549,-.71,.016,.023,1.567);
   for(const side of [-1,1]){
    box(0x3f5760,1.75*side,.322,-.737,.054,.082,1.01);
    box(0x73948f,1.75*side,1.18,-.737,.042,.023,1.01);
    for(const z of [-1.148,-.35])for(const y of [.5,2.118])
     box(0xa7b6b7,1.75*side,y,z,.061,.086,.066);
    box(0x41525a,.858*side,.315,-1.236,1.696,.063,.048);
   }
   sign(site.name,-1.047,2.413,.166,1.448,.154,'#244460','#fff5d6');
  }
  // All route references belong to this exact platform, never its namesake.
  // The placard clips to the original pole or the right rear glazing bay.
  const refs=CENTRAL_LINES[Number(site.id?.split('/')[1])];
  if(refs){
   const [x,y,z,w,h]=site.shelter?[1.117,1.6,-1.178,1.032,.68]:[0,1.484,.158,.568,.444];
   box(0x203e52,x,y,z,w,h,.037);
   // At a shelter use the spare glazing bay for a local diagram. Both
   // prints share the existing line board slot and fit between the mullions.
   if(site.shelter)box(0x203e52,-x,y,z,w,h,.037);
   else for(const side of [-1,1])box(0xb2bdbd,x,y+side*(h*.5-.009),z,w,.018,.046);
   sign(refs,x,y,z+.021,w-.032,h-.032,'#eef3ed','#173b51');
   signs.at(-1).caption='LINJAT';
   signs.at(-1).platform=Number(site.id.slice(5));
   if(site.shelter)signs.at(-1).diagramX=-x;
  }
  if(site.bench)bench(0,-1.02);
 }else if(type==='fuel'){
  const bolv=/bolv/i.test(site.name),accent=bolv?0x2e6650:C.red;
  if(site.canopy){
   box(C.light,0,4.15,0,site.width,.28,site.depth);
   box(accent,0,4.24,site.depth/2+.008,site.width,.18,.04);
   for(const side of [-1,1]){
    const x=side*site.width*.29;
    box(C.light,x,2,0,.23,4,.23);box(accent,x,.5,0,.25,.8,.25);
    box(C.stone,x,.12,0,1.45,.24,Math.min(1.15,site.depth*.35));
    box(C.light,x,.89,0,.7,1.35,.5);box(accent,x,1.22,.26,.66,.52,.035);
    box(0x202b2b,x,1.35,.282,.4,.21,.035);
    // Hoses have no invented live prices or fuel specifications.
    for(const dx of [-.45,.45]){pole(x+dx,.25,0,1.2,.025,0x182222);box(C.metal,x+dx,1.45,0,.08,.19,.08);}
   }
   sign(site.name,0,4.22,site.depth/2+.035,Math.min(4.5,site.width-.35),.21,bolv?'#f0f1e9':'#832c32',bolv?'#24694c':'#ffffff');
  }else{
   // Source point only: a small station identity pylon, not an invented forecourt.
   box(C.metal,0,1.4,0,.12,2.8,.12);box(C.light,0,2.55,0,1.8,.55,.12);
   sign(site.name,0,2.55,.071,1.65,.42,'#f0f1e9','#333c3d');
  }
 }else if(type==='advertising'){
  const board=roadsideBillboard(site);
  parts.push(...board.parts);
  signs.push(...board.signs);
 }
 return {id:site.id,x:site.x,z:site.z,yaw:site.yaw||0,type,parts,signs};
}

/** Spatial bucket queries cap geometry by proximity, not source ordering. */
export function nearbyIndex(items,cellSize=64){
 const bins=new Map();items.forEach((item,order)=>{const k=`${Math.floor(item.x/cellSize)},${Math.floor(item.z/cellSize)}`;if(!bins.has(k))bins.set(k,[]);bins.get(k).push({item,order});});
 return (viewer,radius,limit)=>{
  const hits=[];
  for(let x=Math.floor((viewer.x-radius)/cellSize);x<=Math.floor((viewer.x+radius)/cellSize);x++)for(let z=Math.floor((viewer.z-radius)/cellSize);z<=Math.floor((viewer.z+radius)/cellSize);z++)for(const v of bins.get(`${x},${z}`)||[]){const d=Math.hypot(v.item.x-viewer.x,v.item.z-viewer.z);if(d<radius)hits.push({...v,d});}
  return hits.sort((a,b)=>a.d-b.d||a.order-b.order).slice(0,limit).map(h=>h.item);
 };
}

import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {facadeFrame} from './billboardFixtures.mjs';

/** These are original façade-mounted interpretations, not ads sampled from
 * photographs or records of a current campaign. Sources only guide context. */
const JULY_PANORAMA = 'https://www.google.com/maps/@41.3328235,19.8048778,99a,75y,173.34h,107.43t/data=!3m7!1e1!3m5!1s3ny9v8d_o1oTvYFxI-D2Ew!2e0!6shttps:%2F%2Fstreetviewpixels-pa.clients6.google.com%2Fv1%2Fthumbnail%3Fcb_client%3Dmaps_sv.tactile%26w%3D900%26h%3D600%26pitch%3D-17.428914310835523%26panoid%3D3ny9v8d_o1oTvYFxI-D2Ew%26yaw%3D173.34365872867903!7i16384!8i8192';

const BOARD_SITES = [
  {
    id:'facade-board:zogu-i-zi', building:'396414040',poster:'cycle',
    edge:[[-1075.59,-576.43],[-1121.42,-597.67]], width:8.5,height:2.8,y:7.25,
    text:'TIRANË NË LËVIZJE',caption:'QYTETI ËSHTË I TË GJITHËVE',bg:'#25433c',fg:'#f3ebd6',
    reference:'https://dspace.epoka.edu.al/bitstream/handle/1/2548/Thesis%20Krisneva%20Zaimi%202023.pdf?isAllowed=y&sequence=1#page=106',
    secondaryReference:'https://tirana.al/pika-interesi/fasada-zogu-i-zi',
    accuracy:'Historical approach photo documents large advertising; host face and placement estimated, original artwork.'
  },
  {
    id:'facade-board:etc-galeria', building:'535208028',poster:'gallery',
    edge:[[348.93,396.58],[334.29,399.75]],width:7.1,height:2.4,y:6.6,
    text:'ETC GALERIA',caption:'BULEVARDI BAJRAM CURRI',bg:'#323c47',fg:'#f7e8c6',
    reference:'https://tirana.al/pika-interesi/etc-galeria',
    secondaryReference:'https://edilal.com/en/portfolio-item/european-trade-center-etc/',
    accuracy:'Municipal name and location; original site panel on an estimated street-facing bay, not an advertisement by a current tenant.'
  },
  {
    id:'facade-board:ring-zogu-ledwall', building:'449527787',poster:'led',
    edge:[[-1272.88,-578.89],[-1330.66,-604.46]],along:.23,width:15.6,height:7.3,y:14.05,standoff:.46,
    text:'TIRANA NË AKSION',caption:'ZOGU I ZI',bg:'#14263c',fg:'#f2e9d4',
    reference:JULY_PANORAMA,
    secondaryReference:'https://ring.al/ledwall/',
    accuracy:'July 2026 panorama confirms horizontal LED wall on the roundabout side of Ring Center. Width, elevation and offset are estimates fitted to the game host. Original artwork.'
  },
  {
    id:'facade-board:ring-neighbour-wrap', building:'576628688',poster:'coast',
    edge:[[-1288.83,-608.11],[-1280.52,-626.13]],width:16.5,height:35,y:25,standoff:.36,
    text:'NË BREGDET',caption:'NGA TIRANA NË DET',bg:'#125482',fg:'#f5ecd9',
    reference:JULY_PANORAMA,
    accuracy:'July 2026 panorama confirms a tall banner on the adjacent apartment end wall, not a roof billboard. Width and elevation are estimates fitted to the game host. Original artwork.'
  }
];
export const FACADE_BILLBOARD_PROVENANCE=Object.freeze(BOARD_SITES.map(({id,building,reference,secondaryReference,accuracy})=>Object.freeze({id,building,reference,secondaryReference,accuracy})));
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.2;

export function facadeBillboardModels(world,existing=[],blocked=null){
 const result=[];
 for(const site of BOARD_SITES){
  const b=world.buildings.find(b=>b.id===site.building);
  if(!Number.isFinite(b?.h)||b.h<site.y+site.height/2+.4)continue;
  const [a,bPoint]=site.edge;
  const edge=facadeEdges(b.p).find(e=>near(e.a,a)&&near(e.b,bPoint)||near(e.a,bPoint)&&near(e.b,a));
  if(!edge||edge.length<site.width+.8)continue;
  const forward=near(edge.a,a);
  const t=site.along===undefined?.5:(forward?site.along:1-site.along);
  const clearance=(site.width/2+.4)/edge.length;
  if(t<clearance||t>1-clearance)continue;
  const x=edge.a[0]+(edge.b[0]-edge.a[0])*t,z=edge.a[1]+(edge.b[1]-edge.a[1])*t;
  if(existing.some(o=>o.id===site.id||Math.hypot(x-o.x,z-o.z)<Math.max(Number(o.width)||0,12)))continue;
  if(blocked?.(x,z,site.width/2+.25))continue;
  const depth=site.standoff ?? .072;
  const parts=facadeFrame(site,depth);
  const signs=[{text:site.text,caption:site.caption,p:[0,site.y,depth+.09],s:[site.width-.14,site.height-.14,1],
    bg:site.bg,fg:site.fg,yaw:0,plain:true,frontage:true,poster:site.poster}];
  result.push({id:site.id,x,z,yaw:Math.atan2(edge.nx,edge.nz),type:'facade-billboard',parts,signs});
 }
 return result;
}

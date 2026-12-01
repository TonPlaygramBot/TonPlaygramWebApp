import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';

/** These are original façade-mounted interpretations, not ads sampled from
 * photographs or records of a current campaign. Sources only guide context. */
const BOARD_SITES = [
  {
    id:'facade-board:zogu-i-zi', building:'396414040',
    edge:[[-1075.59,-576.43],[-1121.42,-597.67]], width:8.5,height:2.8,y:7.25,
    text:'TIRANË NË LËVIZJE',caption:'QYTETI ËSHTË I TË GJITHËVE',bg:'#25433c',fg:'#f3ebd6',
    reference:'https://dspace.epoka.edu.al/bitstream/handle/1/2548/Thesis%20Krisneva%20Zaimi%202023.pdf?isAllowed=y&sequence=1#page=106',
    secondaryReference:'https://tirana.al/pika-interesi/fasada-zogu-i-zi',
    accuracy:'Historical approach photo documents large advertising; host face and placement estimated, original artwork.'
  },
  {
    id:'facade-board:etc-galeria', building:'535208028',
    edge:[[348.93,396.58],[334.29,399.75]],width:7.1,height:2.4,y:6.6,
    text:'ETC GALERIA',caption:'BULEVARDI BAJRAM CURRI',bg:'#323c47',fg:'#f7e8c6',
    reference:'https://tirana.al/pika-interesi/etc-galeria',
    secondaryReference:'https://edilal.com/en/portfolio-item/european-trade-center-etc/',
    accuracy:'Municipal name and location; original site panel on an estimated street-facing bay, not an advertisement by a current tenant.'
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
  const x=(edge.a[0]+edge.b[0])/2,z=(edge.a[1]+edge.b[1])/2;
  if(existing.some(o=>o.id===site.id||Math.hypot(x-o.x,z-o.z)<Math.max(Number(o.width)||0,12)))continue;
  if(blocked?.(x,z,site.width/2+.25))continue;
  const plate={shape:'box',color:0x3b4140,p:[0,site.y,.072],s:[site.width,site.height,.172]};
  const signs=[{text:site.text,caption:site.caption,p:[0,site.y,.162],s:[site.width-.14,site.height-.14,1],
    bg:site.bg,fg:site.fg,yaw:0,plain:true,frontage:true}];
  result.push({id:site.id,x,z,yaw:Math.atan2(edge.nx,edge.nz),type:'facade-billboard',parts:[plate],signs});
 }
 return result;
}

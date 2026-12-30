import {coveredTo,type PartyWalls} from '../tirana-neighbourhood/partyWalls.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {housingProfile} from '../tirana-east/housingCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {ordinaryRoofTint,windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {lowRiseFinish,lowRiseFront,type Building} from '../tirana-neighbourhood/lowRiseFacade';
import {streetLevelFit} from '../tirana-neighbourhood/upperWallFinish';
import {regionalWindowBayDimensions} from '../tirana-neighbourhood/wallWindows.mjs';
import {eastOwnsWall} from '../tirana-tabakeve/eastAnchors.mjs';
import type {ShopOpening} from '../tirana-regional-detail/layout';
import type {Ribbon} from './GroundBays';
import {hash} from './placementCore.mjs';

type House=Building & {
  neighbourhood?:boolean;eastern?:boolean;roofShape?:string|null;roofHeight?:number|null;
};
type Point={x:number;z:number};
export type Mount=Point & {yaw:number;y:number;width:number;height:number;tint:number;depth?:number};
export type Sill=Mount & {design:0|1};
export type RoofEdge=Mount & {profile:0|1;ordinarySurface?:boolean;pipe?:Mount;shades:Mount[];sills:Sill[]};
const iron=[0x323333,0x39524e,0x54423a,0x374757];
const bloom=[0xe83c40,0xdb455f,0xf0d4c1,0xff785e];
const clay=[0xcc714f,0xbd5532,0xca734c,0xb26855];
const cornice=[0xd0caba,0xceafa0,0xe2c297,0xb7c7bc];
const cloth=[0xbc4937,0x336659,0x38617a,0xb97634,0xa89982,0xc7b194,0xc8ab91,0x9caa9a];
const zinc=[0x696668,0x776858,0x6a7270,0x727d86];

/** Fit the flat top already present on short mapped shells. Keep all
 * separately authored roofs and entrances, including the yard roof kit. */
export function rooflineLayout(b:House,door?:Point,blocked?:Ribbon,partyWalls?:PartyWalls,overlapsShop?:ShopOpening) {
  const edges:RoofEdge[]=[];
  if(!b.neighbourhood||b.eastern||b.h<3.1||b.h>4.45||b.roofShape||b.roofHeight!=null||
    !b.tags||Object.keys(b.tags).some(k=>k.startsWith('roof:'))||housingProfile(b))return edges;
  const rows=windowRows(b);
  const finish=lowRiseFinish(b,rows);
  if(!finish||!streetLevelFit(b))return edges;
  const front=lowRiseFront(b,finish);
  // Reuse the existing strict anonymous flat-roof gate for material only.
  const ordinarySurface=ordinaryRoofTint(b)!==null;
  const seed=hash(String(b.id)),mixed=Math.imul(seed^(seed>>>16),0x85ebca6b)>>>0;
  const profile=mixed&1?1:0, tint=(profile?cornice:clay)[(mixed>>>7)&3];
  const datum=buildingGround(b),y=datum+b.h;
  // Existing windows on these low shells use the default four metre pitch.
  const shadeY=rows[0].y+rows[0].height*.5+.52;
  for(const [i,e] of facadeEdges(b.p).entries()){
    if(e.length<4||e.length>48||eastOwnsWall(b,e))continue;
    const covered=coveredTo(partyWalls?.get(e.a),datum);
    if(covered>=b.h-.02)continue;
    // A bounding circle around each short span includes both the front
    // projection and the end caps. The longer edges are divided to avoid
    // excluding the whole street when the course runs parallel to a wall.
    if(blocked){
      const count=Math.ceil(e.length/4),step=e.length/count;
      let cut=false;
      for(let j=0;j<count;j++){
        const u=(j+.5)*step;
        if(blocked(e.a[0]+e.ux*u,e.a[1]+e.uz*u,Math.hypot(step*.5,.85))){cut=true;break;}
      }
      if(cut)continue;
    }
    const {x,z,yaw}=e;
    const edge:RoofEdge={x,y,z,yaw,width:e.length-.055,height:1,tint,profile,ordinarySurface,shades:[],sills:[]};
    // An exposed roof lip may survive above a lower neighbour. Never run
    // a downpipe through its roof or decorate the hidden window below.
    if(covered>=rows[0].y-rows[0].height/2-.02){edges.push(edge);continue;}
    const shift=(u:number)=>({x:e.a[0]+e.ux*u,z:e.a[1]+e.uz*u});
    // The apartment entrance does not describe the rest of a mixed-use
    // frontage. Keep hardware out of registered commercial openings too.
    const away=(p:Point,r:number)=>(!door||Math.hypot(p.x-door.x,p.z-door.z)>=1.59+r)
      &&!overlapsShop?.(b.id,p.x,p.z,e.nx,e.nz,2*r);
    // Connect a downpipe to one end of selected gutters. It occupies the
    // corner pier, outside the sash, the opening shutters and the doorway.
    if(covered<0&&e.length>=6&&(mixed+i)%3!==0){
      const p=shift(((mixed>>>6)&1) ? .32 : e.length-.32);
      if(away(p,.18))edge.pipe={...p,y,yaw,width:1,height:b.h/3.2,tint:zinc[(mixed>>>5)&3]};
    }
    const entrance=front?.start===e.a?front:undefined;
    const {columns,glassWidth}=entrance??regionalWindowBayDimensions(e.length,null);
    const shaded=(mixed>>>4)%3!==0 && shadeY>=2.87 && shadeY+.11<b.h-.15;
    const width=glassWidth+.6;
    for(let j=0;j<columns;j++){
      const p=shift(entrance?(j+.5-entrance.inset)*entrance.pitch:(j+.5)*e.length/columns);
      // The same pane controls the fabric above and the ironwork or
      // flower box below. A corner pipe is never closer than 1.68 m.
      if(away(p,glassWidth*.61)){
        const roll=Math.imul((mixed>>>8)+i*59+j*223,0x9e3779b1)>>>0;
        const design=(roll>>>29)<3?1:0;
        edge.sills.push({...p,y:datum+rows[0].y,yaw,width:glassWidth,height:rows[0].height,
          design,tint:design?bloom[(roll>>>18)&3]:iron[(mixed>>>15)&3]});
      }
      if(!shaded||(mixed+i+j)%4===1||!away(p,width*.5))continue;
      // A partially rolled shade keeps its attachment above the pane.
      const fold=((mixed>>>13)+i*3+j*5)%7;
      const depth=fold===0 ? .29 : fold<3 ? .64 : 1;
      edge.shades.push({...p,y:datum+shadeY,yaw,width,depth,height:.51+.49*depth,tint:cloth[(mixed>>>8)&7]});
    }
    edges.push(edge);
  }
  return edges;
}

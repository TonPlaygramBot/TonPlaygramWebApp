import * as T from 'three';
import {regionAt} from '../tirana-regional-detail/layout';
import {RESIDENTIAL_YARD_ROWS} from '../tirana-environment/residentialYardData.mjs';
import {hash} from '../tirana-city-completion/placementCore.mjs';
import {anchors} from '../tirana-tabakeve/eastAnchors.mjs';
import {housingProfile} from '../tirana-east/housingCore.mjs';
import {cityBuildingFacadeClass} from './facadePhotomaterials';
import {type Building,plainCivilianWall} from './lowRiseFacade';

const easternFronts = new Set(anchors.map(([id])=>String(id)));
// High nibble of the existing byte. Material index stays in the low nibble.
export const UPPER_WALL = 16;
export const UPPER_ONLY = 32;
const yardOwners=new Set(RESIDENTIAL_YARD_ROWS.map(row=>row[7]));

// A second filter after upperWallEligible. Ground details must not run
// through an existing shopfront, residential courtyard kit or regional kit.
export function streetLevelFit(b:Building) {
  const t=b.tags;
  if(!t || t.brand || t.healthcare || t.government || t.entrance || yardOwners.has(hash(String(b.id))))return false;
  let x=0,z=0;
  for(const p of b.p){x+=p[0];z+=p[1];}
  return !regionAt(x/b.p.length,z/b.p.length);
}

export function upperWallEligible(b:Building & {neighbourhood?:boolean;eastern?:boolean;roofShape?:string|null;roofHeight?:number|null}) {
  // Rural and eastern supplements share this class but have separate storefront owners.
  if(!b.neighbourhood || b.eastern)return false;
  const tags=b.tags,levels=Number(tags?.['building:levels']);
  if (!tags || !Number.isInteger(levels) || levels<2 || levels>80 ||
    Number(tags['building:min_level']||0)!==0 || !(b.h/levels>=2.25 && b.h/levels<=5.5) ||
    b.roofHeight || (b.roofShape && b.roofShape!=='flat') ||
    (tags['roof:shape'] && tags['roof:shape']!=='flat') ||
    tags['roof:material'] || tags['roof:colour'] || tags['roof:levels'] || tags['roof:height'] ||
    !plainCivilianWall(b) || easternFronts.has(String(b.id)) || housingProfile(b)) return false;
  const material=cityBuildingFacadeClass(b);
  return material===4 || material===6;
}

// A narrow projecting lip with a bevel below, cut out of the old parapet
// envelope. U runs along the edge in roof-texture metres. This replaces
// the close box in the same merged geometry and has no collision surface.
const profile=[[0,-.09],[.32,-.09],[.32,.09],[.245,.09],[.213,.045],[0,.045]];
const ends=[[0,1,4],[0,4,5],[1,2,4],[2,3,4]];
type Edge={x:number;z:number;nx:number;nz:number;length:number};
export function parapetTrim(e:Edge, roof:number) {
  const pos:number[]=[],uv:number[]=[];
  const vertex=(i:number,side:number,end=false)=>{
    const [y,z]=profile[i],u=side*e.length;
    pos.push(e.x+e.nz*u+e.nx*z,roof+y,e.z-e.nx*u+e.nz*z);
    uv.push((end ? z : u)/3,(end ? y : y+z)/3);
  };
  for(let i=0;i<profile.length;i++){
    const j=(i+1)%profile.length;
    vertex(i,-.5);vertex(j,-.5);vertex(i,.5);
    vertex(i,.5);vertex(j,-.5);vertex(j,.5);
  }
  for(const [a,b,c] of ends){
    vertex(a,.5,true);vertex(b,.5,true);vertex(c,.5,true);
    vertex(c,-.5,true);vertex(b,-.5,true);vertex(a,-.5,true);
  }
  const trim=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  trim.computeVertexNormals();
  return trim;
}

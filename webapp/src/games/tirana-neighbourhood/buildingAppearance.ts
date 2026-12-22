import {mappedStoreys} from './mappedStoreys.mjs';
import {EXTERIOR_FIELDS,EXTERIOR_REVISIONS} from './exteriorRevisions.mjs';
import {resolveConstruction} from './constructionStatus.mjs';
import {mappedApartmentWindowRows} from './mappedApartmentWindowRows.mjs';
import {canStyleBuilding,districtFinish} from './districtBuildingPalette.mjs';
import {housingProfile} from '../tirana-east/housingCore.mjs';
import {plainCivilianWall} from './plainCivilianWall.mjs';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import * as T from 'three';
// Bosco has a low wing at each end. Keep the original footprint for the
// shop and for world queries. Only the rendered upper volume steps in.
// reviewedWall is set only for a matching source outline and height.
export function splitRestaurant(b:any){
 if(b.id!=='1264125166'||b.reviewedWall==null||b.visualLevels!==2)return;
 const [a,c,d,e]=b.p;
 const point=(l:number[],r:number[],t:number)=>[l[0]+(r[0]-l[0])*t,l[1]+(r[1]-l[1])*t];
 // Approximate proportions from the Don Bosko street photograph.
 const upper=[point(a,c,.24),point(a,c,.86),point(e,d,.86),point(e,d,.24)];
 return [{...b,h:b.h/2,visualLevels:1},{...b,foundation:b,p:upper,minHeight:b.h/2,visualLevels:1}];
}

/** Render-only updates for exact, ordered OSM outlines. A later map edit
 * to a wall, a roof or a footprint invalidates the review automatically. */
export function resolveExterior(b:any) {
 const review=EXTERIOR_REVISIONS[b.id];
 if(!review||!b.tags||b.holes?.length||b.p?.length*2!==review.cm.length||
    EXTERIOR_FIELDS.some(k=>b.tags[k]!==review.previous[k])||
    b.p.some(([x,z]:number[],i:number)=>Math.round(x*100)!==review.cm[i*2]||Math.round(z*100)!==review.cm[i*2+1]))
   return resolveConstruction(b);
 const tags={...b.tags};
 for(const key of EXTERIOR_FIELDS)delete tags[key];
 Object.assign(tags,review.current);
 return {...b,tags,siteUnderConstruction:tags.building==='construction'};
}

export function taggedRoofColour(b:any) {
 const value=String(b.tags?.['roof:colour']||'').trim().toLowerCase();
 return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(value)||Object.hasOwn(T.Color.NAMES,value) ? new T.Color(value) : null;
}

/** Use explicit source finishes before the neutral, estimated game palette. */
// Low-contrast original concrete roof palette on otherwise anonymous flat
// civilian shells only. It is visual variation, not surveyed roof material.
export function ordinaryRoofTint(b:any):readonly [number,number,number]|null{
 const t=b.tags||{},shape=t['roof:shape']||b.roofShape;
 if(!Number.isFinite(b.h)||b.h<3||!plainCivilianWall(b)||CIVIC_EXTERIORS.has(String(b.id))||
    b.reviewedCentralRelation||b.reviewedWall!=null||b.reviewedElevation!=null||b.originalHeight!=null||b.visualLevels!=null||
    b.holes?.length||b.roofHeight||t.operator||t.official_name||t.emergency||t.police||t.security||t.access||
    (shape&&shape!=='flat')||Object.keys(t).some(k=>k.startsWith('roof:')&&k!=='roof:shape')||housingProfile(b))return null;
 const n=Array.from(String(b.id)).reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))>>>0,17);
 const palette=[[255,255,255],[224,230,237],[237,232,222],[204,212,217]] as const;
 return palette[n%palette.length];
}
export function sourceBuildingColour(b:any,districtWalls=true){
 if(!districtWalls){
  const roof=taggedRoofColour(b);
  if(roof)return roof;
  const tint=ordinaryRoofTint(b);if(tint)return new T.Color(0xa5a396).multiply(new T.Color().setRGB(tint[0]/255,tint[1]/255,tint[2]/255));
 }
 const value=districtWalls?String(b.tags?.['building:colour']||'').trim().toLowerCase():'';
 if(/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(value)||Object.hasOwn(T.Color.NAMES,value))return new T.Color(value);
 const material=districtWalls&&b.tags?.['building:material'];
 const finishes:Record<string,number>={brick:0xa57361,stone:0xc7bca5,concrete:0xb9b8ae,glass:0x557886,metal:0x9babae,steel:0x9ba2a5};
 if(Object.hasOwn(finishes,material))return new T.Color(finishes[material]);
 if(b.siteUnderConstruction)return new T.Color(districtWalls?0x716e68:0xb2aba0);
 if(districtWalls&&b.reviewedWall!=null)return new T.Color(b.reviewedWall);
 const housing=housingProfile(b);if(housing)return new T.Color(housing.colour);
 const seed=Array.from(String(b.id)).reduce((n,c)=>n+c.charCodeAt(0),0);
 const base=new T.Color([0xcbbfa8,0xcebea9,0xc3c4b9,0xd0bfa7,0xc2b7a8][seed%5]);
 if(!districtWalls||!canStyleBuilding(b))return base;
 const finish=districtFinish(b.p,b.id);
 return finish.strength ? base.lerp(new T.Color(finish.color),finish.strength*.84) : base;
}
export function firstWindowHeight(b:any){
 const t=b.tags||{};
 const education=['school','kindergarten','university','college'].includes(t.building)||['school','kindergarten','university','college'].includes(t.amenity);
 return Math.max((b.minHeight||0)+1.55,education||b.h<4.5?1.55:4.7);
}
/** Mapped storey counts determine spacing; terrain elevation never eats floors. */
const noGenericWindows=new Set(['roof','ruins','bridge','shed','greenhouse','garage','construction']);
export function allRoof(b:any){
 const rise=Number(b.tags?.['roof:height']??b.roofHeight);
 return rise>0&&rise>=b.h-(b.minHeight||0);
}
export function windowRows(b:any){
 // Keep the entrance tier on the reviewed shop relations clear for street
 // furniture. Never assume a greenhouse or outdoor canopy is a house.
 if(noGenericWindows.has(b.tags?.building)||b.tags?.construction||allRoof(b)||
    b.tags?.['building:levels']==='0'||b.tags?.['building:material']==='glass'||
    b.tags?.['building:material']==='plastic_sheeting')return [];
 const rows=wallRows(b);
 return b.reviewedCentralRelation ? rows.slice(1) : rows;
}
function wallRows(b:any){
 const apartmentRows=mappedApartmentWindowRows(b);if(apartmentRows)return apartmentRows;
 const storeys=mappedStoreys(b);if(storeys)return storeys;
 const rows=[];for(let y=firstWindowHeight(b);y<b.h-1;y+=3.2)rows.push({y,height:1.65});return rows;
}

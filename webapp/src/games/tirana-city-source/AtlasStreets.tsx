import {memo,useMemo,useRef,useState} from 'react';
import type {AtlasPlace,StreetIndex,Road,Street} from './streetAtlas.mjs';
import {atlasResults,placeIndex,selectedPath,streetLabels,streetPoint} from './streetAtlas.mjs';
import './atlasStreets.css';

type Point={x:number;z:number};
const distanceText=(d:number)=>d<1000?Math.round(d)+' m':(d/1000).toFixed(1)+' km';
type View=Point & {w:number;h:number};
type SearchProps={
 list:AtlasPlace[];
 index:StreetIndex|null;
 group?:string;
 anchor:Point;
 select:(place:AtlasPlace)=>void;
};

// Keep results beside the input on phones. The list below the map stays
// available for browsing, editing favourites and switching activities.
export function AtlasSearch({list,index,anchor,select,group}:SearchProps){
 const [query,setQuery]=useState(''),[limit,setLimit]=useState(12);
 const field=useRef<HTMLInputElement>(null);
 const rows=useMemo(()=>placeIndex(list),[list]);
 const active=!!query.trim();
 const matches=useMemo(()=>active?atlasResults(index,rows,query,anchor,limit+1):[],
   [index,rows,query,anchor.x,anchor.z,limit,active]);
 const choose=(p:AtlasPlace)=>{
  setQuery('');field.current?.blur();select(p);
 };
 return <div className="ts-map-search">
  <input ref={field} type="search" value={query} maxLength={80} autoComplete="off" enterKeyHint="search"
   placeholder={group==='Buses'?'Search stops, lines or destinations':group?'Search '+group.toLowerCase()+' by name or street':index?'Search streets, places or ATMs':'Search favourites'} aria-label="Search Tirana places"
   onChange={e=>{setQuery(e.target.value);setLimit(12);}}
   onKeyDown={e=>{
    if(e.key==='Enter'&&!e.nativeEvent.isComposing&&active){
     e.preventDefault();if(matches[0])choose(matches[0]);
    }else if(e.key==='Escape'&&active){
     e.preventDefault();e.stopPropagation();setQuery('');
    }
   }}/>
  {active&&<div className="tr-street-results" aria-label="Search results" role="region">
   {matches.slice(0,limit).map((p,i)=><button type="button" key={p.id||i} onClick={()=>choose(p)}>
     <span>{p.name}{(p.retail||p.bus)&&<small className="tr-shop-address">{p.group}{p.street&&' · '+p.street}</small>}</span>
     {p.id?.startsWith('street:')&&<small>Street</small>}
     {(p.retail||p.bus)&&<small>{distanceText(Math.hypot(p.x-anchor.x,p.z-anchor.z))}</small>}
   </button>)}
   {matches.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+12)}>More results</button>}
   {!matches.length&&<p role="status">No matches. Try a shorter name.</p>}
  </div>}
 </div>;
}

type StreetLayerProps={
 index:StreetIndex; roads:Road[]; view:View; width:number; selected?:Street;
 landmarks:(Point & {name:string})[];pins:Point[]; player?:Point;marker:Point|null;
};
export const AtlasStreets=memo(function AtlasStreets({index,roads,view,width,selected,landmarks,pins,player,marker}:StreetLayerProps){
 // Keep the label layout stable during small changes in player position.
 const step=view.w/width*8;
 const px=player?Math.round(player.x/step)*step:undefined;
 const pz=player?Math.round(player.z/step)*step:undefined;
 const labels=useMemo(()=>streetLabels(index,roads,view,width,[
  ...pins,...landmarks.map(p=>({...p,label:view.w<1100?p.name:undefined})),
  ...(px!==undefined&&pz!==undefined?[{x:px,z:pz}]:[]),...(marker?[marker]:[])
 ]),[index,roads,view,width,landmarks,pins,px,pz,marker?.x,marker?.z]);
 const d=useMemo(()=>selected&&selectedPath(selected),[selected]);
 const scale=view.w/width;
 return <g pointerEvents="none" aria-hidden="true" className="tr-street-labels">
   {d&&<path d={d} stroke="#53e6ef" fill="none" strokeWidth={5*scale} strokeLinecap="round"/>}
   {labels.map(p=><text key={p.name} data-street={p.name} pointerEvents="bounding-box" textAnchor="middle" dominantBaseline="central" fontWeight={650}
    fill={p.name===selected?.name?'#8dfaff':'#f6faf9'} stroke="#122733" strokeWidth={3.2*scale} paintOrder="stroke"
    strokeLinejoin="round" fontSize={11*scale} transform={`translate(${p.x} ${p.z}) rotate(${p.rotation})`}>{p.label}</text>)}
 </g>;
});

export function mapPick(p:Point,scale:number,pins:AtlasPlace[],places:AtlasPlace[],street?:Street,label?:Street){
 const pin=pins.find(q=>Math.hypot(q.x-p.x,q.z-p.z)<(q.retail||q.bus?12:10)*scale);
 if(pin)return pin;
 if(label)return streetPoint(label,p);
 if(street){
   const projected=streetPoint(street,p);
   if(Math.hypot(projected.x-p.x,projected.z-p.z)<12*scale)return projected;
 }
 let nearby:AtlasPlace|undefined,distance=14*scale;
 for(const q of places){
   const d=Math.hypot(q.x-p.x,q.z-p.z);
   if(d<distance){distance=d;nearby=q;}
 }
 return nearby||{...p,name:'Dropped pin',id:`pin:${Math.round(p.x)}:${Math.round(p.z)}`};
}

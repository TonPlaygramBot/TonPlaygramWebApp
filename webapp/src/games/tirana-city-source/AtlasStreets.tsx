import {memo,useMemo,useRef,useState} from 'react';
import type {AtlasPlace,StreetIndex,Road,Street} from './streetAtlas.mjs';
import {atlasResults,placeIndex,searchText,selectedPath,streetLabels,streetPoint} from './streetAtlas.mjs';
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
 findJunctions?:(query:string,anchor:Point)=>{places:AtlasPlace[];hint:string}|null;
 distanceOrigin?:string;
};

// Keep results beside the input on phones. The list below the map stays
// available for browsing, editing favourites and switching activities.
export function AtlasSearch({list,index,anchor,select,group,findJunctions,distanceOrigin}:SearchProps){
 const [query,setQuery]=useState(''),[limit,setLimit]=useState(12);
 const field=useRef<HTMLInputElement>(null);
 const rows=useMemo(()=>placeIndex(list),[list]);
 const active=!!query.trim();
 const junctions=useMemo(()=>{
   if(!index||!active||!findJunctions)return null;
   const results=findJunctions(query,anchor);
   if(!results)return null;
   // Land&co and Left & Right Hostel both start with part of a street
   // name. Preserve literal place searches that include a separator.
   const text=searchText(query);
   const literal=rows.some(row=>(row.text===text||(!results.places.length&&row.text.startsWith(text)))&&
     /[&×@]|\s[xX]\s/.test(row.point.name));
   return literal?null:results;
 },[index,rows,findJunctions,query,anchor.x,anchor.z,active]);
 const matches=useMemo(()=>junctions?.places??(active?atlasResults(index,rows,query,anchor,limit+1):[]),
   [index,rows,query,anchor.x,anchor.z,limit,active,junctions]);
 const firstStreet=index&&findJunctions&&!junctions&&matches[0]?.id?.startsWith('street:')?matches[0]:null;
 const addCrossStreet=(name:string)=>{
   setQuery(name+' & ');setLimit(12);field.current?.focus();
 };
 const choose=(p:AtlasPlace)=>{
  setQuery('');field.current?.blur();select(p);
 };
 return <div className="ts-map-search">
  <input ref={field} type="search" value={query} maxLength={index&&findJunctions?170:80} autoComplete="off" enterKeyHint="search"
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
   {junctions&&<p className="ts-junction-hint" role="status">{junctions.hint}
     {distanceOrigin&&matches.length>0&&' from '+distanceOrigin}
   </p>}
   {matches.slice(0,limit).map((p,i)=>{
    const result=<button type="button" key={p.id||i} onClick={()=>choose(p)}>
     <span>{p.name}{(p.retail||p.bus)&&<small className="tr-shop-address">{p.group}{p.street&&' · '+p.street}</small>}</span>
     {!junctions&&p.id?.startsWith('street:')&&<small>Street</small>}
     {(junctions||p.retail||p.bus)&&<small>{distanceText(Math.hypot(p.x-anchor.x,p.z-anchor.z))}</small>}
    </button>;
    if(i!==0||!firstStreet)return result;
    return <div key={p.id} className="ts-junction-choice">
      {result}
      <button type="button" aria-label="Add a cross street" onClick={()=>addCrossStreet(p.name)}>+ Cross street</button>
    </div>;
   })}
   {matches.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+12)}>More results</button>}
   {!junctions&&!matches.length&&<p role="status">No matches. Try a shorter name.</p>}
  </div>}
 </div>;
}

// As with street names, work in screen pixels. Keep the dots selectable
// even when neither side of a landmark has room for the full caption.
type Landmark=Point & {name:string};
export function landmarkLabels(landmarks:Landmark[],view:View,width:number,occupied:Point[],route:Point[]){
 const labels:(Landmark & {label:string})[]=[];
 if(view.w>=1100||width<=0||view.w<=0)return labels;
 const scale=view.w/width,height=view.h/scale;
 const px=(p:Point)=>({x:(p.x-view.x)/scale,y:(p.z-view.z)/scale});
 const reserved=[
  {l:width-62,r:width,t:0,b:211},{l:0,r:50,t:0,b:46},{l:0,r:104,t:height-55,b:height}
 ];
 for(const point of occupied){
  const {x,y}=px(point);
  reserved.push({l:x-14,r:x+14,t:y-14,b:y+14});
 }
 const visible=landmarks.filter(p=>p.x>=view.x&&p.x<=view.x+view.w&&p.z>=view.z&&p.z<=view.z+view.h);
 for(const p of visible){
  const {x,y}=px(p);
  reserved.push({l:x-5,r:x+5,t:y-5,b:y+5});
 }
 // Slice each route leg to the narrow vertical band behind a candidate.
 const line=route.map(px);
 function crosses(l:number,r:number,t:number,b:number){
  for(let i=1;i<line.length;i++){
   const a=line[i-1],z=line[i],dy=z.y-a.y;
   if(Math.max(a.y,z.y)<t||Math.min(a.y,z.y)>b)continue;
   const at=(y:number)=>a.x+(z.x-a.x)*Math.min(1,Math.max(0,(y-a.y)/dy));
   const x0=dy?at(t):a.x,x1=dy?at(b):z.x;
   if(Math.max(x0,x1)>=l&&Math.min(x0,x1)<=r)return true;
  }
  return false;
 }
 for(const p of visible){
  const {x,y}=px(p),w=p.name.length*7.4+4;
  for(const l of [x+7,x-w-7]){
   const r=l+w,t=y-20,b=y-3;
   if(l<3||t<3||r>width-3||b>height-3)continue;
   if(reserved.some(o=>o.r>l&&o.l<r&&o.t<b&&o.b>t)||crosses(l-4,r+4,t-4,b+4))continue;
   reserved.push({l,r,t,b});
   labels.push({name:p.name,label:p.name,x:view.x+(l+2)*scale,z:p.z-7*scale});
   break;
  }
 }
 return labels;
}

type StreetLayerProps={
 index:StreetIndex; roads:Road[]; view:View; width:number; selected?:Street;
 landmarks:Landmark[];pins:Point[];route?:Point[]; player?:Point;marker:Point|null;
};
export const AtlasStreets=memo(function AtlasStreets({index,roads,view,width,selected,landmarks,pins,player,marker,route}:StreetLayerProps){
 // Keep the label layout stable during small changes in player position.
 const step=view.w/width*8;
 const px=player?Math.round(player.x/step)*step:undefined;
 const pz=player?Math.round(player.z/step)*step:undefined;
 const {labels,places}=useMemo(()=>{
  const obstacles=[...pins,...(px!==undefined&&pz!==undefined?[{x:px,z:pz}]:[]),...(marker?[marker]:[])];
  const places=landmarkLabels(landmarks,view,width,obstacles,route??[]);
  const labels=streetLabels(index,roads,view,width,[...obstacles,...landmarks,...places]);
  return {labels,places};
 },[index,roads,view,width,landmarks,pins,px,pz,marker?.x,marker?.z,route]);
 const d=useMemo(()=>selected&&selectedPath(selected),[selected]);
 const scale=view.w/width;
 return <>
  <g aria-hidden="true" pointerEvents="none" className="tr-landmark-labels">
   {places.map(p=><text key={p.x+':'+p.z} x={p.x} y={p.z} fontSize={11*scale} fill="#fff"
     stroke="#112631" strokeWidth={3*scale} paintOrder="stroke" strokeLinejoin="round">{p.name}</text>)}
  </g>
  <g pointerEvents="none" aria-hidden="true" className="tr-street-labels">
   {d&&<path d={d} stroke="#53e6ef" fill="none" strokeWidth={5*scale} strokeLinecap="round"/>}
   {labels.map(p=><text key={p.name} data-street={p.name} pointerEvents="bounding-box" textAnchor="middle" dominantBaseline="central" fontWeight={650}
    fill={p.name===selected?.name?'#8dfaff':'#f6faf9'} stroke="#122733" strokeWidth={3.2*scale} paintOrder="stroke"
    strokeLinejoin="round" fontSize={11*scale} transform={`translate(${p.x} ${p.z}) rotate(${p.rotation})`}>{p.label}</text>)}
 </g></>;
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

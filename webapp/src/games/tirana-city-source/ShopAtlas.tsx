import {useMemo,useState} from 'react';
import {cityShops,groups,savedShopDetails,shopsInView,withShopSearch,type Shop} from './shopDirectory';
import {doorHours,schedules} from '../tirana-street-life/shopHours';
import {platformDirectory,type Platform} from '../tirana-street-life/platformDirectory';
import {LINE_COLOURS} from '../tirana-street-life/transitSites';
import type {AtlasPlace} from './streetAtlas.mjs';

type Place=Shop|Platform;
const empty:Place[]=[];
type Point={x:number;z:number};
type View=Point & {w:number;h:number};

export function useShopAtlas(world:Parameters<typeof cityShops>[0],places:AtlasPlace[],favorites:AtlasPlace[],tab:string,
 view:View,width:number,landmarks:Point[],player?:Point,marker?:AtlasPlace|null){
 const [choice,setChoice]=useState('');
 const group=tab==='places'?choice:'';
 const directory=useMemo(()=>cityShops(world),[world]);
 const bus=platformDirectory();
 const [line,setLine]=useState('');
 const full=useMemo(()=>{
  // Retain distinct boarding points on opposite sides of the same road.
  const existing=places.filter(p=>!p.id?.startsWith('node/')||!bus.byNode.has(Number(p.id.slice(5))));
  return [...withShopSearch(existing,directory),...bus.stops];
 },[places,directory,bus]);
 const saved=useMemo(()=>savedShopDetails(favorites,directory.byId).map(p=>{
  const station=p.id&&bus.byId.get(p.id);
  return station?{...station,...p}:p;
 }),[favorites,directory,bus]);
 const matching=useMemo<Place[]>(()=>{
  if(group==='Buses'){
   if(!line)return bus.stops;
   // Opposite platforms can have identical names and line badges. Put
   // direction first when the user is looking for one particular line.
   return bus.stops.flatMap(p=>{
    const service=p.lines.find(l=>l.ref===line);
    if(!service)return [];
    if(!service.to)return [p];
    const others=p.lines.filter(l=>l!==service).map(l=>l.ref);
    return [{...p,group:[line+' → '+service.to,...others].join(' · ')}];
   });
  }
  return group?directory.shops.filter(p=>p.group===group):empty;
 },[directory,group,bus,line]);
 const current=bus.byId.get(marker?.id||'')??directory.byId.get(marker?.id||'');
 const local=useMemo(()=>group?shopsInView(matching,view,width,[
   ...landmarks,...(player?[player]:[]),...(marker?[marker]:[])
 ]):{pins:empty,visible:empty},[matching,group,view,width,landmarks,player?.x,player?.z,marker?.x,marker?.z]);
 const selected=current&&marker&&Math.hypot(marker.x-current.x,marker.z-current.z)<1?current:undefined;
 const activePin=selected&&(!group||matching.some(p=>p.id===selected.id))?selected:undefined;
 const choose=(name:string)=>{setChoice(name);setLine('');};
 return {group,line,setLine,saved,selected,activePin,choose,byId:directory.byId,search:group?matching:full,...local};
}

export function ShopFilters({group,choose,line,setLine}:{
 group:string;choose:(group:string)=>void;line:string;setLine:(ref:string)=>void;
}){
 return <div className="tr-shop-types" role="group" aria-label="Explore places">
  <button type="button" aria-pressed={group==='Buses'} onClick={()=>choose(group==='Buses'?'':'Buses')}>Buses</button>
  {group==='Buses'&&<select aria-label="Bus line" value={line} onChange={e=>setLine(e.target.value)}>
   <option value="">All lines</option>
   {platformDirectory().refs.map(ref=><option key={ref} value={ref}>{ref}</option>)}
  </select>}
  {groups.map(name=><button type="button" key={name} aria-pressed={group===name}
   onClick={()=>choose(group===name?'':name)}>{name}</button>)}
 </div>;
}

// Original small outlines at a fixed size in screen pixels.
const pictograms:Record<string,string>={
 'Cafés':'M-6 -4H3V0Q3 5 -1 5H-2Q-6 5 -6 0ZM3 -3H5A2 2 0 0 1 5 1H3M-6 7H5',
 Food:'M-6 -6V-2Q-6 1 -2 1V7M-2 1V-6M6 7V-6Q2 -4 2 1H6',
 Markets:'M-7 -6H-5L-3 3H5L7 -3H-4M-2 6H-1M4 6H5',
 Health:'M-2 -6H2V-2H6V2H2V6H-2V2H-6V-2H-2Z',
 Shopping:'M-5 -3H5L6 6H-6ZM-2 0V-5A2 2 0 0 1 2 -5V0',
 Services:'M-6 -3H6V6H-6ZM-2 -3V-6H2V-3M-6 0H6M0 0V2',
};
export function ShopPins({pins,selected,scale}:{pins:Place[];selected?:Place;scale:number}){
 const shown=selected?[...pins,selected]:pins;
 return <g aria-label="Places in view">{shown.map(p=>
  <g key={p.id} transform={`translate(${p.x} ${p.z}) scale(${scale})`}>
   <title>{p.name}</title>
   {'lines' in p?<g>
    <circle r="11" fill="#95e5fb" stroke="#102833" strokeWidth="1.7"/>
    <rect x="-6" y="-7" width="12" height="13" rx="3" fill="#132d35"/>
    <path d="M-4 -4H4V0H-4ZM-4 2H-2V4H-4ZM2 2H4V4H2Z" fill="#95e5fb"/>
    <path d="M-4 5V8M4 5V8" stroke="#132d35" strokeWidth="2"/>
   </g>:<>
   <circle r="11" fill="#ffcb89" stroke="#102833" strokeWidth="1.7"/>
   <path d={pictograms[p.group]} stroke="#132d35" strokeWidth="1.7" fill="none" strokeLinejoin="round" strokeLinecap="round"/>
   </>}
  </g>)}</g>;
}

export function ShopDetails({shop}:{shop?:Shop}){
 if(!shop)return null;
 const slot=doorHours.get(shop.retail);
 return <div className="tr-shop-details">
  <strong>{shop.group}{shop.street&&' · '+shop.street}</strong>
  {slot!==undefined&&<small>Game hours · {schedules[slot].split('; ').join(' · ')}</small>}
 </div>;
}

export function PlatformDetails({stop,select}:{stop:Platform;select:(p:Platform)=>void}){
 const {byNode}=platformDirectory();
 return <div className="tr-platform" aria-label="Bus stop details">
  <strong>Bus stop{stop.shelter?' · Shelter':''}{stop.bench?' · Bench':''}{stop.accessible?' · Accessible':''}</strong>
  {stop.lines.length>0&&<div className="tr-platform-routes">
   {stop.lines.map(({ref,to,onward})=>{
    const title=<><b style={{borderColor:LINE_COLOURS[ref]??'#95e5fb'}}>{ref}</b>{to&&<span> → {to}</span>}</>;
    return onward.length?<details key={ref}>
     <summary>{title}</summary>
     <small>Later stops on this map</small>
     {onward.map(id=>{
      const next=byNode.get(id)!;
      return <button type="button" key={id} onClick={()=>select(next)}>{next.name}</button>;
     })}
    </details>:<div key={ref}>{title}</div>;
   })}
  </div>}
 </div>;
}

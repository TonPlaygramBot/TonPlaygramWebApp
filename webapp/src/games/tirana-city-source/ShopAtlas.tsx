import {useMemo,useState} from 'react';
import {cityShops,groups,savedShopDetails,shopsInView,withShopSearch,type Shop} from './shopDirectory';
import {doorHours,schedules} from '../tirana-street-life/shopHours';
import type {AtlasPlace} from './streetAtlas.mjs';

const empty:Shop[]=[];
type Point={x:number;z:number};
type View=Point & {w:number;h:number};

export function useShopAtlas(world:Parameters<typeof cityShops>[0],places:AtlasPlace[],favorites:AtlasPlace[],tab:string,
 view:View,width:number,landmarks:Point[],player?:Point,marker?:AtlasPlace|null){
 const [choice,setChoice]=useState('');
 const group=tab==='places'?choice:'';
 const directory=useMemo(()=>cityShops(world),[world]);
 const full=useMemo(()=>withShopSearch(places,directory),[places,directory]);
 const saved=useMemo(()=>savedShopDetails(favorites,directory.byId),[favorites,directory]);
 const matching=useMemo(()=>group?directory.shops.filter(p=>p.group===group):empty,[directory,group]);
 const current=directory.byId.get(marker?.id||'');
 const local=useMemo(()=>group?shopsInView(matching,view,width,[
   ...landmarks,...(player?[player]:[]),...(marker?[marker]:[])
 ]):{pins:empty,visible:empty},[matching,group,view,width,landmarks,player?.x,player?.z,marker?.id,marker?.x,marker?.z]);
 const selected=current&&marker&&Math.hypot(marker.x-current.x,marker.z-current.z)<1?current:undefined;
 return {group,saved,selected,choose:setChoice,byId:directory.byId,search:group?matching:full,...local};
}

export function ShopFilters({group,choose}:{group:string;choose:(group:string)=>void}){
 return <div className="tr-shop-types" role="group" aria-label="Explore businesses">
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
export function ShopPins({pins,selected,scale}:{pins:Shop[];selected?:Shop;scale:number}){
 const shown=selected?[...pins,selected]:pins;
 return <g aria-label="Businesses in view">{shown.map(p=>
  <g key={p.id} transform={`translate(${p.x} ${p.z}) scale(${scale})`}>
   <title>{p.name}</title>
   <circle r="11" fill="#ffcb89" stroke="#102833" strokeWidth="1.7"/>
   <path d={pictograms[p.group]} stroke="#132d35" strokeWidth="1.7" fill="none" strokeLinejoin="round" strokeLinecap="round"/>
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

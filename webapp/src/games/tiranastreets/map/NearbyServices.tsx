import {useMemo,useState} from 'react';
import {platformDirectory,type Platform} from '../../tirana-street-life/platformDirectory';
import {mappedBankPlaces} from '../../tirana-city-source/BankServiceMap';
import type {Shop} from '../../tirana-city-source/shopDirectory';
import type {Place} from './CityMapCore';
import type {Point,View} from './mapCore.mjs';
import {formatRouteDistance,nearbyServices} from './navigationGuidance.mjs';
import './nearbyServices.css';

type Listing=Place & {street?:string;retail?:string;lines?:Platform['lines'];accessible?:boolean};
type Result=Listing & {distance:number};
type Nearby=ReturnType<typeof useNearbyServices>;
const empty:Result[]=[];

// Keep the ranking even when two businesses share a frontage. Only the
// overlapping map dots are suppressed. Both rows remain selectable.
function resultPins(rows:Result[],view:View,width:number,occupied:Point[]){
  const scale=view.w/width,height=view.h/scale;
  const shown:Result[]=[];
  for(const p of rows){
    const x=(p.x-view.x)/scale,y=(p.z-view.z)/scale;
    if(x<13||y<13||x>width-13||y>height-13||x>width-66&&y<222||
      x<58&&y<56||x<109&&y>height-58)continue;
    const close=(q:Point)=>Math.hypot(p.x-q.x,p.z-q.z)<scale*27;
    if(!occupied.some(close)&&!shown.some(close))shown.push(p);
  }
  return shown;
}

export function useNearbyServices(active:boolean,services:Place[],shops:Map<string,Shop>,player:Point|undefined,
  selected:Place|null,view:View,width:number,landmarks:Point[]){
  const [category,setCategory]=useState('all');
  // Capture the reference pin once: inspecting a result must not move the
  // search to that result, change the order or take ownership of a task.
  const [pin,setPin]=useState<Place|null>(null);
  const anchor=pin??player;
  const groups=useMemo(()=>{
    const byGroup=new Map<string,Shop[]>();
    if(active)for(const shop of shops.values()){
      const group=byGroup.get(shop.group);
      if(group)group.push(shop);
      else byGroup.set(shop.group,[shop]);
    }
    return byGroup;
  },[active,shops]);
  const directory=groups.has(category)||category==='bus'||category==='accessible';
  const rows=useMemo<Result[]>(()=>{
    if(!active||!anchor)return empty;
    let choices:Listing[];
    if(category==='bus'||category==='accessible'){
      const stops=platformDirectory().stops;
      choices=category==='bus'?stops:stops.filter(stop=>stop.accessible);
    }else if(groups.has(category))choices=groups.get(category)!;
    else choices=[...services,...mappedBankPlaces].filter(p=>category==='all'||p.category===category||
      (category==='atm'&&p.atm));
    return nearbyServices(choices,anchor,6);
  },[active,category,groups,services,anchor?.x,anchor?.z]);
  const pins=useMemo(()=>active&&directory?resultPins(rows,view,width,[
    ...landmarks,...(player?[player]:[]),...(selected?[selected]:[]),...(pin?[pin]:[])
  ]):empty,[active,directory,rows,view,width,landmarks,player?.x,player?.z,selected?.x,selected?.z,pin]);
  return {category,setCategory,groups,rows,pins,pin,setPin,anchor,selected,player,
    pinFilter:active?category:'all',directory:active&&directory};
}

export function NearbyControls({nearby,focus,centre}:{nearby:Nearby;focus:(point:Point)=>void;centre:()=>void}){
  const {pin,setPin,player,selected,category,setCategory,groups}=nearby;
  const canPin=selected&&selected.available!==false;
  const changed=pin&&canPin&&(pin.x!==selected.x||pin.z!==selected.z);
  return <div className="ts-nearby-controls" role="group" aria-label="Service type">
    <button type="button" disabled={!player} aria-pressed={!pin} onClick={()=>{setPin(null);centre();}}>Near me</button>
    <button type="button" disabled={!canPin} aria-pressed={!!pin} aria-label="Find services near selected pin"
      onClick={()=>{if(canPin){setPin({x:selected.x,z:selected.z,name:selected.name});focus(selected);}}}>
      {changed?'Use new pin':'Near pin'}
    </button>
    <select aria-label="Nearby category" value={category} onChange={e=>setCategory(e.target.value)}>
      <option value="all">City services</option>
      <option value="bank">Banks</option>
      <option value="atm">ATMs</option>
      <option value="property">Homes</option>
      <option value="weapon">Weapons</option>
      <optgroup label="Local places">
        {[...groups.keys()].sort().map(group=><option key={group}>{group}</option>)}
      </optgroup>
      <optgroup label="Public transport">
        <option value="bus">Bus stops</option>
        <option value="accessible">Accessible stops</option>
      </optgroup>
    </select>
  </div>;
}

export function NearbyPins({nearby:{rows,pins,pin,selected},scale}:{nearby:Nearby;scale:number}){
  return <g aria-label="Nearby results" pointerEvents="none">
    {pin&&(!selected||Math.hypot(pin.x-selected.x,pin.z-selected.z)>scale*23)&&
      <circle cx={pin.x} cy={pin.z} r={10*scale} fill="none" stroke="#83f2ec" strokeWidth={2*scale}
        strokeDasharray={4*scale} aria-label={`Search origin at ${pin.name}`}/>}
    {pins.map(p=><g key={p.id} transform={`translate(${p.x} ${p.z}) scale(${scale})`}>
      <title>{p.name}</title>
      <circle r="11" stroke="#102732" strokeWidth="2" fill="#8cf2ec"/>
      <text textAnchor="middle" y="4" fill="#102732" fontSize="12" fontWeight="700">{rows.indexOf(p)+1}</text>
    </g>)}
  </g>;
}

export function NearbyResults({nearby,select,routeTo}:{nearby:Nearby;select:(point:Place)=>void;routeTo?:(point:Place)=>void}){
  const {category,directory,pin,anchor,rows,player}=nearby;
  return <section className="ts-nearby-results" aria-label="Nearby services">
    <small aria-live="polite">{anchor?'Straight-line distances from '+(pin?.name||'you'):'Select a pin to find nearby places.'}</small>
    <div key={category+'@'+pin?.x+','+pin?.z}>
      {rows.map((place,i)=><div className="ts-nearby-row" key={place.id}>
        <button type="button" onClick={()=>select(place)}>
          {directory&&<b aria-hidden="true">{i+1}</b>}
          <span>
            <strong>{place.name}</strong>
            <small>{formatRouteDistance(place.distance)}{place.street&&' · '+place.street}
              {place.accessible&&' · Accessible'}
              {!!place.lines?.length&&' · '+place.lines.map(l=>l.ref+(l.to?' → '+l.to:'')).join(' · ')}
            </small>
          </span>
        </button>
        <button type="button" disabled={!routeTo||!player} onClick={()=>{select(place);routeTo?.(place);}}
          aria-label={`Navigate to ${place.name}`}>Go</button>
      </div>)}
      {anchor&&!rows.length&&<p>No services of this type nearby.</p>}
    </div>
  </section>;
}

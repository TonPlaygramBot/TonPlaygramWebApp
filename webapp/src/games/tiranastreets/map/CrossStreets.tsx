import {useMemo,useState} from 'react';
import {searchText,selectedPath,type Street,type AtlasPlace} from '../../tirana-city-source/streetAtlas.mjs';
import type {Junction} from './streetJunctions.mjs';
import {formatRouteDistance} from './navigationGuidance.mjs';
import './crossStreets.css';

const label=(point:Junction)=>point.streets.map(s=>s.name).join(' · ');

export function CrossStreetLines({junction,scale}:{junction:Junction;scale:number}){
  const path=useMemo(()=>junction.streets.map(selectedPath).join(''),[junction]);
  return <path aria-label="Selected cross street" pointerEvents="none" d={path}
    stroke="#ffbe66" strokeWidth={5*scale} strokeLinecap="round" fill="none"/>;
}

type Props={
  street:Street;
  selected:AtlasPlace;
  junctions:Junction[];
  current?:Junction;
  select:(place:AtlasPlace)=>void;
  routeTo?:(place:AtlasPlace)=>void;
};

export function CrossStreets({street,selected,junctions,current,select,routeTo}:Props){
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState('');
  const rows=useMemo(()=>{
    const filter=searchText(query).replace(/\bhoxha tahsim\b/g,'hoxha tahsin').split(' ');
    return junctions.map(point=>({
      point,name:label(point),distance:Math.hypot(point.x-selected.x,point.z-selected.z)
    })).filter(row=>{
      const text=searchText(row.name);
      return filter.every(word=>text.includes(word));
    }).sort((a,b)=>a.distance-b.distance);
  },[junctions,selected.x,selected.z,query]);

  function choose({point:{x,z},name}:typeof rows[number]){
    setOpen(false);setQuery('');
    select({x,z,name:(street.name+' × '+name).slice(0,80),
      id:street.key+'@'+x.toFixed(1)+','+z.toFixed(1),available:true});
  }

  return <section className="ts-cross-streets" aria-label="Street pin">
    <div className="tr-street-pick">
      <div>
        <strong>{street.name}</strong>
        {current?<small className="ts-cross-name">× {label(current)}</small>:<small>Tap the blue line to move your pin.</small>}
      </div>
      {routeTo&&<button type="button" disabled={!selected.name.trim()} onClick={()=>routeTo(selected)}>Route</button>}
    </div>
    {!!junctions.length&&<>
      <button type="button" className="ts-cross-toggle" aria-label="Choose a cross street"
        aria-expanded={open} onClick={()=>{setOpen(!open);setQuery('');}}>
        Cross streets <span>{junctions.length} junction{junctions.length>1?'s':''} {open?'−':'+'}</span>
      </button>
      {open&&<div className="ts-cross-list">
        <input type="search" aria-label="Filter cross streets" placeholder="Filter cross streets" autoComplete="off"
          value={query} maxLength={80} onChange={e=>setQuery(e.target.value)}
          onKeyDown={e=>{
            if(e.nativeEvent.isComposing)return;
            if(e.key==='Enter'){
              e.preventDefault();
              if(rows.length)choose(rows[0]);
            }else if(e.key==='Escape'){
              e.preventDefault();e.stopPropagation();
              if(query)setQuery('');
              else setOpen(false);
            }
          }}/>
        <small>Straight-line distances from this pin</small>
        <div key={query} role="region" aria-label="Cross street results" className="tr-street-results">
          {rows.map(({point,name,distance},i)=><button type="button" key={i} onClick={()=>choose(rows[i])}
            aria-current={point===current?'location':undefined}>
            <span>{name}</span><small>{point===current?'Here':formatRouteDistance(distance)}</small>
          </button>)}
          {!rows.length&&<p role="status">No matching cross streets.</p>}
        </div>
      </div>}
    </>}
  </section>;
}

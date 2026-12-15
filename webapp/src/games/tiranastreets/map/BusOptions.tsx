import {useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import type {useMapViewport} from './useMapViewport';
import type {Platform} from '../../tirana-street-life/platformDirectory';
import {LINE_COLOURS} from '../../tirana-street-life/transitSites';
import {formatRouteDistance} from './navigationGuidance.mjs';
import {BUS_ACCESS_METRES,busConnections,busJourney,type BusJourney} from './busConnections';
import './busOptions.css';

type Point={x:number;z:number};
type Props={
  player:Point;
  target:Point&{name:string;id?:string;available?:boolean};
  select:(stop:Platform)=>void;
  showBus:(journey:BusJourney)=>void;
  routeTo?:(stop:Platform)=>void;
};

function Badge({line}:{line:string}){
  return <b style={{borderColor:LINE_COLOURS[line]??'#95e5fb'}}>{line}</b>;
}

export function BusOptions({player,target,select,routeTo,showBus}:Props){
  const [open,setOpen]=useState(false);
  const {links,nearby}=useMemo(()=>busConnections(player,target),
    [player.x,player.z,target.x,target.z,target.id,target.available]);
  if(!links.length&&!nearby.length)return null;
  return <div className="ts-bus-options">
    <button type="button" className="ts-bus-toggle" aria-label="Bus options" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <span>Bus options</span>
      {links.length?<><Badge line={links[0].ref}/><span>→ {links[0].to}</span></>:<span>Nearby stops</span>}
      <span aria-hidden="true">{open?'−':'+'}</span>
    </button>
    {open&&<section aria-label="Bus connections">
      <strong>{links.length?'Direct lines to ':'Stops near '}{target.name}</strong>
      <small>Straight-line distances · Within {BUS_ACCESS_METRES} m of {links.length?'each end':'this pin'}</small>
      {!!links.length&&<small>Mapped services · No live times</small>}
      {links.map(link=>{
        const {board,exit,ref,to,relation}=link;
        return <article key={relation}>
          <div><Badge line={ref}/> → {to}</div>
          <div>Board at <strong>{board.stop.name}</strong> · {formatRouteDistance(board.distance)} from you</div>
          <div>Get off at <strong>{exit.stop.name}</strong>{exit.distance>=1&&' · '+formatRouteDistance(exit.distance)+' to pin'}</div>
          <div className="ts-bus-actions">
            {routeTo&&<button type="button" aria-label={`Route to ${board.stop.name} on ${ref} toward ${to}`} onClick={()=>routeTo(board.stop)}>Route to stop</button>}
            <button type="button" aria-label={`Show ${board.stop.name} on ${ref} toward ${to}`} onClick={()=>select(board.stop)}>Show stop</button>
            <button type="button" aria-label={`Preview stops on ${ref} toward ${to}`}
              onClick={()=>{
                setOpen(false);
                showBus(busJourney(link,player,target));
              }}>Preview stops</button>
          </div>
        </article>;
      })}
      {!links.length&&<>
        <small>No direct connection found in the mapped lines.</small>
        {nearby.map(({stop,distance})=>
          <button type="button" className="ts-stop-near-pin" key={stop.id} onClick={()=>select(stop)}>
            <strong>{stop.name} · {formatRouteDistance(distance)} from pin</strong>
            <small>{stop.lines.map(l=>l.ref+(l.to?' → '+l.to:'')).join(' · ')||'Bus stop'}</small>
          </button>
        )}
      </>}
    </section>}
  </div>;
}

type StopPreview=NonNullable<ReturnType<typeof useMapViewport>['busPreview']>;

export function BusMarkers({preview:{journey:{stops,ref},index,visible},scale}:{preview:StopPreview;scale:number}){
  return <g aria-label="Mapped bus stops" pointerEvents="none">
    {visible.map(i=>{
      const stop=stops[i],active=index===i;
      return <g key={stop.id} transform={`translate(${stop.x} ${stop.z}) scale(${scale})`}>
        <title>{i+1}. {stop.name}</title>
        {active&&<circle r="19" stroke="#a8edff" strokeWidth="2" fill="none"/>}
        <circle r="14" fill="#0a222f" stroke="#0a222f" strokeWidth="3"/>
        <circle r="12.5" fill={active?'#a8edff':'none'} stroke={LINE_COLOURS[ref]??'#95e5fb'} strokeWidth="3"/>
        <text textAnchor="middle" y="4" fill={active?'#102732':'#fff'} fontSize="12" fontWeight="700">{i+1}</text>
      </g>;
    })}
  </g>;
}

export function BusPreview({preview,select,nearby}:{
  preview:StopPreview;select:Props['select'];nearby:Props['select']
}){
  const {journey,index,showBus,exitPreview}=preview;
  const {ref,to,stops}=journey;
  const active=stops[index];
  const close=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    close.current?.focus({preventScroll:true});
  },[journey]);
  return <section className="ts-bus-options ts-bus-preview" aria-label="Bus stop preview">
    <div className="ts-bus-head">
      <Badge line={ref}/>
      <div><strong>→ {to}</strong><small>{stops.length} mapped stops · No live times</small></div>
      <button type="button" ref={close} aria-label="Exit bus preview" onClick={exitPreview}>Done</button>
    </div>
    <ol style={{'--line':LINE_COLOURS[ref]??'#95e5fb'} as CSSProperties}>
      {stops.map((stop,i)=><li key={stop.id}>
        <button type="button" aria-pressed={index===i} aria-label={`Inspect stop ${i+1}, ${stop.name}`}
          aria-description={i===0?'Board':i===stops.length-1?'Get off':undefined}
          onClick={()=>showBus(journey,index===i?-1:i)}>
          <span>{i+1}</span><strong>{stop.name}</strong>
          {i===0?'Board':i===stops.length-1?'Get off':'›'}
        </button>
      </li>)}
    </ol>
    {active&&<div className="ts-bus-actions">
      <button type="button" onClick={()=>showBus(journey)}>All stops</button>
      <button type="button" onClick={()=>select(active)}>Select stop</button>
      <button type="button" aria-label={`Find services near ${active.name}`} onClick={()=>nearby(active)}>Nearby</button>
    </div>}
  </section>;
}

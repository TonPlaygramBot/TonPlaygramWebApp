import {useMemo,useState} from 'react';
import type {Platform} from '../../tirana-street-life/platformDirectory';
import {LINE_COLOURS} from '../../tirana-street-life/transitSites';
import {formatRouteDistance} from './navigationGuidance.mjs';
import {BUS_ACCESS_METRES,busConnections} from './busConnections';
import './busOptions.css';

type Point={x:number;z:number};
type Props={
  player:Point;
  target:Point&{name:string;id?:string;available?:boolean};
  select:(stop:Platform)=>void;
  routeTo?:(stop:Platform)=>void;
};

function Badge({line}:{line:string}){
  return <b style={{borderColor:LINE_COLOURS[line]??'#95e5fb'}}>{line}</b>;
}

export function BusOptions({player,target,select,routeTo}:Props){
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
      {links.map(({board,exit,ref,to,relation})=>
        <article key={relation}>
          <div><Badge line={ref}/> → {to}</div>
          <div>Board at <strong>{board.stop.name}</strong> · {formatRouteDistance(board.distance)} from you</div>
          <div>Get off at <strong>{exit.stop.name}</strong>{exit.distance>=1&&' · '+formatRouteDistance(exit.distance)+' to pin'}</div>
          <div className="ts-bus-actions">
            {routeTo&&<button type="button" aria-label={`Route to ${board.stop.name} on ${ref} toward ${to}`} onClick={()=>routeTo(board.stop)}>Route to stop</button>}
            <button type="button" aria-label={`Show ${board.stop.name} on ${ref} toward ${to}`} onClick={()=>select(board.stop)}>Show stop</button>
          </div>
        </article>
      )}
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

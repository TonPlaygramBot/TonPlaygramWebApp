import {ArrowUp,CornerUpLeft,CornerUpRight,Flag,Milestone,Split,Undo2} from 'lucide-react';
import type {Frame} from './renderer';
import {routeCue} from './raceNavigation.mjs';
import './routeReadout.css';

export function RouteReadout({frame}:{frame:Frame|null}){
  const cue=routeCue(frame);
  if(!cue)return null;
  const Glyph=cue.direction==='left'?CornerUpLeft:cue.direction==='right'?CornerUpRight:
    cue.kind==='gate'?ArrowUp:cue.kind==='finish'?Flag:cue.kind==='fork'?Split:
    cue.kind==='wrong'||cue.kind==='off'?Undo2:Milestone;
  const action=cue.kind==='wrong'||cue.kind==='off'||cue.kind==='finish'?undefined:
    frame?.drivingCue??(cue.lift?'lift':undefined);
  const distance=cue.metres;
  const text=distance===undefined?'':distance>=1000?(distance/1000).toFixed(1)+' km':
    distance<=4&&cue.kind==='corner'?'Now':Math.round(distance)+' m';
  return <div className={'rr-route-readout'+(frame?.openSprint?' rr-route-sprint':'')}
    data-kind={cue.kind} data-action={action} data-lift={action==='lift'||undefined} aria-label="Route guidance">
    <Glyph aria-hidden size={17} strokeWidth={2.5} style={{transform:`rotate(${cue.rotation??0}deg)`}}/>
    <span>{cue.label}</span>
    {text&&<b>{text}</b>}
    {action==='brake'?<em>Brake</em>:action==='lift'?<em>Lift</em>:null}
  </div>;
}

export function MapNeedle({x,y,yaw}:{x:number;y:number;yaw:number}){
  // SVG down is world +Z. The arrow's point starts at the top.
  const degrees=Number.isFinite(yaw)?180-yaw*180/Math.PI:0;
  return <g transform={`translate(${x} ${y}) rotate(${degrees})`} aria-label="Your kart">
    <circle r="8.8" fill="#0b1522" opacity=".82"/>
    <path d="M0 -9.5 L6.5 6 L0 3.5 L-6.5 6Z" fill="#bbff83" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round"/>
  </g>;
}

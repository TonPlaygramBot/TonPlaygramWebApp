import {ArrowUp,CornerUpLeft,CornerUpRight,Flag,Milestone,RotateCcw,Split} from 'lucide-react';
import type {Frame,OpenSprintStatus} from './renderer';
import {routeCue} from './raceNavigation.mjs';
import './routeReadout.css';

function SplitReadout({sprint}:{sprint:OpenSprintStatus}){
  const {choices,forkDistance}=sprint;
  if(!choices||forkDistance===undefined)return null;
  const open=forkDistance===0;
  return <aside className="rr-city-fork" aria-label="Karl Topia route split">
    <strong><Split aria-hidden size={14}/> Karl Topia
      <b>{open?'Cross a gate':Math.ceil(forkDistance)+' m'}</b>
    </strong>
    {choices.map(({route,rotation,label,metres})=>{
      const Icon=open?ArrowUp:rotation<0?CornerUpLeft:CornerUpRight;
      return <span key={route} data-route={route}>
        <Icon size={16} strokeWidth={2.6} aria-hidden style={open?{transform:`rotate(${rotation}deg)`}:undefined}/>
        {label}
        <b>{open?Math.ceil(metres)+' m':(metres/1000).toFixed(2)+' km'}</b>
      </span>;
    })}
  </aside>;
}

export function RouteReadout({frame}:{frame:Frame|null}){
  const cue=routeCue(frame);
  if(!cue&&frame?.openSprint?.choices&&!frame.countdown&&!frame.retired)
    return <SplitReadout sprint={frame.openSprint}/>;
  if(!cue)return null;
  const Glyph=cue.kind==='rejoin'?RotateCcw:cue.direction==='left'?CornerUpLeft:cue.direction==='right'?CornerUpRight:
    cue.rotation!==undefined?ArrowUp:cue.kind==='finish'?Flag:cue.kind==='fork'?Split:
    Milestone;
  const action=cue.kind==='rejoin'||cue.kind==='wrong'||cue.kind==='off'||cue.kind==='finish'?undefined:
    cue.brake?'brake':frame?.drivingCue??(cue.lift?'lift':undefined);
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

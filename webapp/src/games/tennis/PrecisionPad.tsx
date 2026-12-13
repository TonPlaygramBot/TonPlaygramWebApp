import React, { useState } from 'react';
import { clamp, HALF_LENGTH, SERVICE, type MatchState, type Seat } from './engine';
import { padLocation, padPoint, precisionZone, type PrecisionHold } from './precision';
import type { Point } from './courtRead';

type Props = {
  state: MatchState;
  seat: Seat;
  hold: PrecisionHold | null;
  enabled: boolean;
  start: (id:number, point:Point) => boolean;
  move: (id:number, point:Point | null, release:boolean) => void;
  cancel: (id:number) => void;
};

export function PrecisionPad({ state, seat, hold, enabled, start, move, cancel }: Props) {
  const zone = precisionZone(state,seat);
  const [cursor,setCursor] = useState({u:.5,v:.35});
  const [keys,setKeys] = useState(false);
  const read = (e:React.PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return zone && padPoint(zone,seat,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
  };
  const facing = state.players[1-seat];
  const opponent = padLocation('court',seat,facing);
  const pending = state.players[seat].queued > state.time
    ? state.players[seat].queuedInput?.placement : null;
  const target = hold ? hold.placement : pending;
  const marker = zone && target ? padLocation(zone,seat,target) : keys ? cursor : null;
  const styleAt = ({u,v}:{u:number;v:number})=>({ left:u*100+'%', top:v*100+'%' });
  const title = zone==='left' ? 'Left box' : zone==='right' ? 'Right box' : 'Far court';
  return (
    <div className="tr-precision">
      <div className="tr-pad-copy">
        <small>PLACEMENT</small>
        <strong>{enabled ? title : 'Stand by'}</strong>
        {hold ? hold.placement ? 'Release to hit' : 'Release to cancel' :
         enabled ? 'Tap to hit. Hold for pace.' : 'Waiting for play'}
      </div>
      <button type="button" className="tr-pad"
        aria-label={title+'. Tap to place a shot or use arrow keys and Enter'}
        disabled={!enabled || !zone}
        onPointerDown={e=>{
          setKeys(false);
          const point=read(e);
          if(e.button===0 && point && start(e.pointerId,point))
            e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>move(e.pointerId,read(e),false)}
        onPointerUp={e=>move(e.pointerId,read(e),true)}
        onPointerCancel={e=>cancel(e.pointerId)}
        onLostPointerCapture={e=>cancel(e.pointerId)}
        onKeyDown={e=>{
          const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
          const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
          if(!dx && !dy)return;
          e.preventDefault();
          setKeys(true);
          setCursor(p=>({u:clamp(p.u+dx*.08,.03,.97),v:clamp(p.v+dy*.08,.03,.9)}));
        }}
        onBlur={()=>setKeys(false)}
        onClick={e=>{
          // Pointer actions resolve on release. Keyboard and assistive clicks
          // carry detail zero and use the keyboard cursor instead.
          if(e.detail!==0 || !zone)return;
          const point=padPoint(zone,seat,cursor.u,cursor.v);
          if(point && start(-1,point))move(-1,point,true);
        }}>
        {zone==='court' && <>
          <i className="tr-pad-service" style={{height:SERVICE/HALF_LENGTH*100+'%'}}/>
          <i className="tr-pad-rival" style={styleAt(opponent)}/>
        </>}
        {zone && zone!=='court' &&
          <i className="tr-pad-wide" style={{[zone]:8}}>WIDE</i>}
        {marker && <i className="tr-pad-marker" style={styleAt(marker)}/>}
      </button>
    </div>
  );
}

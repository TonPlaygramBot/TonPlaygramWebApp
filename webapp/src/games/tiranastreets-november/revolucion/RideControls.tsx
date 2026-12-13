import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { ArrowUp, Camera, CarFront, ChevronsUp, CirclePause, Eye, LogOut, MapPin, Siren } from 'lucide-react';
import { captureCityPointer } from '../captureCityPointer';
import { MovementStick } from '../MovementStick';
import { SessionLook } from './SessionLook';
import type { SessionCamera } from './sessionCamera.mjs';
import type { rideHUD } from './cityRide.mjs';
import './rideControls.css';

type Info = NonNullable<ReturnType<typeof rideHUD>>;
type Pedal = 'gas' | 'brake' | 'rear';

function Hold({name, children, label, press}: {
  name:Pedal; children:ReactNode; label:string; press:(name:Pedal,on:boolean)=>void
}) {
  const owner=useRef<number|null>(null);
  const control=useRef(press);
  control.current=press;
  useEffect(()=>()=>control.current(name,false),[name]);
  function release(e:PointerEvent<HTMLButtonElement>) {
    if (owner.current!==e.pointerId) return;
    owner.current=null;
    press(name,false);
  }
  return <button type="button" data-pedal={name} aria-label={label}
    onPointerDown={e=>{
      if (owner.current!==null || e.button!==0) return;
      e.preventDefault();
      if (captureCityPointer(e.currentTarget,e.pointerId,()=>press(name,false))) {
        owner.current=e.pointerId;
        press(name,true);
      }
    }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
    onContextMenu={e=>e.preventDefault()}>{children}</button>;
}

export function KartPrompt({ride,board}:{ride:Info;board:()=>void}) {
  if(ride.driving) return null;
  const guide=ride.guide;
  return <>
    {guide && <span className="rv-walk-guide">
      <ArrowUp size={16} style={{transform:'rotate('+guide.angle+'rad)'}}/>{guide.name} · {guide.meters} m
    </span>}
    {ride.distance>=0 && ride.distance<=28 && (ride.available ? <button type="button" className="rv-board" aria-keyshortcuts="M" onClick={board}>
    <CarFront size={18}/>Drive kart<kbd>M</kbd>
  </button> : <span className="rv-parking">
    <ArrowUp size={16} style={{transform:'rotate('+ride.angle+'rad)'}}/>Kart · {ride.distance} m
  </span>)}
  </>;
}

export function RideControls({ride, camera, change, park, move, press, tools}: {
  ride: Info; camera:SessionCamera; change:()=>void; park:()=>void;
  move:(x:number,y:number)=>void; press:(name:Pedal,on:boolean)=>void; tools:ReactNode
}) {
  const chasing=ride.pursuit>0;
  return <section className="rv-hud rv-drive" aria-label="Kart driving">
    <SessionLook camera={camera}/>
    <div className="rv-road-top">
      <div className="rv-speed">
        <span><MapPin size={13}/>{ride.street || 'Tirana'}</span>
        <strong>{ride.speed<0?'R ':''}{Math.abs(ride.speed)} <small>KM/H</small></strong>
        <i><b style={{width:Math.abs(ride.speed)/.72+'%'}} /></i>
      </div>
      <div className="rv-ride-tools">{tools}
        <button className="rv-icon" onClick={change} aria-label="Change driving camera"><Camera size={18}/></button>
        <Hold name="rear" label="Look behind" press={press}><Eye size={18}/>Rear</Hold>
      </div>
    </div>
    {ride.guide && <div className="rv-next-stop">
      <ArrowUp size={16} style={{transform:'rotate('+ride.guide.angle+'rad)'}}/>
      {ride.guide.name} · {ride.guide.meters} m
      {ride.bend && ride.bend.meters<100 &&
        <span lang="sq" className="rv-drive-bend">{ride.bend.direction} · {ride.bend.meters} m</span>}
    </div>}
    {(chasing || ride.message) && <div className="rv-chasing" data-hot={chasing}>
      <strong><Siren size={15}/> {ride.message || (ride.contact>0 ? 'Patrol stop' : 'Pursuit')}</strong>
      {ride.units.map(unit=><span key={unit.unit}>
        <ArrowUp size={14} style={{transform:'rotate('+unit.angle+'rad)'}}/>{unit.unit} · {unit.distance} m
      </span>)}
      {ride.contact>0 && <i><b style={{width:ride.contact*100+'%'}}/></i>}
    </div>}
    <div className="rv-pedals">
      <MovementStick fastInput className="rv-stick" label="Steer kart" disabled={false}
        deadzone={.1} claim={()=>true} release={()=>{}} move={move}/>
      <Hold name="brake" label="Brake" press={press}><CirclePause size={23}/>Brake</Hold>
      <Hold name="gas" label="Accelerate" press={press}><ChevronsUp size={30}/>Gas</Hold>
      <button className="rv-park" type="button" onClick={park} aria-keyshortcuts="M" disabled={ride.brake}>
        <LogOut size={17}/>{ride.brake?'Parking…':ride.joinOnPark?'Park & join':'Park & exit'}
      </button>
    </div>
  </section>;
}

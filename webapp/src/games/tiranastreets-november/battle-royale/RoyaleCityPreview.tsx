import {useEffect,useRef,useState} from 'react';
import {StreetCareerRuntime,type StreetView} from '../street-career/StreetCareerRuntime';
import {ROYALE_DEFAULT_LOADOUT,ROYALE_LOADOUT_CHOICES,canPickRoyaleItem,validRoyaleLoadout} from './royaleStarter.mjs';
import {CarriedWeaponHud} from '../CarriedWeaponHud';
import {WEAPON_BY_ID} from '../shared/weapons.mjs';
import {touchAction} from '../touchActions';
import {MovementStick} from '../MovementStick';
import '../street-career/street-career.css';
import './royale-city.css';
import './royale-replay.css';

export default function RoyaleCityPreview({onExit}:{onExit:()=>void}){
 const root=useRef<HTMLDivElement>(null),runtime=useRef<StreetCareerRuntime|null>(null);
 const [view,setView]=useState<StreetView|null>(null),[error,setError]=useState('');
 const [message,setMessage]=useState('Loading the Tirana 27 3D map');
 const [started,setStarted]=useState(false),[round,setRound]=useState(0);
 const starting=useRef(false);
 const [loadout,setLoadout]=useState<string[]>(()=>[...ROYALE_DEFAULT_LOADOUT]);
 useEffect(()=>{
  let dead=false,g:StreetCareerRuntime|undefined;
  if(!root.current)return;
  try{
   g=new StreetCareerRuntime(root.current,v=>{if(!dead)setView({...v});},undefined,undefined,false,true);
   runtime.current=g;
   void g.load(progress=>{if(!dead)setMessage(progress);}).catch(e=>{if(!dead)setError(String(e));});
  }catch(e){setError(String(e));}
  return ()=>{dead=true;g?.dispose();runtime.current=null;};
 },[round]);
 const start=()=>{
  const g=runtime.current;
  if(starting.current||!view?.ready||started||error||!g||!validRoyaleLoadout(loadout))return;
  starting.current=true;
  if(!g.beginRoyaleInsertion(loadout)){starting.current=false;setError('The flight could not start. Restart the match to try again.');return;}
  setStarted(true);
 };
 const pick=(index:number,id:string)=>setLoadout(current=>canPickRoyaleItem(current,index,id)
   ?current.map((item,slot)=>slot===index?id:item):current);
 const press=(a:'gas'|'brake'|'reverse'|'fire')=>({
  onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{
   if(runtime.current?.input.pointerDown(e.pointerId,a,e.clientX,e.clientY))e.currentTarget.setPointerCapture(e.pointerId);
  },
  onPointerMove:(e:React.PointerEvent<HTMLButtonElement>)=>runtime.current?.input.pointerMove(e.pointerId,e.clientX,e.clientY),
  onPointerUp:(e:React.PointerEvent<HTMLButtonElement>)=>runtime.current?.input.pointerUp(e.pointerId),
  onPointerCancel:(e:React.PointerEvent<HTMLButtonElement>)=>runtime.current?.input.pointerUp(e.pointerId),
  onLostPointerCapture:(e:React.PointerEvent<HTMLButtonElement>)=>runtime.current?.input.pointerUp(e.pointerId),
 });
 const restart=()=>{starting.current=false;setView(null);setError('');setMessage('Loading the Tirana 27 3D map');setStarted(false);setRound(n=>n+1);};
 const gameOver=!!(view?.royale?.playerEliminated||view?.royale?.result);
 const player=view?.state.players.local,car=player?.carId;
 const onFoot=!!(view?.royale&&player&&!car);
 const action=(id:string)=>view?.actions.find(a=>a.id===id&&a.visible);
 const primary=action(player?.weapon?'fire':'punch'), reload=action('reload');
 const interact=view?.actions.find(a=>a.id==='interact'&&a.visible&&a.enabled&&['vehicle','exit','loot'].includes(a.kind||''));
 return <main className={`tsc tsc-royale ${car?'is-driving':'is-on-foot'}${view?.settings.leftHanded?' is-left-handed':''}`} aria-label="Tirana 27 · Battle Royale VS AI">
  <div ref={root} className="tsc-world"/>
  <header className="tsc-header"><strong>TIRANA 27 <small>BATTLE ROYALE · VS AI</small></strong><button type="button" onClick={onExit}>Leave match</button></header>
  {!view?.ready&&!error&&<div className="tsc-loading" role="status">{message}…</div>}
  {error&&<div className="tsc-error" role="alert">{error} <button type="button" onClick={restart}>Retry</button></div>}
  {!started&&view?.ready&&!error&&<section className="tsc-royale-loadout" aria-labelledby="royale-loadout-title">
   <h1 id="royale-loadout-title">Choose your loadout</h1>
   <p>Three different items. Three grenades are included. This kit is free for this match.</p>
   {loadout.map((id,slot)=><label key={slot}>Slot {slot+1}
    <select value={id} onChange={event=>pick(slot,event.currentTarget.value)}>
     {ROYALE_LOADOUT_CHOICES.map(option=><option key={option.id} value={option.id}
       disabled={!canPickRoyaleItem(loadout,slot,option.id)}>{option.label}</option>)}
    </select>
   </label>)}
   <button type="button" onClick={start} disabled={!validRoyaleLoadout(loadout)}>Start match</button>
  </section>}
  {view?.royale&&!gameOver&&<div className="tsc-royale-status">
   <span role="status">{view.royale.remaining} remaining</span>
   <label>HP {Math.ceil(player?.health??0)} <meter min={0} max={100} value={player?.health??0}/></label>
  </div>}
  {started&&view?.insertion&&<section className="tsc-royale-flight" aria-label="Flight over central Tirana">
   <div><strong>Flight over Tirana</strong><small>Choose where to jump · {view.insertion.secondsLeft}s</small>
    <progress aria-label="Flight progress" value={view.insertion.progress} max={1}/>
   </div>
   <button type="button" disabled={!view.insertion.canJump} onClick={()=>runtime.current?.jumpRoyaleInsertion()}>Jump</button>
  </section>}
  {view?.royaleGlide&&!view.paused&&<aside className="tsc-royale-glide" aria-label="Parachute controls">
   <strong>{view.royaleGlide.altitude} m</strong> · Steer left/right · Pull back to brake
  </aside>}
  {started&&view?.paused&&!view.insertion&&!gameOver&&<div className="tsc-loading"><button type="button" onClick={()=>runtime.current?.resume()}>Resume</button></div>}
  {gameOver&&view?.royaleReplay&&<div className="tsc-royale-replay" aria-label="Elimination replay">
   <p role="status">REPLAY · OPPONENT VIEW</p>
   {view.royaleReplay.impact&&<i className="tsc-royale-replay-impact" aria-hidden="true"/>}
   <button type="button" onClick={()=>runtime.current?.stopRoyaleReplay()}>Skip replay</button>
  </div>}
  {gameOver&&!view?.royaleReplay&&<section className="tsc-overview" role="status"><h2>{view?.royale?.playerEliminated?'Game Over':view?.royale?.result}</h2><button type="button" style={{pointerEvents:'auto'}} onClick={restart}>New match</button></section>}
  {started&&view?.ready&&!view.paused&&!gameOver&&<>
   <div className="tsc-look" onPointerDown={e=>{
    if(runtime.current?.input.pointerDown(e.pointerId,'look',e.clientX,e.clientY))e.currentTarget.setPointerCapture(e.pointerId);
   }} onPointerMove={e=>runtime.current?.input.pointerMove(e.pointerId,e.clientX,e.clientY)}
      onPointerUp={e=>runtime.current?.input.pointerUp(e.pointerId)}
      onPointerCancel={e=>runtime.current?.input.pointerUp(e.pointerId)}/>
   <MovementStick className="tsc-stick" label={view.royaleGlide?'Steer the parachute':'Move or steer'} disabled={false}
    claim={(id,x,y)=>runtime.current?.input.pointerDown(id,'move',x,y)??false}
    release={id=>runtime.current?.input.pointerUp(id)}
    move={(x,y)=>{if(runtime.current){runtime.current.input.touch.x=x;runtime.current.input.touch.y=y;}}}/>
   {interact&&<div className="tsc-context-action"><button type="button" onClick={()=>runtime.current?.action('interact',interact.targetId)}>{interact.label}</button></div>}
   {onFoot&&player&&<>
    <CarriedWeaponHud slots={player.carriedSlots||[]} active={player.weapon||''}
      items={Object.entries(player.inventory).flatMap(([id,ammo])=>{
        const model=WEAPON_BY_ID.get(id);
        return model&&model.category!=='equipment'?[{id,label:model.label,category:model.category,
          thumbnail:`/assets/tirana-streets/weapon-thumbnails/${id}.webp`,ammo:ammo.ammo,reserve:ammo.reserve}]:[];
      })}
      onSelect={id=>runtime.current?.action(`equip:${id}`)??false}
      onAssign={(index,id)=>runtime.current?.carryWeapon(index,id)??false}/>
    {player.weapon&&<div className={'tsc-reticle'+(view.body.aim?' is-aim':'')} aria-hidden="true"><i/><i/></div>}
    <div className="tsc-actions" aria-label="Battle Royale controls">
      <button type="button" className="tsc-slot-aim" aria-pressed={view.body.aim}
        disabled={!action('aim')?.enabled} {...touchAction(()=>runtime.current?.action('aim'),!!action('aim')?.enabled)}>AIM</button>
      <button type="button" className="tsc-slot-secondary" disabled={!reload?.enabled}
        {...touchAction(()=>runtime.current?.action('reload'),!!reload?.enabled)}>RELOAD</button>
      <button type="button" className="tsc-slot-vault" aria-label={`Grenades: ${view.royaleGrenades?.remaining??0} remaining`}
        disabled={!view.royaleGrenades?.enabled}
        {...touchAction(()=>runtime.current?.action('royale-grenade'),!!view.royaleGrenades?.enabled)}>GRENADE · {view.royaleGrenades?.remaining??0}</button>
      <button type="button" className="tsc-slot-primary" disabled={!primary?.enabled} {...press('fire')}>{primary?.label??'FIRE'}</button>
    </div>
   </>}
   {car&&<div className="tsc-actions"><button className="tsc-slot-primary" {...press('gas')}>Gas</button><button className="tsc-slot-jump" {...press('brake')}>Brake</button></div>}
  </>}
 </main>;
}

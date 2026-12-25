import {RoyaleEntryStatus} from './RoyaleEntryStatus';
import {useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {StreetCareerRuntime,type StreetView} from '../street-career/StreetCareerRuntime';
import {ROYALE_DEFAULT_LOADOUT,ROYALE_LOADOUT_CHOICES,canPickRoyaleItem,validRoyaleLoadout} from './royaleStarter.mjs';
import {royaleRecap} from './royaleRecap.mjs';
import {royaleWeatherForRound} from './royaleWeather.mjs';
import RoyaleWeeklyChallenges from './RoyaleWeeklyChallenges';
import {RelayReadout} from './RelayReadout';
import {RoyaleSprint,RoyaleTrailReview} from './RoyaleTrail';
import {SECOND_WIND,STRIDE_METERS} from './royaleTrail.mjs';
import {RoyaleMiniMap} from './RoyaleMiniMap';
import {RoyaleDuo,RoyaleMapBreak,nearestStreet} from './RoyaleDuo';
import {RoyaleDropPlanner} from './RoyaleDropPlanner';
import {CarriedWeaponHud,actionStatus} from '../CarriedWeaponHud';
import {WEAPON_BY_ID} from '../shared/weapons.mjs';
import {touchAction} from '../touchActions';
import {WORLD} from '../shared/world.mjs';
import {TERRACE_STREETS} from '../street-career/royaleRoofStairs.mjs';
import {ROYALE_ORBIT,royaleDropUv as dropUv} from './royaleInsertion.mjs';
import {MovementStick} from '../MovementStick';
import {CameraFrame,StreetLook,cameraViewLabel} from '../CameraSurface';
import {CameraOverlay} from '../OpticalSight';
import {streetOpticalView} from '../street-career/streetOpticalView.mjs';
import {Camera} from 'lucide-react';
import {useStreetButtons} from '../street-career/useStreetButtons';
import '../street-career/street-career.css';
import './royale-city.css';
import './royale-replay.css';

function cityPlannerRoads(orbit:typeof ROYALE_ORBIT){
 const lines:string[]=[];
 for(const {a,b,walk,tunnel} of WORLD.roads){
  if(walk||tunnel)continue;
  const [x1,y1]=dropUv(a[0],a[1],orbit),[x2,y2]=dropUv(b[0],b[1],orbit);
  if(Math.min(x1,x2)>1||Math.max(x1,x2)<0||Math.min(y1,y2)>1||Math.max(y1,y2)<0)continue;
  lines.push(`M${(x1*100).toFixed(2)} ${(y1*72).toFixed(2)}L${(x2*100).toFixed(2)} ${(y2*72).toFixed(2)}`);
  if(lines.length>=800)break;
 }
 return lines.join(' ');
}

export default function RoyaleCityPreview({onExit}:{onExit:()=>void}){
 const root=useRef<HTMLDivElement>(null),runtime=useRef<StreetCareerRuntime|null>(null);
 const [view,setView]=useState<StreetView|null>(null),[error,setError]=useState('');
 const [dropNotice,setDropNotice]=useState('');
 const [message,setMessage]=useState('Loading the Tirana 27 3D map');
 const [streetId,setStreetId]=useState('');
 const [matchMode,setMatchMode]=useState<'solo'|'duo'>('solo');
 const [started,setStarted]=useState(false),[round,setRound]=useState(0);
 const nextWeatherRound=useRef(0);
 const starting=useRef(false),recapTitle=useRef<HTMLHeadingElement>(null);
 const replayUsed=useRef(false);
 const [queuedKit,setQueuedKit]=useState<readonly string[]|null>(null);
 const [recapReplayAvailable,setRecapReplayAvailable]=useState(false);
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
  if(!g.beginRoyaleInsertion(loadout,nextWeatherRound.current,matchMode,streetId||undefined)){starting.current=false;setError('The flight could not start. Restart the match to try again.');return;}
  nextWeatherRound.current++;setStarted(true);
 };
 useEffect(()=>{
  const g=runtime.current;
  if(!queuedKit||!view?.ready||started||starting.current||error||!g)return;
  starting.current=true;
  if(!g.beginRoyaleInsertion(queuedKit,nextWeatherRound.current,matchMode,streetId||undefined)){
   starting.current=false;setQueuedKit(null);
   setError('The flight could not start. Return to loadout to try again.');
   return;
  }
  nextWeatherRound.current++;setStarted(true);setQueuedKit(null);
 },[queuedKit,view?.ready,started,error,matchMode,streetId]);
 const pick=(index:number,id:string)=>setLoadout(current=>canPickRoyaleItem(current,index,id)
   ?current.map((item,slot)=>slot===index?id:item):current);
 const restart=(quick=false)=>{
  starting.current=false;replayUsed.current=false;setRecapReplayAvailable(false);
  setQueuedKit(quick&&validRoyaleLoadout(loadout)?[...loadout]:null);
  setDropNotice('');setView(null);setError('');setMessage('Loading the Tirana 27 3D map');
  setStarted(false);setRound(n=>n+1);
 };
 const selectDrop=(u:number,v:number)=>{
  const accepted=runtime.current?.selectRoyaleDropTarget(u,v);
  setDropNotice(accepted?'Landing pin set':'That point is outside the remaining safe drop route');
 };
 const flight=view?.insertion;
 const inFlight=!!flight;
 const orbit=flight?.orbit??ROYALE_ORBIT;
 const roads=useMemo(()=>inFlight?cityPlannerRoads(orbit):'',[inFlight,orbit]);
 const target=flight?.target;
 const terrace=target?.terraceId&&TERRACE_STREETS.find(t=>t.id===target.terraceId)?.street;
 const street=useMemo(()=>target&&!terrace?nearestStreet(WORLD.roads,target.x,target.z):'',[target,terrace]);
 const pin=flight?.target?dropUv(flight.target.x,flight.target.z,orbit):null;
 const roofPin=flight?.target?.roof===true;
 const gameOver=!!(view?.royale?.playerEliminated||view?.royale?.result);
 const showRecap=gameOver&&!view?.royaleReplay;
 const recap=showRecap?royaleRecap(view?.royale):null;
 useEffect(()=>{if(showRecap)recapTitle.current?.focus();},[showRecap]);
 useEffect(()=>{
  if(showRecap&&!replayUsed.current)setRecapReplayAvailable(view?.royaleCanReplay===true);
 },[showRecap,view?.royaleCanReplay]);
 const playRecapReplay=()=>{
  if(replayUsed.current||!recapReplayAvailable)return;
  replayUsed.current=true;setRecapReplayAvailable(false);
  runtime.current?.replayRoyaleElimination();
 };
 const player=view?.state.players.local,car=player?.carId;
 const graphicsError=view?.graphicsError;
 const entryError=graphicsError||error;
 const entryLoading=!view?.ready&&!entryError;
 const activeMatch=started&&!!view?.royale&&!gameOver&&!view?.paused&&!view?.royaleReplay&&!graphicsError;
 // Chute controls are live before the on-foot match is created.
 const press=useStreetButtons(started&&view?.ready&&!view.paused&&!gameOver&&!view.royaleReplay&&!graphicsError
   ?runtime.current?.input:undefined);
 const map=view?.royaleZone&&player?{zone:view.royaleZone,player,roads:WORLD.roads,brief:view.royaleZoneBrief,
  supply:view.royaleSupply,ally:view.royale?.ally,relay:view.royale?.relay}:undefined;
 const onFoot=!!(view?.royale&&player&&!car);
 const camera=car?view?.settings.drivingView:view?.settings.walkingView;
 const action=(id:string)=>view?.actions.find(a=>a.id===id&&a.visible);
 const primary=action(player?.weapon?'fire':'punch'), reload=action('reload');
 const jump=action('jump'),crouch=action('crouch');
 const interact=view?.actions.find(a=>a.id==='interact'&&a.visible&&a.enabled&&['vehicle','exit','loot'].includes(a.kind||''));
 return <main className={`tsc tsc-royale ${car?'is-driving':'is-on-foot'}${view?.settings.leftHanded?' is-left-handed':''}`} style={{'--action-size':`${view?.settings.buttonSize??54}px`,'--control-opacity':view?.settings.opacity??.85} as CSSProperties}
  aria-label="Tirana 27 · Battle Royale VS AI">
  <CameraFrame mount={root}>
   {started&&view?.ready&&!view.paused&&!gameOver&&!view.royaleReplay&&!graphicsError&&runtime.current&&<StreetLook input={runtime.current.input}
    mode={view.royaleGlide?'glide':car?'drive-'+camera:camera??'walk'} reset={()=>runtime.current?.levelCamera()}/>}
   {activeMatch&&view?.ready&&onFoot&&!view.royaleGlide&&<CameraOverlay
    view={streetOpticalView(player,view.body,runtime.current?.simulation?.access)}/>}
  </CameraFrame>
  {!entryLoading&&!entryError&&<header className="tsc-header royale-neutral-header"><strong>TIRANA 27 <small>{`BATTLE ROYALE · ${matchMode.toUpperCase()} VS AI${view?.royaleWeather?` · ${view.royaleWeather.toUpperCase()}`:''}`}</small></strong>
   {activeMatch&&camera&&!view?.royaleGlide&&<button type="button" className="tsc-royale-camera"
    aria-label={`Change ${car?'driving':'walking'} camera view · ${camera}`} aria-keyshortcuts="N"
    {...touchAction(()=>runtime.current?.action('camera'))}>
    <Camera size={16} aria-hidden="true"/>{cameraViewLabel(camera)}
   </button>}
   {activeMatch&&map&&<button type="button" aria-label="Pause and open map" {...touchAction(()=>runtime.current?.pause())}>Map</button>}
   <button type="button" className="royale-neutral-exit" onClick={onExit}>Leave match</button></header>}
  {entryLoading&&<RoyaleEntryStatus message={message} mode={matchMode} onExit={onExit}/>}
  {entryError&&<RoyaleEntryStatus failed message={String(entryError)} mode={matchMode} onRetry={()=>restart()} onExit={onExit}/>}
  {!started&&!queuedKit&&view?.ready&&!error&&!graphicsError&&<section className="tsc-royale-loadout" aria-labelledby="royale-loadout-title">
   <h1 id="royale-loadout-title">Choose your loadout</h1>
   <p>Three different items. Three grenades are included. This kit is free for this match.</p>
   {loadout.map((id,slot)=><label key={slot}>Slot {slot+1}
    <select value={id} onChange={event=>pick(slot,event.currentTarget.value)}>
     {ROYALE_LOADOUT_CHOICES.map(option=><option key={option.id} value={option.id}
       disabled={!canPickRoyaleItem(loadout,slot,option.id)}>{option.label}</option>)}
    </select>
   </label>)}
   <label>Drop area
    <select value={streetId} onChange={event=>setStreetId(event.currentTarget.value)}>
     <option value="">Central Tirana</option>
     {TERRACE_STREETS.map(({id,street})=><option key={id} value={id}>{street} · stairs</option>)}
    </select>
   </label>
   <RoyaleWeeklyChallenges onEquip={()=>restart()}/>
   <fieldset className="tsc-royale-team-select">
    <legend>Local match type</legend>
    <label><input type="radio" name="royale-local-mode" checked={matchMode==='solo'} onChange={()=>setMatchMode('solo')}/> Solo Vs AI</label>
    <label><input type="radio" name="royale-local-mode" checked={matchMode==='duo'} onChange={()=>setMatchMode('duo')}/> Duo Vs AI</label>
    <small>{matchMode==='duo'?'One AI teammate and 28 rivals':'Turi alone against 29 rivals'}</small>
   </fieldset>
   <small className="tsc-relay-tip">Up to three timed relays appear as mint chevrons. Stay in the circle on foot for 1.5 s to restore HP, then armor.{matchMode==='duo'?' Nearby teammates also recover HP.':''}</small>
   <small>Cover {STRIDE_METERS} m on foot in the zone for a second wind. Your next low-stamina sprint restores {SECOND_WIND} stamina once.</small>
   <small>Next conditions: {royaleWeatherForRound(nextWeatherRound.current)?.name}</small>
   <button type="button" onClick={start} disabled={!validRoyaleLoadout(loadout)}>Start match</button>

  </section>}
  {view?.royale&&!gameOver&&!graphicsError&&<div className="tsc-royale-status">
   <span role="status">{view.royale.mode==='duo'?`${view.royale.opponentsRemaining} rivals left`:`${view.royale.remaining} remaining`}</span>
   {view.royale.mode==='duo'&&<span className="tsc-royale-ally" aria-label="AI teammate health">
    {view.royale.ally&&view.royale.ally.health>0?`ALLY · ${Math.ceil(view.royale.ally.health)} HP`:'ALLY ELIMINATED'}
   </span>}
   <label>HP {Math.ceil(player?.health??0)} <meter min={0} max={100} value={player?.health??0}/></label>
  </div>}
  {activeMatch&&player&&view?.royale?.ally&&view.royale.allyCue&&<RoyaleDuo
    player={{x:player.x,z:player.z,y:view.body.y}} ally={view.royale.ally} signal={view.royale.allyCue}
    call={()=>runtime.current?.action('royale-cue-ally')}/>}
  {activeMatch&&map&&view&&player&&<aside className="tsc-royale-info-rail" aria-label="Zone and supplies">
   <RoyaleMiniMap {...map} playerY={view.body.y}/>
   {view.royale?.relay&&<RelayReadout relay={view.royale.relay} player={player} driving={!!car}/>}
  {view?.royaleSupply&&<div className={`tsc-royale-supply ${view.royaleSupply.kind==='bonus'?'is-bonus':''}`}>
   {view.royaleSupply.canClaim?<button type="button" {...touchAction(()=>runtime.current?.action('royale-supply'))}>{view.royaleSupply.kind==='roof'?'OPEN ROOFTOP MEDKIT':view.royaleSupply.cache==='gear'?'OPEN GEAR + MEDS':'OPEN MEDICAL SUPPLY'}</button>:
    view.royaleSupply.kind==='roof'?<span>ROOFTOP MEDKIT</span>:<span role="status">{view.royaleSupply.status==='incoming'?(view.royaleSupply.carrier==='helicopter'?'HELICOPTER SUPPLY INCOMING':'PLANE SUPPLY INCOMING'):(view.royaleSupply.cache==='gear'?'GEAR + MEDS AVAILABLE':'MEDICAL SUPPLY AVAILABLE')} · {view.royaleSupply.seconds}s</span>}
  </div>}
  </aside>}
  {started&&!graphicsError&&view?.insertion&&<section className="tsc-royale-flight" aria-label="Flight over Tirana">
   {view.insertion.suspended?<div className="tsc-royale-flight-hold">
    <strong role="status">Flight paused</strong>
    <small>{pin?'Landing pin and jump time saved.':'Jump time saved.'}</small>
    <button type="button" onClick={()=>runtime.current?.resume()}>Resume flight</button>
   </div>:<>
   <div><strong>Flight over Tirana</strong><small>Choose where to jump · {view.insertion.secondsLeft}s</small>
    <progress aria-label="Flight progress" value={view.insertion.progress} max={1}/>
    <small role="status">{dropNotice||'Tap or drag to place a landing pin'}</small>
    {pin&&<small>{terrace?terrace+' · stairs':roofPin?'Rooftop':'Landing'}{street?' near '+street:''} · {view.insertion.canJump?'Clear':'Wait'}
     {view.insertion.dropSeconds?' · Auto in '+view.insertion.dropSeconds+'s':''}</small>}
   </div>
   <div className="tsc-royale-flight-buttons">
    <button type="button" disabled={!view.insertion.canJump} onClick={()=>{
     if(!runtime.current?.jumpRoyaleInsertion())setDropNotice('Jump unavailable here · wait for a clear path');
    }}>Jump</button>
    {pin&&<button type="button" className="tsc-flight-secondary" onClick={()=>{runtime.current?.clearRoyaleDropTarget();setDropNotice('');}}>Clear pin</button>}
    <button type="button" className="tsc-flight-secondary" onClick={()=>runtime.current?.pause()}>Pause flight</button>
   </div>
   <RoyaleDropPlanner roads={roads} plane={dropUv(view.insertion.x,view.insertion.z,orbit)} pin={pin}
    roof={roofPin} ready={view.insertion.canJump} select={selectDrop}/>
   </>}
  </section>}
  {view?.royaleGlide&&!view.paused&&!graphicsError&&<aside className="tsc-royale-glide" aria-label="Parachute controls">
   <strong>{view.royaleGlide.altitude} m</strong> · One hand steers · Hold both to slow down
  </aside>}
  {started&&view?.paused&&!view.insertion&&!gameOver&&!graphicsError&&(map&&view.royale?
   <RoyaleMapBreak map={map} ally={view.royale.ally} signal={view.royale.allyCue} y={view.body.y} resume={()=>runtime.current?.resume()}/>:
   <div className="tsc-loading"><button type="button" onClick={()=>runtime.current?.resume()}>Resume</button></div>)}
  {gameOver&&!graphicsError&&view?.royaleReplay&&<div className="tsc-royale-replay" aria-label="Elimination replay">
   <p role="status">REPLAY · OPPONENT VIEW</p>
   {view.royaleReplay.impact&&<i className="tsc-royale-replay-impact" aria-hidden="true"/>}
   <button type="button" onClick={()=>runtime.current?.stopRoyaleReplay()}>Skip replay</button>
  </div>}
  {recap&&!graphicsError&&<section className="tsc-royale-recap" aria-labelledby="royale-recap-title">
   <div className="tsc-recap-card">
    <p>ROUND RECAP · {matchMode.toUpperCase()} VS AI</p>
    <h2 ref={recapTitle} tabIndex={-1} id="royale-recap-title">{recap.title}</h2>
    {recap.cause&&<p className="tsc-recap-cause">{recap.cause}</p>}
    <dl>
     <div><dt>Placement</dt><dd>{recap.placement===null?'—':`#${recap.placement}`}</dd></div>
     <div><dt>Time</dt><dd>{recap.time}</dd></div>
     {recap.survivors!==null&&<div><dt>Opponents left</dt><dd>{recap.survivors}</dd></div>}
    </dl>
    {!!view?.royale?.relayCount&&<p>Relays secured · {view.royale.relayCount}/3{view.royale.relayShares>0?` · Ally heals ${view.royale.relayShares}`:''}</p>}
    {view?.royale?.trail&&<RoyaleTrailReview trail={view.royale.trail} roads={WORLD.roads}/>}
    <button type="button" className="tsc-recap-primary" onClick={()=>restart(true)}>Play again · same loadout</button>
    <button type="button" onClick={()=>restart()}>Return to loadout</button>
    {recapReplayAvailable&&<button type="button" onClick={playRecapReplay}>Watch replay again</button>}
   </div>
  </section>}
  {started&&view?.ready&&!view.paused&&!gameOver&&!graphicsError&&<>
   {view.royaleGlide?<div className="tsc-chute-hands" aria-label="Parachute steering">
    <button type="button" aria-label="Hold left parachute control" {...press('chute-left')}>LEFT</button>
    <button type="button" aria-label="Hold right parachute control" {...press('chute-right')}>RIGHT</button>
   </div>:<MovementStick fastInput className="tsc-stick" label="Move or steer" disabled={false} deadzone={view.settings.joystickDeadzone}
    claim={(id,x,y)=>runtime.current?.input.pointerDown(id,'move',x,y)??false}
    release={id=>runtime.current?.input.pointerUp(id)}
    move={(x,y)=>{if(runtime.current){runtime.current.input.touch.x=x;runtime.current.input.touch.y=y;}}}>
    {activeMatch&&onFoot&&view.royale?.trail&&<RoyaleSprint trail={view.royale.trail} stamina={view.body.stamina}
     active={view.body.sprint} enabled={!!action('sprint')?.enabled} toggle={()=>runtime.current?.action('sprint')}/>}
   </MovementStick>}
   {(interact||onFoot&&action('vault')?.enabled)&&<div className="tsc-context-action">
    {interact&&<button type="button" {...touchAction(()=>runtime.current?.action('interact',interact.targetId))}>{interact.label}</button>}
    {onFoot&&action('vault')?.enabled&&<button type="button" {...touchAction(()=>runtime.current?.action('vault'))}>{action('vault')?.label||'VAULT'}</button>}
   </div>}
   {onFoot&&player&&<>
    <CarriedWeaponHud status={activeMatch&&!view.royaleGlide?actionStatus(view.body.action,view.state.elapsed):undefined}
      slots={player.carriedSlots||[]} active={player.weapon||''}
      items={Object.entries(player.inventory).flatMap(([id,ammo])=>{
        const model=WEAPON_BY_ID.get(id);
        return model&&model.category!=='equipment'?[{id,label:model.label,category:model.category,
          thumbnail:`/assets/tirana-streets/weapon-thumbnails/${id}.webp`,ammo:ammo.ammo,reserve:ammo.reserve}]:[];
      })}
      onSelect={id=>runtime.current?.action(`equip:${id}`)??false}
      onAssign={(index,id)=>runtime.current?.carryWeapon(index,id)??false}/>
    <div className="tsc-actions" aria-label="Battle Royale controls">
      {jump&&<button type="button" className="tsc-slot-jump" disabled={!jump.enabled}
        {...touchAction(()=>runtime.current?.action('jump'),jump.enabled)}>{jump.label}</button>}
      {crouch&&<button type="button" className="tsc-slot-crouch" disabled={!crouch.enabled} aria-pressed={view.body.crouched}
        {...touchAction(()=>runtime.current?.action('crouch'),crouch.enabled)}>{crouch.label}</button>}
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
   {car&&<div className="tsc-actions"><button className="tsc-slot-primary" {...press('gas')}>Gas</button><button className="tsc-slot-jump" {...press('brake')}>Brake</button>
    <button className="tsc-slot-secondary" {...press('reverse')}>Reverse</button></div>}
  </>}
 </main>;
}


import React,{useEffect,useRef,useState} from 'react';
import {GOLF_CLUBS,aimGolfAt,currentGolfHole,recommendedGolfClub,golfTouchAim,golfTouchPower} from './golfCore.mjs';
import {createTiranaGolfScene} from './golfScene.mjs';
import {createGolfOnlineRoom} from './golfOnlineRoom.mjs';
import './tiranaGolf.css';

const messages={
 auth_required:'Identifikohu përsëri me Telegram ose Google.',disconnected:'Lidhja po rikthehet.',
 room_unavailable:'Dhoma nuk u gjet ose është mbushur.',connection_timeout:'Serveri nuk u përgjigj. Provo përsëri.',
 peer_disconnected:'Shoku nuk është i lidhur.',move_rejected:'Goditja nuk është ende e lejueshme.',
 invalid_input:'Kontrollo të dhënat e goditjes.',request_pending:'Prit kërkesën e mëparshme.',already_in_room:'Je tashmë në një dhomë.'
};

export default function TiranaGolfOnline({socket,leave}){
 const [invite,setInvite]=useState(''),[room,setRoom]=useState(null),[notice,setNotice]=useState('');
 const [linked,setLinked]=useState(Boolean(socket?.connected)),[authLost,setAuthLost]=useState(false);
 const [pending,setPending]=useState(false),[playing,setPlaying]=useState(false),[sceneFailed,setSceneFailed]=useState(false);
 const [replay,setReplay]=useState(null),[club,setClub]=useState('iron'),[heading,setHeading]=useState(0),[power,setPower]=useState(.62);
 const host=useRef(null),scene=useRef(null),transport=useRef(null),roomRef=useRef(null),drag=useRef(null),lock=useRef(false),serial=useRef(0);
 const renderable=room?.phase==='playing'||room?.phase==='complete';
 const activeSeat=room?.state.activeSeat;
 const myRound=room?.state.rounds[room.seat];
 const viewSeat=activeSeat??room?.seat;
 const round=room?.state.rounds[viewSeat];
 const hole=round&&currentGolfHole(round);
 const ready=room?.phase==='playing'&&activeSeat===room.seat&&room.connected.every(Boolean)&&
   room.serverTimeMs>=room.state.readyAt&&linked&&!authLost&&!pending&&!playing&&!sceneFailed;

 useEffect(()=>{
  if(!socket)return;
  const client=createGolfOnlineRoom(socket,{onRoom(next,latest){
   if(roomRef.current?.revision!==next?.revision)setNotice('');
   roomRef.current=next;setRoom(next);setAuthLost(false);
   if(latest)setReplay(latest);
  }});
  transport.current=client;
  let active=true;
  const timer=setInterval(async()=>{
    if(!roomRef.current||!socket.connected)return;
    const result=await client.status();
    if(active&&result.error==='auth_required'){setAuthLost(true);setNotice(messages.auth_required);}
  },900);
  const online=()=>setLinked(true);
  const offline=()=>{setLinked(false);setNotice(messages.disconnected);};
  setLinked(socket.connected);
  socket.on('connect',online);socket.on('disconnect',offline);
  return ()=>{active=false;clearInterval(timer);socket.off('connect',online);socket.off('disconnect',offline);client.dispose();transport.current=null;roomRef.current=null;};
 },[socket]);

 useEffect(()=>{
  if(!renderable||!host.current)return;
  setSceneFailed(false);
  try{scene.current=createTiranaGolfScene(host.current);}
  catch{setSceneFailed(true);}
  return ()=>{serial.current++;drag.current=null;scene.current?.dispose();scene.current=null;lock.current=false;};
 },[renderable]);

 useEffect(()=>{
  if(!round||!hole||!scene.current||lock.current)return;
  scene.current.setRound(round);
  const direction=aimGolfAt(round.ball,hole.cup);
  scene.current.setHeading(direction);setHeading(direction);setClub(recommendedGolfClub(round));setPower(round.lie==='green'?.24:.62);
 },[viewSeat,round?.holeId,round?.revision,renderable]);

 useEffect(()=>{
  if(!replay||!roomRef.current||!scene.current||lock.current)return;
  const ticket=++serial.current,renderer=scene.current,live=roomRef.current;
  const {shot,seat}=replay;
  lock.current=true;setPlaying(true);
  renderer.setRound({...live.state.rounds[seat],holeId:shot.holeId,ball:shot.start,phase:'ready'});
  renderer.setHeading(shot.controls.heading);
  async function play(){
    try{
      const shown=await renderer.playShot(shot,{actor:seat===live.seat?'turi':'rival'});
      if(shown&&serial.current===ticket)setNotice(shot.outcome==='holed'?'Në vrimë!':'Goditja u regjistrua.');
    }catch{if(serial.current===ticket)setNotice('Përsëritja 3D nuk u shfaq. Rezultati mbetet i ruajtur në dhomë.');}
    finally{
      if(serial.current!==ticket)return;
      const next=roomRef.current;
      const round=next?.state.rounds[next.state.activeSeat??next.seat];
      if(round){const course=currentGolfHole(round),h=aimGolfAt(round.ball,course.cup);
        renderer.setRound(round);renderer.setHeading(h);setHeading(h);setClub(recommendedGolfClub(round));setPower(round.lie==='green'?.24:.62);}
      lock.current=false;setPlaying(false);
      setReplay(r=>r?.eventId===replay.eventId?null:r);
    }
  }
  void play();
 },[replay,playing,renderable]);

 async function request(action){
  if(!transport.current||pending)return;
  setPending(true);
  try{const result=await action(transport.current);if(!result?.ok){if(result?.error==='auth_required')setAuthLost(true);setNotice(messages[result?.error]||'Nuk u krye. Provo përsëri.');}}
  finally{setPending(false);}
 }
 async function exit(){
  if(roomRef.current&&socket?.connected)await transport.current?.leave();
  leave?.();
 }
 function hit(force=power){
  if(!ready||lock.current||myRound?.phase!=='ready')return;
  scene.current?.unlockAudio();
  void request(t=>t.act('shot',{club,heading,power:force}));
 }
 function down(e){
  if(!ready||myRound?.phase!=='ready'||drag.current||!e.isPrimary)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,base:heading};
 }
 function move(e){
  const d=drag.current;if(d?.id!==e.pointerId)return;
  const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(!d.axis&&Math.max(Math.abs(dx),Math.abs(dy))>9)d.axis=Math.abs(dx)>Math.abs(dy)?'aim':'swing';
  if(d.axis==='aim'){
    const value=golfTouchAim(d.base,-dx,e.currentTarget.clientWidth);
    setHeading(value);scene.current?.setHeading(value);
  }
  if(d.axis==='swing'&&dy>=0)setPower(golfTouchPower(dy,Math.min(226,e.currentTarget.clientHeight*.52)));
 }
 function end(e){
  const d=drag.current;if(d?.id!==e.pointerId)return;drag.current=null;
  const dy=e.clientY-d.y;if(d.axis==='swing'&&dy>=14)hit(golfTouchPower(dy,Math.min(226,e.currentTarget.clientHeight*.52)));
 }
 if(!renderable)return <section className="tg-lobby" aria-label="Golf Online">
  <header><button type="button" onClick={exit}>Kthehu</button><small>TONPLAYGRAM SPORT</small></header>
  <div className="tg-intro"><small>DY LOJTARË · PA BASTE</small><h1>Golf Online</h1><p>Dhomë private për tre vrima.</p></div>
  {!socket&&<p role="status">Lidhja e verifikuar nuk është e disponueshme.</p>}
  {room?.phase==='waiting'? <div className="tg-modes"><p>Prit lojtarin tjetër. Dërgo kodin e ftesës:</p>
    <output aria-label="Kodi i dhomës">{room.code}</output></div>:
   <div className="tg-modes"><button type="button" disabled={!linked||pending} onClick={()=>request(t=>t.create())}>Krijo dhomë</button>
     <label>Kodi i ftesës <input value={invite} maxLength={36} onChange={e=>setInvite(e.target.value.trim())}/></label>
     <button type="button" disabled={!linked||pending||invite.length!==36} onClick={()=>request(t=>t.join(invite))}>Bashkohu</button></div>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
 return <section className="tg-game" aria-label="Ndeshja Golf Online" data-online-phase={room.phase}>
  <div ref={host} className="tg-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}/>
  <header className="tg-hud"><div className="tg-title"><button type="button" onClick={exit} aria-label="Dil nga dhoma">‹</button>
   <div><small>ONLINE · {hole?.site}</small><strong>{hole?.name}</strong></div></div>
   <p className="tg-place">{myRound.totalStrokes} — {room.state.rounds[1-room.seat].totalStrokes} goditje · Vrima {(round?.holeIndex??0)+1}/3</p></header>
  <div className="tg-bottom">
   <p className="tg-feedback" aria-live="polite">{sceneFailed?'Pamja 3D nuk u hap.':playing?'Goditja në lëvizje…':notice||(!room.connected.every(Boolean)?messages.peer_disconnected:activeSeat===room.seat?'Radha jote':'Radha e rivalit')}</p>
   {room.result&&!playing?<div className="tg-finish" role="status"><strong>{room.result.winnerSeat===null?'Barazim':room.result.winnerSeat===room.seat?'Fitove':'Fitoi rivali'}</strong>
    <span>{room.result.scores.join(' — ')} goditje</span><button type="button" onClick={exit}>Kthehu në lobby</button></div>:null}
   {myRound.phase==='hole-complete'&&<button type="button" className="tg-hit" disabled={!ready} onClick={()=>request(t=>t.act('advance'))}>Vrima tjetër</button>}
   {myRound.phase==='relief'&&<button type="button" className="tg-hit" disabled={!ready} onClick={()=>request(t=>t.act('relief'))}>Merr drop · +1 goditje</button>}
   {myRound.phase==='ready'&&<div className="tg-controls"><div className="tg-clubs" aria-label="Shkopinjtë e golfit">
    {Object.entries(GOLF_CLUBS).map(([id,item])=><button type="button" key={id} disabled={!ready} aria-pressed={club===id} onClick={()=>setClub(id)}>{item.name}</button>)}</div>
    <div className="tg-power"><label htmlFor="golf-online-power">Forca <b>{Math.round(power*100)}%</b></label>
      <input id="golf-online-power" type="range" min=".025" max="1" step=".005" value={power} disabled={!ready} onChange={e=>setPower(+e.target.value)}/></div>
    <button type="button" className="tg-hit" disabled={!ready} onClick={()=>hit()}>Godit</button></div>}
  </div>
 </section>;
}

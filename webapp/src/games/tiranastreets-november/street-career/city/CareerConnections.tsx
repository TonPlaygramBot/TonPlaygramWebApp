import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {useNavigate} from 'react-router-dom';
import {MessageCircle, PhoneOff, PictureInPicture2, Users, UserPlus} from 'lucide-react';
import {socket} from '../../../../utils/socket.js';
import {ExploreConnection, type ExploreStatus} from '../../../tirana-social/ExploreConnection';
import {ExploreCallDock} from '../../../tirana-social/ExploreCallDock';
import {ExploreSocialPanel, type SocialTab} from '../../../tirana-social/ExploreSocialPanel';
import {useExploreMedia} from '../../../tirana-social/useExploreMedia';
import {EXPLORE_LIMITS} from '../../../tirana-social/socialCore.mjs';
import {MALL_GAMES} from '../../../tirana-mall/mallCatalog.mjs';
import type {CareerRoom, ExploreRequest} from '../../../tirana-social/types';
import VoiceNote from './VoiceNote';
import {CityAppBoundary, retryableApp} from './CityAppBoundary';

const Messages=retryableApp(()=>import('../../../../pages/Messages.jsx'));

export type CareerPeer={id:string;name:string;x:number;z:number;yaw:number};
interface Props {
  open:boolean;
  player:{x:number;z:number;yaw?:number};
  onClose:()=>void;
  onOpen?:()=>void;
  onPeers?:(peers:CareerPeer[])=>void;
}
function account() {
  try {return localStorage.getItem('accountId')||'';} catch {return '';}
}

function GroupChat({room,request}:{room:CareerRoom;request:ExploreRequest}) {
  const [text,setText]=useState('');
  const [error,setError]=useState('');
  const [sending,setSending]=useState(false);
  const log=useRef<HTMLDivElement>(null);
  const last=room.messages.at(-1)?.id;
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight;},[last]);
  async function send() {
    if(sending||!text.trim())return;
    setError('');
    setSending(true);
    try {await request('chat',{text:text.trim()});setText('');}
    catch(e){setError(e instanceof Error?e.message:'Message could not be sent');}
    finally{setSending(false);}
  }
  return <>
    <p>Group chat is visible to everyone in this room, including new members. Use private messages for encrypted conversations.</p>
    <div className="te-chat" role="log" aria-label="Group messages" ref={log}>
      {room.messages.length?room.messages.map(message=><p key={message.id}>
        <strong>{message.from===room.playerId?'You':message.name}</strong> {message.text}
      </p>):<p>No messages yet. Say hello.</p>}
    </div>
    <form onSubmit={e=>{e.preventDefault();void send();}}>
      <input value={text} onChange={e=>setText(e.target.value)} maxLength={EXPLORE_LIMITS.message}
        aria-label="Group message" placeholder="Message the group…" disabled={sending}/>
      <button disabled={sending||!text.trim()}>Send</button>
    </form>
    {error&&<p role="alert">{error}</p>}
  </>;
}

function CallAudio({stream}:{stream:MediaStream}) {
  const element=useRef<HTMLAudioElement>(null);
  const [blocked,setBlocked]=useState(false);
  useEffect(()=>{
    const audio=element.current;
    if(!audio)return;
    audio.srcObject=stream;
    void audio.play().catch(()=>setBlocked(true));
    return ()=>{audio.pause();audio.srcObject=null;};
  },[stream]);
  return <>
    <audio ref={element} autoPlay onPlaying={()=>setBlocked(false)}/>
    {blocked&&<button className="te-audio-unlock" onClick={()=>void element.current?.play().catch(()=>{})}>Tap to hear call</button>}
  </>;
}

export default function CareerConnections({open, player, onClose, onOpen, onPeers}:Props) {
  const navigate=useNavigate();
  const callsEnabled=import.meta.env.VITE_CAREER_CALLS==='true';
  const [tab,setTab]=useState<SocialTab>('people');
  const [inbox,setInbox]=useState(false);
  const [room,setRoom]=useState<CareerRoom|null>(null);
  const [status,setStatus]=useState<ExploreStatus>('idle');
  const [error,setError]=useState('');
  const [notify,setNotify]=useState(true);
  const [sharing,setSharing]=useState(false);
  const [updating,setUpdating]=useState(false);
  const [ignored,setIgnored]=useState('');
  const [accountId,setAccountId]=useState(account);
  const [pipError,setPipError]=useState(false);
  const dock=useRef<HTMLDivElement>(null);
  const connection=useRef<ExploreConnection<CareerRoom>|null>(null);
  const position=useRef(player);
  position.current=player;
  const publish=useRef(onPeers);
  publish.current=onPeers;
  useEffect(()=>{
    publish.current?.(sharing&&room?room.members.flatMap(member=>
      member.id!==room.playerId&&member.position?[{id:member.id,name:member.name,...member.position}]:[]):[]);
  },[room,sharing]);
  useEffect(()=>()=>publish.current?.([]),[]);
  const inviteId=new URLSearchParams(window.location.search).get('careerGroup');
  const url=room?`${window.location.origin}/games/tiranastreets?mode=ai&activity=street-career&careerGroup=${room.id}`:'';
  const request:ExploreRequest=(action,payload)=>connection.current?.request(action,payload)??Promise.reject(Error('Join a group first.'));
  const media=useExploreMedia(room,request);
  function leave() {
    void media.stop();
    const current=connection.current;
    connection.current=null;
    current?.dispose();
    setRoom(null);
    setSharing(false);
    setUpdating(false);
    setError('');
    setStatus('idle');
    setTab('people');
  }
  function join(privateRoom:boolean,id?:string) {
    if(!accountId)return;
    leave();
    const current=new ExploreConnection<CareerRoom>(accountId,
      snapshot=>{if(connection.current===current)setRoom(snapshot);},
      message=>{
        if(connection.current!==current)return;
        if(message)leave();
        setError(message);
      },
      phase=>{
        if(connection.current!==current)return;
        setStatus(phase);
        if(phase!=='connected'){
          if(phase==='error'||phase==='reconnecting')void media.stop();
          setRoom(null);
          setSharing(false);
        }
      },
      {private:privateRoom,position:()=>({x:Math.round(position.current.x),z:Math.round(position.current.z),yaw:position.current.yaw})}
    );
    connection.current=current;
    void current.join('turi',id).catch(e=>{
      if(connection.current!==current)return;
      leave();
      setError(e.message||'Could not connect. Please try again.');
    });
  }
  useEffect(()=>{
    const identityChanged=()=>{
      const next=account();
      if(next===accountId)return;
      leave();
      setInbox(false);
      setAccountId(next);
    };
    const endGroupCall=()=>{if(connection.current)void media.stop();};
    window.addEventListener('storage',identityChanged);
    window.addEventListener('accountUpdated',identityChanged);
    window.addEventListener('social-auth-changed',identityChanged);
    window.addEventListener('friend-call:start',endGroupCall);
    socket.on('friendCall:accepted',endGroupCall);
    socket.on('social:authentication-required',leave);
    return ()=>{
      window.removeEventListener('storage',identityChanged);
      window.removeEventListener('accountUpdated',identityChanged);
      window.removeEventListener('social-auth-changed',identityChanged);
      window.removeEventListener('friend-call:start',endGroupCall);
      socket.off('friendCall:accepted',endGroupCall);
      socket.off('social:authentication-required',leave);
      connection.current?.dispose();
      connection.current=null;
    };
  },[accountId]);
  useEffect(()=>{
    if(!open){
      setInbox(false);
      if(media.starting)void media.stop();
    }
  },[open]);
  const me=room?.members.find(member=>member.id===room.playerId);
  const incoming=room?.members.find(member=>callsEnabled&&member.id!==room.playerId&&member.callJoined);
  const gameInvite=room?.invitations?.find(i=>i.to===room.playerId&&i.status==='pending');
  const alertId=gameInvite?.id||incoming?.mediaEpoch;
  const waiting=status==='connecting'||status==='reconnecting';
  const videoPeer=room?.members.find(member=>member.media.camera&&
    (member.id===room.playerId?media.local:media.remote[member.id]));
  async function pictureInPicture() {
    const videos=dock.current?.querySelectorAll('video');
    const video=Array.from(videos||[]).find(v=>v.srcObject!==media.local)??videos?.[0];
    if(!video)return;
    try {
      if(document.pictureInPictureElement===video)await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
      setPipError(false);
    }catch{setPipError(true);}
  }
  function launch(path:string) {
    const game=MALL_GAMES.find(game=>game.route===path&&game.slug!=='texasholdem');
    if(!game)return;
    leave();
    navigate(path,{state:{careerGame:game.slug}});
  }
  async function share(enabled:boolean) {
    const current=connection.current;
    if(!current||updating)return;
    setUpdating(true);
    try{
      await current.shareAvatar(enabled);
      if(connection.current===current)setSharing(enabled);
    }catch{
      if(connection.current===current){
        leave();
        setError('Left the group because the server could not confirm your privacy setting.');
      }
    }finally{if(connection.current===current)setUpdating(false);}
  }
  const privacy=<details className="career-privacy">
    <summary>Privacy settings</summary>
    {room&&onPeers&&<label><input type="checkbox" checked={sharing} disabled={updating}
      onChange={e=>void share(e.target.checked)}/> Show my avatar to group members within 120 m who also share theirs</label>}
    <label><input type="checkbox" checked={notify} onChange={e=>setNotify(e.target.checked)}/> Group call and game alerts</label>
    <p>Group membership stays active when you close this panel. Leave the group to stop sharing your presence. Block and report are under Player options.</p>
  </details>;
  if(open&&inbox)return createPortal(<section className="career-inbox" role="dialog" aria-label="Private conversations"
    onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'&&!e.defaultPrevented)setInbox(false);}}>
    <button onClick={()=>setInbox(false)}>‹ Back to connections</button>
    <CityAppBoundary name="Private messages" inline onBack={()=>setInbox(false)} backLabel="Back to connections">
      <Messages VoiceRecorder={VoiceNote} onBack={()=>setInbox(false)} groupURL={url}
        pending={<p>Opening private messages…</p>}/>
    </CityAppBoundary>
  </section>,document.body);

  return <div className="career-connections" onKeyDown={e=>{
    if(open){e.stopPropagation();if(e.key==='Escape')onClose();}
  }}>
    {open?<div className="career-connections-bg" role="dialog" aria-modal="true" aria-label="City connections">
      {room?<ExploreSocialPanel snapshot={room} media={media} request={request} tab={tab} onTab={setTab}
        onClose={onClose} onLaunch={launch} career={{callsEnabled,invite:url,private:room.private,privacy,
          chat:<GroupChat room={room} request={request}/>,onInbox:()=>setInbox(true),onLeave:leave}}/>:
      <section className="te-panel te-social-panel">
        <div className="te-social-heading">
          <div><small>TIRANA · CAREER</small><h1>Connections</h1></div>
          <button onClick={onClose} aria-label="Close connections">✕</button>
        </div>
        {error&&<p role="alert" className="te-inline-error">{error} You can keep playing offline.</p>}
        {waiting?<><p role="status">{status==='connecting'?'Joining your group…':'Connection interrupted. Reconnecting…'}</p>
          <button onClick={leave}>Cancel</button></>:<>
          <button className="career-connect-option" onClick={()=>setInbox(true)}><MessageCircle/>Private messages &amp; voice notes</button>
          {accountId?<><p>Join up to three other players for group chat and game invites. Your career progress stays local.</p>
            {inviteId&&<button className="career-connect-option" onClick={()=>join(true,inviteId)}><UserPlus/>Join invited group</button>}
            <button className="career-connect-option" onClick={()=>join(true)}><UserPlus/>Create invite-only group</button>
            <button className="career-connect-option" onClick={()=>join(false)}><Users/>Join public group</button>
            <p>Other members see your profile. {callsEnabled?'Your microphone and camera stay off until you join a call.':'Group calls are unavailable.'}</p>
            {privacy}</>:<p>Sign in to your TonPlaygram account for group chat and invitations. You can keep playing offline.</p>}
          <button onClick={onClose}>Back to city</button>
        </>}
      </section>}
    </div>:room&&media.local?<div className="career-call" ref={dock}>
      {media.error&&<small role="alert">{media.error}</small>}
      {pipError&&<small role="status">Floating video unavailable. Use this dock.</small>}
      <ExploreCallDock members={room.members} playerId={room.playerId} local={media.local} remote={media.remote}
        onControls={onOpen?()=>{setTab('live');onOpen();}:undefined}/>
      <div>
        <button disabled={media.changing} onClick={()=>void media.mute()}>{me?.media.microphone?'Mute mic':'Unmute'}</button>
        {media.local.getVideoTracks().length>0&&<button disabled={media.changing} onClick={()=>void media.toggleCamera()}>{me?.media.camera?'Cam off':'Cam on'}</button>}
        {document.pictureInPictureEnabled&&videoPeer&&<button aria-label="Picture in picture" onClick={()=>void pictureInPicture()}><PictureInPicture2 size={16}/></button>}
        <button aria-label="End call" onClick={()=>void media.stop()}><PhoneOff size={16}/></button>
      </div>
    </div>:notify&&alertId&&alertId!==ignored&&onOpen?<div role="status" className="career-call-alert">
      <button onClick={()=>{setTab(gameInvite?'invites':'live');setIgnored(alertId);onOpen();}}>
        {gameInvite?`${gameInvite.fromName} invited you to ${gameInvite.gameName}`:`${incoming?.name} started a group call`}
      </button>
      <button aria-label="Dismiss invitation" onClick={()=>setIgnored(alertId)}>✕</button>
    </div>:null}
    {Object.entries(media.remote).map(([id,stream])=><CallAudio key={id} stream={stream}/>)}
  </div>;
}

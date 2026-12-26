import {useEffect,useRef,useState,type ReactNode} from 'react';
import {acceptFriendRequest,listFriendRequests,listFriends,rejectFriendRequest,sendFriendRequest,socket} from './socialApi.mjs';
import {MALL_GAMES} from '../tirana-mall/mallCatalog.mjs';
import {ExploreCallDock} from './ExploreCallDock';
import {EXPLORE_CHARACTERS,PROXIMITY_METRES,saveExploreCharacter} from './socialCore.mjs';
import type {ExploreRequest,SocialSnapshot,GameInvitation,Member} from './types';
import type {useExploreMedia} from './useExploreMedia';
export type SocialTab='people'|'live'|'invites'|'chat';
type Media=ReturnType<typeof useExploreMedia>;

export function ExploreSocialPanel({snapshot,request,media,tab,onTab,onClose,onLaunch,career}:{
  career?:{callsEnabled:boolean;invite:string;private:boolean;chat:ReactNode;privacy:ReactNode;onLeave:()=>void;onInbox:()=>void};
  snapshot:SocialSnapshot|null;request:ExploreRequest;media:Media;tab:SocialTab;
  onTab:(tab:SocialTab)=>void;onClose:()=>void;onLaunch:(path:string)=>void;
}) {
  const me=snapshot?.members.find(member=>member.id===snapshot.playerId);
  const [notice,setNotice]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [friends,setFriends]=useState<any[]>([]),[friendRequests,setFriendRequests]=useState<any[]>([]),[sent,setSent]=useState<Set<string>>(()=>new Set());
  const [gameId,setGameId]=useState(MALL_GAMES[0]?.slug||''),[recipient,setRecipient]=useState('');
  const version=useRef(0);
  const mine=me?.socialId||'';
  const peers=(snapshot?.members||[]).filter(member=>member.id!==snapshot?.playerId);
  const incoming=friendRequests.filter(item=>String(item.toId??item.to)===mine);
  const invitations=snapshot?.invitations||[];
  const tabs:SocialTab[]=career?career.callsEnabled?['people','chat','live','invites']:['people','chat','invites']:['people','live','invites'];
  const inviteURL=career?.invite??(snapshot?`${window.location.origin}/games/kartroyale?mode=ai&activity=explore&exploreRoom=${snapshot.id}`:'');
  async function refreshFriends(){
    if(!mine)return;const id=++version.current;
    const [nextFriends,nextRequests]=await Promise.all([listFriends(mine),listFriendRequests(mine)]);
    if(version.current!==id)return;
    if(!Array.isArray(nextFriends)||!Array.isArray(nextRequests))throw Error(('error' in nextFriends&&nextFriends.error)||('error' in nextRequests&&nextRequests.error)||'Friends are unavailable. Try refreshing.');
    setFriends(nextFriends);setFriendRequests(nextRequests);
  }
  useEffect(()=>{
    const refresh=()=>void refreshFriends().catch(e=>setError(e.message));
    refresh();socket.on('friendRequest',refresh);socket.on('friendRequestAccepted',refresh);
    return()=>{version.current++;socket.off('friendRequest',refresh);socket.off('friendRequestAccepted',refresh);};
  },[mine]);
  async function run(action:()=>Promise<unknown>){if(busy)return;setBusy(true);setError('');try{await action();}catch(e){setError(e instanceof Error?e.message:'Action failed');}finally{setBusy(false);}}
  const isFriend=(member:Member)=>friends.some(friend=>String(friend.socialId??friend.telegramId??friend.accountId)===member.socialId);
  const isSent=(member:Member)=>sent.has(member.id)||friendRequests.some(item=>String(item.fromId??item.from)===mine&&String(item.toId??item.to)===member.socialId);
  function invitationCard(invitation:GameInvitation){
    const receiving=invitation.to===snapshot?.playerId;
    return <article className="te-invitation" key={invitation.id}>
      <b>{invitation.gameName}</b><p>{receiving?`${invitation.fromName} invited you`:`Invitation to ${invitation.toName}`} · {invitation.status}</p>
      {invitation.status==='pending'&&receiving?<div className="te-button-row"><button disabled={busy} onClick={()=>void run(async()=>{await request('game-invite-response',{id:invitation.id,accept:true});setNotice('Invitation accepted. Open the lobby when you are ready.');})}>ACCEPT</button><button disabled={busy} onClick={()=>void run(()=>request('game-invite-response',{id:invitation.id,accept:false}))}>DECLINE</button></div>:invitation.status==='accepted'?<button onClick={()=>onLaunch(invitation.path)}>MEET IN LOBBY</button>:null}
    </article>;
  }
  return <section className="te-panel te-social-panel" aria-label="Social controls">
    <div className="te-social-heading"><div><small>TIRANA · LIVE CITY</small><h1>{career?(career.private?'Invite-only group':'Public group'):'Meet. Explore. Play.'}</h1></div><button onClick={onClose} aria-label="Close social controls">✕</button></div>
    <nav className="te-social-tabs" aria-label="City social tabs">{tabs.map(value=><button key={value} aria-pressed={value===tab} onClick={()=>onTab(value)}>{value.toUpperCase()}{value==='invites'&&invitations.some(i=>i.to===snapshot?.playerId&&i.status==='pending')?' •':''}</button>)}</nav>
    {error&&<p role="alert" className="te-inline-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {career&&tab==='chat'&&career.chat}
    {career&&tab!=='live'&&(media.starting||media.local)&&<button onClick={()=>onTab('live')}>CALL CONTROLS</button>}
    {tab==='people'&&<>
      {career?<><p>{snapshot?.members.length} of 4 players · Anyone with the link can join while the group is open.</p>
        <button disabled={!!media.local||media.starting} onClick={career.onInbox}>PRIVATE MESSAGES &amp; VOICE NOTES</button>
        {(media.local||media.starting)&&<p>End your group call before opening private conversations.</p>}
        {career.privacy}</>
        :<p>Meet the people in this city instance. Friends stay connected through your TonPlayGram account.</p>}
      <label>{career?'Group invitation link':'Invite a friend to this city'}<input readOnly value={inviteURL} onFocus={event=>event.currentTarget.select()}/></label>
      <button disabled={!snapshot} onClick={()=>void run(async()=>{
        if(!navigator.clipboard)throw Error('Select the link above and copy it to share.');
        await navigator.clipboard.writeText(inviteURL);
        setNotice('Invitation copied.');
      })}>{career?'COPY GROUP LINK':'COPY CITY LINK'}</button>
      {incoming.length>0&&<div className="te-friend-inbox"><h2>Friend requests</h2>{incoming.map(item=><article key={item.requestId||item._id}><b>{item.fromName||'Player'}</b><div className="te-button-row"><button disabled={busy} onClick={()=>void run(async()=>{await acceptFriendRequest(item.requestId||item._id);await refreshFriends();setNotice('Friend added.');})}>ACCEPT FRIEND</button><button disabled={busy} onClick={()=>void run(async()=>{await rejectFriendRequest(item.requestId||item._id);await refreshFriends();})}>DECLINE</button></div></article>)}</div>}
      <div className="te-people">{snapshot?.members.map(member=><article key={member.id}>
        <strong>{member.name}{member.id===snapshot.playerId?' (you)':isFriend(member)?' · Friend':''}</strong><small>{member.media.camera?'Camera live':member.media.microphone?'Voice live':member.callJoined?'In call · muted':'Exploring Tirana'}</small>
        {member.id!==snapshot.playerId&&<><button disabled={busy||isFriend(member)||isSent(member)} onClick={()=>void run(async()=>{await sendFriendRequest(mine,member.socialId);setSent(old=>new Set([...old,member.id]));await refreshFriends();setNotice('Friend request sent.');})}>{isFriend(member)?'FRIENDS':isSent(member)?'REQUEST SENT':'ADD FRIEND'}</button><button onClick={()=>{setRecipient(member.id);onTab('invites');}}>INVITE TO GAME</button><details><summary>Player options</summary><button disabled={busy} onClick={()=>void run(()=>request('block',{to:member.id}))}>BLOCK THIS SESSION</button><button disabled={busy} onClick={()=>void run(async()=>{await request('report',{to:member.id,reason:career?'Inappropriate behaviour in Career':'Inappropriate behaviour in Explore'});setNotice('Report submitted to the server operator.');})}>REPORT</button></details></>}
      </article>)}</div>
      {!career&&friends.length>0&&<p>{friends.length} friends on your account. <a href="/messages">Open messages and friend calls</a></p>}
      <button disabled={busy} onClick={()=>void run(refreshFriends)}>REFRESH FRIENDS</button>
      {!career&&<label>Your character<select value={me?.appearance||'turi'} disabled={busy||!me} onChange={event=>{const appearance=event.target.value;void run(async()=>{await request('appearance',{appearance});try{saveExploreCharacter(localStorage,appearance);}catch{}});}}>{EXPLORE_CHARACTERS.map(character=><option key={character.id} value={character.id}>{character.label}</option>)}</select></label>}
    </>}
    {(!career||career.callsEnabled)&&tab==='live'&&<>
      <div className="te-live">
        <b>{media.local?(me?.nearby?'NEARBY VOICE':'LIVE WITH THIS ROOM'):'CAMERA & MICROPHONE OFF'}</b>
        <p>{media.local?'Only people who join the call can hear and see you. Leaving or hiding the page stops capture.':'Join voice or video to speak while exploring. Camera and microphone start only when you choose.'}</p>
        {media.error&&<p role="alert">{media.error}</p>}
        {media.local?<><button disabled={media.changing} onClick={()=>void media.mute()}>{me?.media.microphone?'MUTE MIC':'UNMUTE MIC'}</button>
          {media.local.getVideoTracks().length>0?<button disabled={media.changing} onClick={()=>void media.toggleCamera()}>{me?.media.camera?'CAMERA OFF':'CAMERA ON'}</button>:
            !me?.nearby&&<button disabled={media.starting} onClick={()=>void media.start(true)}>SWITCH TO VIDEO</button>}
          <button onClick={()=>void media.stop()}>END CALL</button></>:media.starting?
          <button onClick={()=>void media.stop()}>CANCEL JOIN</button>:
          <><button disabled={!snapshot} onClick={()=>void media.start(false)}>JOIN VOICE</button>
            <button disabled={!snapshot} onClick={()=>void media.start(true)}>JOIN VIDEO</button>
            {career&&<>
              <p>Nearby voice uses your in-game position to connect with group members who also opted in within {PROXIMITY_METRES} m. It works separately from group calls.</p>
              <button disabled={!snapshot} onClick={()=>void media.start(false,true)}>JOIN NEARBY VOICE</button>
            </>}
          </>}
      </div>
      <ExploreCallDock members={snapshot?.members||[]} playerId={snapshot?.playerId||''} local={media.local} remote={media.remote} expanded/>
      <p>Video tiles remain visible while you walk or drive. Your city movement pauses while this panel is open.</p>
    </>}
    {tab==='invites'&&<><p>Invite someone here to a game lobby. Agree on a table and any stake there; accepting this invitation spends no TPG.</p><label>Game hall<select value={gameId} onChange={event=>setGameId(event.target.value)}>{MALL_GAMES.filter(game=>!career||game.slug!=='texasholdem').map(game=><option key={game.slug} value={game.slug}>{game.name}</option>)}</select></label><label>Invite player<select value={recipient} onChange={event=>setRecipient(event.target.value)}><option value="">Choose someone in the city</option>{peers.map(member=><option key={member.id} value={member.id}>{member.name}</option>)}</select></label><button disabled={busy||!gameId||!peers.some(member=>member.id===recipient)} onClick={()=>void run(async()=>{await request('game-invite',{to:recipient,gameId});setNotice('Game invitation sent.');})}>SEND GAME INVITATION</button><div>{invitations.length?invitations.map(invitationCard):<p>No active invitations. Invitations expire after two minutes.</p>}</div></>}
    {career&&<button className="te-leave" onClick={career.onLeave}>LEAVE GROUP</button>}
    <button onClick={onClose}>CLOSE PANEL</button>
  </section>;
}

import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import CareerConnections from './CareerConnections';
import VoiceNote from './VoiceNote';

const api=vi.hoisted(()=>({
  socket:{connected:true,emit:vi.fn(),on:vi.fn(),off:vi.fn(),timeout(){return this;}},
  proof:vi.fn(()=>({initData:'verified'}))
}));
vi.mock('../../../../utils/socket.js',()=>({socket:api.socket,getCurrentSocialCallProof:api.proof,refreshSocketAuthIdentity:vi.fn()}));
vi.mock('../../../../utils/api.js',()=>({
  listFriends:async()=>[],listFriendRequests:async()=>[],sendFriendRequest:vi.fn(),
  acceptFriendRequest:vi.fn(),rejectFriendRequest:vi.fn()
}));

globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const handlers=new Map();
const dispatch=(event,payload)=>{for(const handler of handlers.get(event)||[])handler(payload);};
let root,host,snapshot,tracks,props,actions;
const track=kind=>({kind,enabled:true,readyState:'live',stop:vi.fn(function(){this.readyState='ended';}),addEventListener:vi.fn()});
const member=id=>({id,name:id,socialId:id,callJoined:false,mediaEpoch:'',media:{camera:false,microphone:false}});
beforeEach(()=>{
  localStorage.clear();localStorage.setItem('accountId','alice');
  vi.useFakeTimers();vi.clearAllMocks();
  vi.stubGlobal('RTCPeerConnection',class {});
  vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});
  host=document.createElement('div');document.body.append(host);root=createRoot(host);
  actions=[];tracks=[];handlers.clear();
  props={open:true,player:{x:15,z:21,yaw:1},onClose:vi.fn(),onOpen:vi.fn(),onPeers:vi.fn()};
  snapshot={career:true,private:true,id:'room',version:1,playerId:'alice',members:[member('alice'),member('bob')],messages:[],invitations:[]};
  api.socket.on.mockImplementation((event,handler)=>{
    if(!handlers.has(event))handlers.set(event,new Set());
    handlers.get(event).add(handler);
  });
  api.socket.off.mockImplementation((event,handler)=>handlers.get(event)?.delete(handler));
  api.socket.emit.mockImplementation((event,payload,ack)=>{
    if(event==='social:authenticate')return ack(null,{success:true,accountId:'alice'});
    expect(event).toBe('explore:request');
    actions.push(payload);
    const {action}=payload;
    if(action==='join-career')return ack(null,{success:true,data:snapshot});
    if(action==='media'||action==='media-state'){
      snapshot={...snapshot,members:[{...snapshot.members[0],media:payload.media,
        callJoined:!!payload.epoch,mediaEpoch:payload.epoch},snapshot.members[1]]};
      dispatch('explore:snapshot',snapshot);
    }
    ack(null,{success:true,data:{epoch:'call-1'}});
  });
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:vi.fn(async({video})=>{
    tracks=[track('audio'),...(video?[track('video')]:[])];
    return {getTracks:()=>tracks,getAudioTracks:()=>tracks.slice(0,1),getVideoTracks:()=>tracks.slice(1)};
  })}});
});
afterEach(async()=>{
  await act(async()=>root.unmount());host.remove();vi.useRealTimers();vi.restoreAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();
});
const render=async(open=true)=>act(async()=>root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}>
  <CareerConnections {...props} open={open}/>
</MemoryRouter>));
const button=label=>[...host.querySelectorAll('button')].find(b=>b.textContent===label||b.getAttribute('aria-label')===label);
const click=async label=>{const b=button(label);expect(b,label).toBeTruthy();await act(async()=>b.click());};
const join=async()=>{await render();await click('Create invite-only group');};
const tick=async()=>act(async()=>vi.advanceTimersByTimeAsync(250));

it('keeps unverified Career calls unavailable by default',async()=>{
  vi.stubEnv('VITE_CAREER_CALLS','');
  await join();expect(button('LIVE')).toBeUndefined();
  expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
});

it('requires an explicit join and fresh social proof, including for guests',async()=>{
  localStorage.clear();await render();
  expect(button('Join public group')).toBeUndefined();
  expect(host.textContent).toContain('playing offline');
  await act(async()=>{localStorage.setItem('accountId','alice');window.dispatchEvent(new Event('accountUpdated'));});
  expect(actions).toHaveLength(0);
  await click('Join public group');
  expect(api.proof).toHaveBeenCalledOnce();
  expect(actions[0]).toMatchObject({action:'join-career',private:false});
  expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
});

it('never sends a player position by default, opts in explicitly and clears peers on leave',async()=>{
  await join();await tick();
  expect(actions.some(action=>action.x!==undefined)).toBe(false);
  await act(async()=>host.querySelectorAll('input[type="checkbox"]')[0].click());
  await tick();
  expect(actions.at(-1)).toMatchObject({action:'presence',x:15,z:21,yaw:1});
  const bob={...member('bob'),position:{x:1,z:2,yaw:3}};
  await act(async()=>dispatch('explore:snapshot',{...snapshot,members:[snapshot.members[0],bob]}));
  expect(props.onPeers).toHaveBeenLastCalledWith([{id:'bob',name:'bob',...bob.position}]);
  await click('LEAVE GROUP');
  expect(props.onPeers).toHaveBeenLastCalledWith([]);
  expect(actions.at(-1).action).toBe('leave');
});

it('keeps video in the small dock, with working mic, camera and end-call controls',async()=>{
  vi.stubEnv('VITE_CAREER_CALLS','true');
  await join();await click('LIVE');await click('JOIN VIDEO');
  expect(tracks).toHaveLength(2);
  await render(false);
  expect(host.querySelector('.career-call video')).toBeTruthy();
  await click('Mute mic');expect(tracks[0].enabled).toBe(false);
  await click('Cam off');expect(tracks[1].enabled).toBe(false);
  await click('End call');expect(tracks.every(t=>t.readyState==='ended')).toBe(true);
});

it('stops nearby voice on a disconnect and sends no camera request',async()=>{
  vi.stubEnv('VITE_CAREER_CALLS','true');
  await join();await click('LIVE');await click('JOIN NEARBY VOICE');
  expect(actions.find(a=>a.action==='prepare-media').nearby).toBe(true);
  expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith(expect.objectContaining({video:false}));
  await act(async()=>dispatch('disconnect'));
  expect(tracks[0].stop).toHaveBeenCalled();
});

it('posts group text only on send, with the room and signed account',async()=>{
  await join();await click('CHAT');
  const input=host.querySelector('form input');
  await act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'Hello group');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await click('Send');
  expect(actions.at(-1)).toMatchObject({action:'chat',roomId:'room',accountId:'alice',text:'Hello group'});
});

it('recording produces an unsent audio draft and releases the microphone',async()=>{
  vi.stubGlobal('MediaRecorder',class {
    mimeType='audio/webm';
    start(){this.state='recording';}
    stop(){this.state='inactive';this.ondataavailable({data:new Blob(['test'])});this.onstop();}
  });
  const draft=vi.fn();
  await act(async()=>root.render(<VoiceNote onDraft={draft}/>));
  expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
  await click('Record voice note · 30s max');await click('Stop & attach');
  expect(draft).toHaveBeenCalledWith(expect.objectContaining({type:'audio/webm',size:4}));
  expect(tracks[0].stop).toHaveBeenCalled();
  expect(api.socket.emit).not.toHaveBeenCalled();
});

it('discards a late microphone grant after cancelling a voice note',async()=>{
  let resolve;
  const late=track('audio'),draft=vi.fn();
  vi.stubGlobal('MediaRecorder',class {});
  navigator.mediaDevices.getUserMedia.mockImplementation(()=>new Promise(done=>{resolve=done;}));
  await act(async()=>root.render(<VoiceNote onDraft={draft}/>));
  await click('Record voice note · 30s max');await click('Cancel');
  await act(async()=>resolve({getTracks:()=>[late]}));
  expect(late.stop).toHaveBeenCalledOnce();
  expect(draft).not.toHaveBeenCalled();
});

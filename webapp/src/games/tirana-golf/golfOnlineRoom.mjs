export const GOLF_ONLINE_EVENT='royaleFree:request';
// Consumes a connected, authenticated socket supplied by the platform. Never supplies an identity.
export function createGolfOnlineRoom(socket,{onRoom=()=>{},timeout=4500}={}){
 if(!socket||typeof socket.timeout!=='function')throw new TypeError('An authenticated socket is required');
 let room=null, code=null, pending=false;
 let lastPlayedEvent=0, disposed=false, needsResume=false, transportEpoch=0;
 async function request(op,fields={}){
   if(disposed)return {ok:false,error:'closed'};
   if(!socket.connected)return {ok:false,error:'disconnected'};
   if(pending)return {ok:false,error:'request_pending'};
   pending=true;const issued=transportEpoch;
   try{
     const response=await socket.timeout(timeout).emitWithAck(GOLF_ONLINE_EVENT,{op,game:'golf',...(code?{code}:{}),...fields});
     if(disposed)return {ok:false,error:'closed'};
     if(issued!==transportEpoch||!socket.connected)return {ok:false,error:'disconnected'};
     if(!response?.ok){
       if(code&&(response?.error==='auth_required'||(op==='status'&&response?.error==='room_unavailable')))needsResume=true;
       return response??{ok:false,error:'no_response'};
     }
     const next=response.room;
     if(next&&room?.code===next.code&&room.revision>next.revision)return {ok:true,room};
     if(next?.code!==room?.code)lastPlayedEvent=0;
     room=next;code=next?.code??null;needsResume=false;
     const latest=room?.state?.lastShot;
     const shot=latest&&latest.eventId>lastPlayedEvent?latest:null;
     if(shot)lastPlayedEvent=shot.eventId;
     onRoom(room,shot);
     return {ok:true,room};
   }catch{return {ok:false,error:'connection_timeout'};}
   finally{pending=false;}
 }
 async function resume(){return code?request('resume'):{ok:false,error:'no_room'};}
 function onDisconnect(){transportEpoch++;needsResume=Boolean(code);}
 function onConnect(){if(needsResume)void resume();}
 socket.on('connect',onConnect);
 socket.on('disconnect',onDisconnect);
 return {
   create:()=>request('create'),
   join:invitation=>request('join',{code:invitation}),
   status:()=>needsResume?resume():request('status'),
   resume,
   act(kind,controls={}){
     if(needsResume)return Promise.resolve({ok:false,error:'disconnected'});
     const current=room?.state?.rounds[room.seat];
     if(!current)return Promise.resolve({ok:false,error:'no_room'});
     if(room.phase!=='playing'||room.state.activeSeat!==room.seat)return Promise.resolve({ok:false,error:'not_your_turn'});
     const input=kind==='shot'?{kind,revision:current.revision,club:controls.club,heading:controls.heading,power:controls.power}
       :{kind,revision:current.revision};
     return request('input',{sequence:room.lastSequence+1,input});
   },
   leave:()=>request('leave'),
   dispose(){disposed=true;socket.off('connect',onConnect);socket.off('disconnect',onDisconnect);}
 };
}

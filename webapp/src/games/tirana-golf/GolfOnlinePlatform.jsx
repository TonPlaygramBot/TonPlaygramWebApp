import React,{useEffect,useState} from 'react';
import {socket} from '../../utils/socket.js';
import TiranaGolf from './TiranaGolf.jsx';
import TiranaGolfOnline from './TiranaGolfOnline.jsx';

function Online(props){return <TiranaGolfOnline {...props} socket={socket}/>;}

export default function GolfOnlinePlatform({onExit}){
 const [available,setAvailable]=useState(false),[identityEpoch,setIdentityEpoch]=useState(0);
 useEffect(()=>{
  let generation=0,pending=false,alive=true;
  const probe=async()=>{
   if(!socket.connected||pending)return;
   const issued=generation,id=socket.id;pending=true;
   try{
    const answer=await socket.timeout(1500).emitWithAck('golfOnline:availability');
    if(alive&&issued===generation&&socket.connected&&socket.id===id)setAvailable(answer?.ok===true);
   }catch{
    if(alive&&issued===generation)setAvailable(false);
   }finally{pending=false;}
  };
  const disconnected=()=>{generation++;setAvailable(false);};
  const identityChanged=()=>{disconnected();setIdentityEpoch(n=>n+1);};
  socket.on('connect',probe);
  socket.on('disconnect',disconnected);
  socket.on('social:authentication-required',identityChanged);
  window.addEventListener('social-auth-changed',identityChanged);
  // Initial platform verification can finish after Socket.IO "connect".
  const retry=setInterval(probe,5000);
  void probe();
  return ()=>{
   alive=false;clearInterval(retry);
   socket.off('connect',probe);
   socket.off('disconnect',disconnected);
   socket.off('social:authentication-required',identityChanged);
   window.removeEventListener('social-auth-changed',identityChanged);
  };
 },[]);
 // Transport loss hides new entry but preserves an existing room for reconnect.
 // Verified account changes clear local room/session state immediately.
 return <TiranaGolf key={identityEpoch} onExit={onExit} onlineComponent={Online} onlineAvailable={available}/>;
}

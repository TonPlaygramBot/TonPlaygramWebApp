import {useEffect, useRef, useState} from 'react';
import {socket} from '../../../../utils/socket.js';

type Recording = {
  stream?: MediaStream;
  recorder?: MediaRecorder;
  timer?: number;
};

function release(session:Recording) {
  window.clearTimeout(session.timer);
  if (session.recorder?.state === 'recording') session.recorder.stop();
  session.stream?.getTracks().forEach(track => track.stop());
}

/** Recording only creates a draft. Messages encrypts it on the normal Send action. */
export default function VoiceNote({onDraft}:{onDraft:(file:File)=>void}) {
  const active=useRef<Recording|null>(null);
  const [phase,setPhase]=useState<'idle'|'requesting'|'recording'>('idle');
  const [error,setError]=useState('');
  function cancel() {
    const session=active.current;
    active.current=null;
    if(session) release(session);
    setPhase('idle');
  }
  useEffect(()=>{
    const hidden=()=>{if(document.hidden)cancel();};
    document.addEventListener('visibilitychange',hidden);
    window.addEventListener('pagehide',cancel);
    window.addEventListener('friend-call:start',cancel);
    socket.on('friendCall:accepted',cancel);
    socket.on('disconnect',cancel);
    return ()=>{
      document.removeEventListener('visibilitychange',hidden);
      window.removeEventListener('pagehide',cancel);
      window.removeEventListener('friend-call:start',cancel);
      socket.off('friendCall:accepted',cancel);
      socket.off('disconnect',cancel);
      cancel();
    };
  },[]);
  async function start() {
    if(active.current||document.hidden)return;
    const session:Recording={};
    active.current=session;
    setError('');
    setPhase('requesting');
    try {
      if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error();
      session.stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(session!==active.current){release(session);return;}
      const recorder=session.recorder=new MediaRecorder(session.stream,{audioBitsPerSecond:48000});
      const chunks:Blob[]=[];
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      recorder.onerror=()=>{if(session===active.current){cancel();setError('Recording failed. Try again.');}};
      recorder.onstop=()=>{
        if(session!==active.current)return;
        const type=(recorder.mimeType||chunks[0]?.type||'').split(';')[0];
        const extension=type==='audio/mp4'?'m4a':type.split('/')[1];
        const file=new File(chunks,'Voice note.'+extension,{type});
        cancel();
        if(!file.size||file.size>2*1024*1024||!type.startsWith('audio/'))setError('Could not save this note. Try a shorter recording.');
        else onDraft(file);
      };
      recorder.start();
      session.timer=window.setTimeout(()=>release(session),30000);
      setPhase('recording');
    } catch {
      if(session===active.current){cancel();setError('Check microphone access or attach an audio file.');}
    }
  }
  return <div className="career-note">
    {phase==='idle'?<button type="button" onClick={()=>void start()}>Record voice note · 30s max</button>:<>
      {phase==='recording'?<button type="button" onClick={()=>active.current&&release(active.current)}>Stop &amp; attach</button>:<span>Waiting for microphone…</span>}
      <button type="button" onClick={cancel}>Cancel</button>
    </>}
    {error&&<span role="alert">{error}</span>}
  </div>;
}

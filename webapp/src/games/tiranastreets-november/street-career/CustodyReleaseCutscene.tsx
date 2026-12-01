import {useEffect,useRef,useState} from 'react';
import {CUSTODY_CLIP} from './custodyRelease.mjs';

export function CustodyReleaseCutscene({id,volume,onFinish}:{id:number;volume:number;onFinish:(id:number)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),video=useRef<HTMLVideoElement>(null);
  const finish=useRef(onFinish), play=useRef<(gesture:boolean)=>void>(()=>{});
  const [hasPlayed,setHasPlayed]=useState(false),[needsTap,setNeedsTap]=useState(false);
  finish.current=onFinish;
  useEffect(()=>{
    if(video.current){video.current.muted=volume<=0;video.current.volume=Math.max(0,Math.min(1,volume));}
  },[volume]);
  useEffect(()=>{
    const media=video.current,screen=dialog.current;
    if(!media||!screen)return;
    let alive=true,attempt=0;
    try {screen.showModal();}
    catch {finish.current(id);return;}
    // Keep play() synchronous in a real user gesture for browsers that block autoplay.
    play.current=gesture=>{
      if(!alive||document.hidden)return;
      const token=++attempt;
      const rejected=(error:unknown)=>{
        if(!alive||token!==attempt||document.hidden)return;
        if(!gesture&&error instanceof DOMException&&error.name==='NotAllowedError')setNeedsTap(true);
        else finish.current(id);
      };
      try {void Promise.resolve(media.play()).catch(rejected);}
      catch(error){rejected(error);}
    };
    const visibility=()=>{
      if(document.hidden){++attempt;media.pause();}
      else play.current(false);
    };
    document.addEventListener('visibilitychange',visibility);
    play.current(false);
    return ()=>{
      alive=false;
      document.removeEventListener('visibilitychange',visibility);
      media.pause();
      screen.close();
    };
  },[id]);
  return <dialog ref={dialog} className="tsc-release-film" aria-labelledby="tsc-release-title"
    onCancel={event=>event.preventDefault()}>
    <h2 id="tsc-release-title">Lirimi i Turit</h2>
    <video ref={video} src={CUSTODY_CLIP} playsInline preload="metadata"
      disablePictureInPicture disableRemotePlayback aria-label="Skena e lirimit të Turit"
      onContextMenu={event=>event.preventDefault()}
      onPlaying={()=>{setHasPlayed(true);setNeedsTap(false);}}
      onError={()=>onFinish(id)} onEnded={()=>onFinish(id)}/>
    {needsTap
      ? <button type="button" autoFocus onClick={()=>play.current(true)}>{hasPlayed?'Vazhdo videon':'Luaj videon'}</button>
      : !hasPlayed&&<p role="status">Videoja po ngarkohet…</p>}
  </dialog>;
}

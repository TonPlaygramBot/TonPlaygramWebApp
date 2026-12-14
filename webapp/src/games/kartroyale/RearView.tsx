import React,{useEffect,useRef,useState} from 'react';
import {ScanEye} from 'lucide-react';
import './rearView.css';

/** The view has separate ownership from throttle/steering. Releasing a key
 * must not end a look still held by a finger and vice versa. */
export function RearView({onLook}:{onLook:(active:boolean)=>void}){
  const owners=useRef(new Set<string>());
  const look=useRef(onLook);
  look.current=onLook;
  const [held,setHeld]=useState(false);
  function change(id:string,down:boolean){
    const active=owners.current.size>0;
    if(down)owners.current.add(id);else owners.current.delete(id);
    const next=owners.current.size>0;
    if(next!==active){look.current(next);setHeld(next);}
  }
  useEffect(()=>{
    const press=(e:KeyboardEvent)=>{
      if(e.key.toLowerCase()!=='v'||e.metaKey||e.ctrlKey||e.altKey||e.repeat||
        (e.target as HTMLElement)?.closest?.('input,select,textarea,[contenteditable="true"]'))return;
      e.preventDefault();change('key',true);
    };
    const release=(e:KeyboardEvent)=>{if(e.key.toLowerCase()==='v')change('key',false);};
    const clear=()=>{
      if(owners.current.size){owners.current.clear();look.current(false);setHeld(false);}
    };
    const hide=()=>{if(document.hidden)clear();};
    window.addEventListener('keydown',press);
    window.addEventListener('keyup',release);
    window.addEventListener('blur',clear);
    document.addEventListener('visibilitychange',hide);
    return ()=>{
      window.removeEventListener('keydown',press);
      window.removeEventListener('keyup',release);
      window.removeEventListener('blur',clear);
      document.removeEventListener('visibilitychange',hide);
      if(owners.current.size)look.current(false);
      owners.current.clear();
    };
  },[]);
  const end=(e:React.PointerEvent)=>change('touch'+e.pointerId,false);
  return <button type="button" aria-label="Hold to look back" aria-pressed={held}
    className="rr-rear" aria-keyshortcuts="V" title="Hold to look back · V"
    onContextMenu={e=>e.preventDefault()}
    onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();change('button',true);}}}
    onKeyUp={e=>{if(e.key===' '||e.key==='Enter')change('button',false);}}
    onBlur={()=>change('button',false)}
    onPointerDown={e=>{
      if(e.button!==0)return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      change('touch'+e.pointerId,true);
    }} onPointerCancel={end} onPointerUp={end} onLostPointerCapture={end}>
    <ScanEye size={18}/><span>REAR</span>
  </button>;
}

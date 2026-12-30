import {useEffect,useRef,useState} from 'react';
import {touchAction} from './touchActions';
import type {BodyState} from './street-career/StreetSimulation.mjs';
import type {WeaponSlot} from './WeaponSwitcher';
import {CARRY_SLOT_COUNT} from './shared/carriedLoadout.mjs';
import './weapon-switcher.css';
import './carried-weapon-hud.css';

const hands:WeaponSlot={id:'',label:'Hands',icon:'✋'};

const actionLabels=new Map([
 ['reload','Reloading'],['vault','Vaulting'],['entering','Getting in'],
 ['interacting','Interacting'],['equip','Switching']
]);

// Derive the strip from each published game snapshot. A pause, cancellation
// or replacement must never leave a wall-clock animation running.
export function actionStatus(action:BodyState['action'],elapsed:number){
 if(!action||!Number.isFinite(action.duration)||action.duration<=0)return;
 const label=actionLabels.get(action.kind);
 const fraction=(elapsed-action.start)/action.duration;
 if(!label||!(fraction>=0&&fraction<1))return;
 return {key:action.kind+':'+action.start,label,fraction};
}

function Tile({item}:{item:WeaponSlot}){
 const [broken,setBroken]=useState(false);
 return item.thumbnail&&!item.icon&&!broken
  ? <img src={item.thumbnail} alt="" loading="lazy" draggable={false} onError={()=>setBroken(true)}/>
  : <span className="ts-weapon-icon" aria-hidden="true">{item.icon||'◇'}</span>;
}

export function CarriedWeaponHud({slots,items,active,disabled=false,quickSwap=false,status,onSelect,onAssign,onStreetKit}:{
 slots:(string|null)[];items:WeaponSlot[];active:string;disabled?:boolean;quickSwap?:boolean;
 status?:ReturnType<typeof actionStatus>;onStreetKit?:()=>void;
 onSelect:(id:string)=>boolean;onAssign:(slot:number,id:string)=>boolean;
}){
 const [open,setOpen]=useState(false),[target,setTarget]=useState<number|null>(null),[notice,setNotice]=useState('');
 const press=(run:()=>void)=>quickSwap?touchAction(run,!disabled):{onClick:run};
 // The bag scrolls, so resolve a secondary touch on release, never on a drag.
 const bagTouch=useRef<{id:number;x:number;y:number}|null>(null);
 const bagRef=useRef<HTMLButtonElement>(null),closeRef=useRef<HTMLButtonElement>(null);
 const close=()=>{setOpen(false);setTarget(null);bagRef.current?.focus({preventScroll:true});};
 const shown=Array.from({length:CARRY_SLOT_COUNT},(_,index)=>items.find(item=>item.id===slots[index]));
 const equip=(id:string)=>{
  if(disabled)return;
  if(id===active||onSelect(id))setNotice('');
  else setNotice('Finish your current action to switch.');
 };
 const assign=(index:number,id:string)=>{
  if(disabled)return;
  if(onAssign(index,id)){setNotice('');close();}
  else setNotice('Finish your current action to change carried items.');
 };
 useEffect(()=>{if(disabled){setOpen(false);setTarget(null);}},[disabled]);
 useEffect(()=>{if(open)closeRef.current?.focus({preventScroll:true});},[open]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),2500);return()=>clearTimeout(timer);},[notice]);
 const shortcut=useRef({disabled,open,shown,equip,quickSwap});
 shortcut.current={disabled,open,shown,equip,quickSwap};
 useEffect(()=>{
  const handle=(event:KeyboardEvent)=>{
   const state=shortcut.current,hit=/^(?:Digit|Numpad)([1-3])$/.exec(event.code);
   if(!hit||state.disabled||state.open||event.defaultPrevented||event.repeat||event.altKey||event.ctrlKey||event.metaKey||(event.shiftKey&&!state.quickSwap)||
     event.target instanceof Element&&event.target.closest('input,textarea,select,dialog,[contenteditable=true]'))return;
   const item=state.shown[Number(hit[1])-1];
   if(item){event.preventDefault();state.equip(item.id);}
  };
  window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);
 },[]);
 return <div className="ts-weapon-switcher ts-weapon-quickhud tsc-carried-gear" onKeyDown={e=>{
   if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();}
 }}>
  <section aria-label="Three carried slots" className="tsc-carried-panel">
   {status&&!open&&!disabled?
    <strong key={status.key} className="tsc-carried-count tsc-action-status" role="progressbar"
      aria-label={status.label} aria-valuenow={Math.floor(status.fraction*100)}>
     {status.label}
     <i aria-hidden="true" style={{transform:`scaleX(${status.fraction})`}}/>
    </strong>:
    <strong className="tsc-carried-count">Carry {shown.filter(Boolean).length}/{CARRY_SLOT_COUNT}</strong>}
   <div className="ts-weapon-rail" role="group" aria-label="Carry slots 1 to 3, hands, and storage">
    {shown.map((item,index)=><button key={index} type="button" aria-keyshortcuts={String(index+1)}
      aria-label={`Carry slot ${index+1}: ${item?.label||'empty'}${item?.ammo===undefined?'':`, ${item.ammo} loaded, ${item.reserve??0} reserve`}`}
      aria-pressed={!!item&&item.id===active} disabled={disabled}
      {...press(()=>{if(item)equip(item.id);else {setTarget(index);setOpen(true);}})}>
      {item?<Tile key={item.id} item={item}/>:<span aria-hidden="true">＋</span>}
      <span className="ts-weapon-slot-number" aria-hidden="true">{index+1}</span>
      {item?.ammo!==undefined&&<small className="ts-weapon-slot-ammo" aria-hidden="true">{item.ammo}/{item.reserve??0}</small>}
    </button>)}
    <button type="button" disabled={disabled} aria-pressed={!active} aria-label="Hands · holster current item"
      {...press(()=>equip(''))}><Tile item={hands}/></button>
    <button ref={bagRef} type="button" disabled={disabled} className="ts-weapon-all" aria-expanded={open} aria-label="Manage carried gear"
      {...press(()=>open?close():(setTarget(null),setOpen(true)))}><span aria-hidden="true">▦</span><small>Bag</small></button>
    {onStreetKit && <button type="button" aria-label="Use Revolucion gear" disabled={disabled}
      className="ts-weapon-all tsc-switch-kit" {...press(onStreetKit)}><span aria-hidden="true">⇄</span><small>Rally</small></button>}
   </div>
  </section>
  {open&&<section className="ts-weapon-picker tsc-carried-picker" aria-label="Manage carried gear">
   <header><strong>{onStreetKit?'Choose a slot, then a weapon':'Choose a slot, then an owned item'}</strong><button ref={closeRef} type="button" aria-label="Close gear bag" {...press(close)}>×</button></header>
   <div className="tsc-carried-replace" role="group" aria-label="Slot to replace">
    {shown.map((item,index)=><button key={index} type="button" aria-pressed={target===index}
      {...press(()=>setTarget(index))}>{index+1} · {item?.label||'Empty'}</button>)}
   </div>
   <div className="ts-weapon-scroll"><div className="ts-weapon-thumbnails">
    {items.map(item=><button key={item.id} type="button" disabled={target===null} aria-label={`Assign ${item.label} to carry slot ${(target??0)+1}`}
     onPointerDown={e=>{
      if(quickSwap&&!e.isPrimary&&e.pointerType==='touch')bagTouch.current={id:e.pointerId,x:e.clientX,y:e.clientY};
     }}
     onPointerCancel={()=>{bagTouch.current=null;}}
     onPointerUp={e=>{
      const down=bagTouch.current;
      if(down?.id!==e.pointerId)return;
      bagTouch.current=null;
      if(Math.hypot(down.x-e.clientX,down.y-e.clientY)<10)e.currentTarget.click();
     }}
     onClick={()=>{if(target!==null)assign(target,item.id);}}>
      <Tile item={item}/><span>{item.label}</span>
      {item.ammo!==undefined&&<small>{item.ammo}/{item.reserve??0}</small>}
    </button>)}
   </div></div>
  </section>}
  {notice&&<span className="ts-weapon-notice" role="status">{notice}</span>}
 </div>;
}

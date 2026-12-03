import {useEffect, useRef, useState} from 'react';
import {loadWeaponPins, quickWeaponSlots, saveWeaponPins, toggleWeaponPin, WEAPON_QUICK_LIMIT} from './weaponQuickSlots.mjs';
import './weapon-switcher.css';
export type WeaponSlot={id:string;label:string;thumbnail?:string;icon?:string;category?:string;ammo?:number;reserve?:number};

function Thumbnail({slot}:{slot:WeaponSlot}){
  const [failed,setFailed]=useState('');
  return slot.thumbnail&&!slot.icon&&failed!==slot.thumbnail
    ? <img src={slot.thumbnail} alt="" loading="lazy" draggable={false} onError={()=>setFailed(slot.thumbnail!)}/>
    : <span className="ts-weapon-icon" aria-hidden="true">{slot.icon||(slot.category==='melee'?'✊':'◇')}</span>;
}
function label(slot:WeaponSlot){
  return slot.ammo===undefined?slot.label:`${slot.label}, ${slot.ammo} loaded, ${slot.reserve??0} in reserve`;
}

/** Visual access to owned in-run gear, with no pointer capture, modal pause or input reset. */
export function WeaponSwitcher({weapons,selected,disabled=false,onSelect}:{
  weapons:WeaponSlot[];selected:string;disabled?:boolean;onSelect:(id:string)=>boolean;onOpen?:()=>void;
}){
  const [open,setOpen]=useState(false),[pins,setPins]=useState(loadWeaponPins),[notice,setNotice]=useState('');
  const moreRef=useRef<HTMLButtonElement>(null),closeRef=useRef<HTMLButtonElement>(null);
  const slots=quickWeaponSlots(weapons,selected,pins),current=weapons.find(s=>s.id===selected);
  const carried=new Set(weapons.map(slot=>slot.id)),ownedPins=pins.filter(id=>carried.has(id));
  const itemCount=carried.size-Number(carried.has(''));
  const close=(restore=true)=>{setOpen(false);if(restore)moreRef.current?.focus({preventScroll:true});};
  const choose=(id:string,fromBag=false)=>{
    if(disabled||!carried.has(id))return;
    if(id===selected||onSelect(id)){
      setNotice('');
      if(fromBag)close();
    }else setNotice('Finish your current action to switch.');
  };
  useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
  useEffect(()=>{if(open)closeRef.current?.focus({preventScroll:true});},[open]);
  useEffect(()=>{
    if(!notice)return;
    const t=setTimeout(()=>setNotice(''),1800);
    return()=>clearTimeout(t);
  },[notice]);
  const keyboard=useRef({disabled,open,slots,choose});
  keyboard.current={disabled,open,slots,choose};
  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>{
      const state=keyboard.current;
      if(state.disabled||state.open||event.defaultPrevented||event.repeat||event.metaKey||event.ctrlKey||event.altKey||
        event.shiftKey||event.target instanceof Element&&event.target.closest('input, textarea, select, dialog, [contenteditable]:not([contenteditable="false"])'))return;
      const hit=/^(?:Digit|Numpad)([1-4])$/.exec(event.code);
      if(!hit)return;
      const slot=state.slots[Number(hit[1])-1];
      if(slot){event.preventDefault();state.choose(slot.id);}
    };
    window.addEventListener('keydown',onKey);
    return()=>window.removeEventListener('keydown',onKey);
  },[]);
  return <div className="ts-weapon-switcher ts-weapon-quickhud" onKeyDown={e=>{
    if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();}
    if(!open&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
      const items=[...e.currentTarget.querySelectorAll<HTMLButtonElement>('.ts-weapon-rail button:not(:disabled)')];
      const i=items.indexOf(document.activeElement as HTMLButtonElement);
      if(i<0||!items.length)return;
      e.preventDefault();e.stopPropagation();
      const k=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowRight'?1:-1)+items.length)%items.length;
      items[k].focus({preventScroll:true});
    }
  }}>
    <div className="ts-weapon-rail" role="group" aria-label="Quick inventory">
      {slots.map((slot,index)=><button key={slot.id} type="button" disabled={disabled} aria-label={label(slot)}
        aria-keyshortcuts={String(index+1)} aria-pressed={slot.id===selected} title={label(slot)}
        onClick={()=>choose(slot.id)}>
        <Thumbnail slot={slot}/><span className="ts-weapon-slot-number" aria-hidden="true">{index+1}</span>
        {slot.id===selected&&slot.ammo!==undefined&&<small className="ts-weapon-slot-ammo" aria-hidden="true">{slot.ammo}</small>}
      </button>)}
      <button ref={moreRef} type="button" className="ts-weapon-all" disabled={disabled} aria-expanded={open} aria-controls={open?'ts-weapon-bag':undefined}
        aria-label={`Show carried inventory: ${itemCount} items`} onClick={()=>open?close():setOpen(true)}>
        <span aria-hidden="true">▦</span><small>All</small>
      </button>
    </div>
    {open&&<section id="ts-weapon-bag" className="ts-weapon-picker" aria-label="Carried inventory">
      <header><strong>Carried inventory · {itemCount}</strong>
        <button ref={closeRef} type="button" aria-label="Close carried inventory" onClick={()=>close()}>×</button>
      </header>
      <p className="ts-weapon-current">Equipped: {current?.label||'Hands'}</p>
      <div className="ts-weapon-scroll">
        <div className="ts-weapon-thumbnails">
          {weapons.map(slot=>{
            const pinned=ownedPins.includes(slot.id),numberOfOwnedPins=ownedPins.length;
            return <div key={slot.id} className="ts-weapon-bag-slot">
              <button type="button" aria-label={label(slot)} aria-pressed={selected===slot.id} disabled={disabled}
                onClick={()=>choose(slot.id,true)}>
                <Thumbnail slot={slot}/><span>{slot.label}</span>
                {slot.ammo!==undefined&&<small>{slot.ammo} / {slot.reserve??0}</small>}
              </button>
              <button type="button" className="ts-weapon-pin" title={pinned?'Remove pin':numberOfOwnedPins>=WEAPON_QUICK_LIMIT?'Remove a pin before adding another':'Pin to quick inventory'}
                aria-label={`Pin ${slot.label}`} aria-pressed={pinned} disabled={disabled||!pinned&&numberOfOwnedPins>=WEAPON_QUICK_LIMIT}
                onClick={()=>{
                  const next=toggleWeaponPin(ownedPins,slot.id);
                  setPins(next);saveWeaponPins(next);
                }}>{pinned?'★':'☆'}</button>
            </div>;
          })}
        </div>
      </div>
    </section>}
    {notice&&<span className="ts-weapon-notice" role="status">{notice}</span>}
  </div>;
}

import { useState } from 'react';
import { Backpack, Megaphone, ScanLine, X } from 'lucide-react';
import { items } from './ArcadeBar';
import { motifs, type Motif, type streetBag } from './streetKit.mjs';
import './streetBag.css';

const choices = { ...items, laser:{icon:ScanLine,title:'Laser',key:undefined}, cheer:{icon:Megaphone,title:'Brohorit',key:undefined} };
type Bag = NonNullable<ReturnType<typeof streetBag>>;

export function StreetBag({bag, select, mark}: {
  bag:Bag, select:(key:Motif)=>void, mark:()=>void
}) {
  const [open,setOpen] = useState(false);
  const Active = choices[bag.current].icon;
  const count = (id:Motif) => id==='pad'||id==='laser'||id==='cheer' ? '∞' : bag.ammo[id];
  return <section className="rv-street-bag" lang="sq" aria-label="Çanta e Turit">
    {open && <div role="group" aria-label="Pajisjet në rrugë">
      <strong>Gjurmët e Tiranës</strong>
      <span>3 shenja të ndryshme · 6 m larg · +4 s sprint</span>
      <div>{(Object.keys(choices) as Motif[]).map(id=>{
        if (id==='cheer' && !bag.cheer) return null;
        const {icon:Icon,title} = choices[id];
        return <button type="button" key={id} aria-keyshortcuts={choices[id].key} aria-pressed={bag.current===id}
          onClick={()=>{ select(id); setOpen(false); }}>
          <Icon size={19} style={{color:motifs[id].colour}} aria-hidden="true" />
          <b>{bag.sequence.includes(id) ? '✓ ' : ''}{count(id)}</b>
          <span>{title}</span>
        </button>;
      })}</div>
      <span>Shenjat nuk konsumojnë rezervat e tubimit.</span>
    </div>}
    <button type="button" aria-expanded={open} aria-label="Pajisjet në rrugë" onClick={()=>setOpen(!open)}>
      {open ? <X size={20}/> : <>
        <Backpack size={17}/><b>{count(bag.current)}</b>
        <span>{choices[bag.current].title}</span>
      </>}
    </button>
    <button type="button" aria-label={'Shenjo · '+choices[bag.current].title} aria-keyshortcuts="B"
      disabled={!!bag.remaining || !!bag.delay} onClick={()=>{ setOpen(false); mark(); }}>
      <Active size={17} style={{color:motifs[bag.current].colour}} aria-hidden="true"/>
      <b>{bag.reward ? '+4 s' : bag.sequence.length+'/3'}</b>
      <span>{bag.remaining ? 'Ec '+bag.remaining+' m' : bag.delay ? bag.delay+' s' : 'Shenjo'}</span>
    </button>
  </section>;
}

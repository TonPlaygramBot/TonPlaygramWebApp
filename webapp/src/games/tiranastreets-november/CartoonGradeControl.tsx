import {useState} from 'react';

const KEY='tirana27:comic-color:v1';

export function useComicColour() {
  const [enabled,setEnabled]=useState(()=>{
    try { return typeof window!=='undefined'&&window.localStorage.getItem(KEY)==='on'; }
    catch { return false; }
  });
  return [enabled,(next:boolean)=>{
    setEnabled(next);
    try { window.localStorage.setItem(KEY,next?'on':'off'); } catch {}
  }] as const;
}

export function CartoonGradeControl({enabled,onToggle}:{enabled:boolean;onToggle:(enabled:boolean)=>void}) {
  return <label>Comic colour filter <select aria-label="Comic colour filter"
    value={enabled?'on':'off'} onChange={e=>onToggle(e.currentTarget.value==='on')}>
    <option value="off">Natural colours</option>
    <option value="on">Comic colours</option>
  </select></label>;
}

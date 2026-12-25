import React from 'react';
export default function SnakeOpponentAppearanceControl({allowed,idle,status,onCommand}){
 if(!allowed)return null;
 const detailed=status==='detailed',loading=status==='loading';
 const label=detailed?'Casual Citizen active':loading?'Loading detailed opponent…':
   status==='restored'?'Classic opponent restored. Enable again in a new match.':
   status==='saver'?'Disabled while data saver or low memory is active.':
   status==='preparing'?'Preparing the classic opponent…':
   status==='unsupported'?'Select the standard club chair and table to try this appearance.':
   'Classic opponent (no additional download)';
 return <section className="rounded-xl border border-white/10 bg-white/5 p-3" aria-label="AI opponent appearance">
  <p className="text-[10px] uppercase tracking-[0.35em] text-white/70">AI opponent appearance</p>
  <p role="status" className="mt-1 text-xs text-white/70">{label}</p>
  <button type="button" aria-pressed={detailed}
    disabled={loading||(!idle)||(!detailed&&status!=='ready')}
    onClick={()=>onCommand(detailed?'restore':'select')}
    className="mt-2 w-full min-h-12 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-sky-300">
    {detailed?'Restore classic opponent':'Enable Casual Citizen · High detail (8 MB)'}
  </button>
  {loading&&<button className="mt-2 min-h-12 w-full rounded-xl border border-white/20 text-xs text-white" type="button" onClick={()=>onCommand('restore')}>Cancel loading</button>}
 </section>;
}

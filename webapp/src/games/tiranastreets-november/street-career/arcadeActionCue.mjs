// A presentation-only cue from already accepted, fictional game actions.
// No new movement, equipment mechanics, trajectory, or target data.
export function arcadeActionCue(event, equipped, category) {
  if(event?.kind==='mission-flash')return 'ring';
  if(event?.kind==='punch'&&equipped==='combatKnife')return 'swipe';
  if(event?.kind==='kick'||event?.kind==='punch'&&(!equipped||equipped==='punch'))return 'impact';
  if(event?.kind==='fire'&&event.weapon==='c4Charge')return 'marker';
  if(event?.kind==='shot'&&['grenadeBlastAttack','polyHandGrenade01Attack'].includes(event.weapon))return 'ring';
  if(event?.kind==='shot'&&event.weapon==='polyMolotov01Attack')return 'spark';
  if(event?.kind==='throw')return 'toss';
  if(event?.kind==='reload-complete')return 'ready';
  if(event?.kind==='fire'&&['drone','equipment'].includes(category))return 'marker';
  if(event?.kind==='shot'){
    if(['launcher','explosive'].includes(category))return 'ring';
    if(category==='marksman')return 'focus';
    if(category==='shotgun')return 'scatter';
    if(['rifle','smg','sidearm'].includes(category))return 'pulse';
    if(category==='throwable')return 'toss';
  }
  return null;
}

export function arcadeBlastFrame(age) {
  if(!Number.isFinite(age)||age<0||age>=.54)return null;
  const t=age/.54,open=1-(1-t)**2;
  return {scale:.45+2.3*open,opacity:.38*Math.sin(Math.PI*t)*(1-t)};
}

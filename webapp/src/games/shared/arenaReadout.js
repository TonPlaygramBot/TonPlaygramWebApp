// The fourth 1024 × 128 row replaces the word ARENA. Its TPG icon stays
// separate so a late logo decode cannot overwrite a live score. The floor,
// sponsor strips, UV white corner and seats never depend on match state.
const clean = value => {
  if (typeof value==='number') return Number.isFinite(value) ? String(value) : '–';
  return typeof value==='string' ? value.slice(0,14).toUpperCase() : '–';
};

export function createArenaReadout(art) {
  const ctx=art?.image?.getContext('2d');
  if(!ctx) return null;
  let a,b,c,d,focus;
  function panel(x,label,value,active,warm) {
    const accent=warm?'#ffd183':'#76ffdf';
    const ink=warm?'#3c270f':'#042d32';
    ctx.fillStyle=active?accent:'#0b2034';
    ctx.fillRect(x,12,392,104);
    ctx.fillStyle=active?ink:accent;
    ctx.fillRect(x+8,21,6,86);
    ctx.font='900 49px Arial, sans-serif';
    ctx.textBaseline='middle';
    ctx.textAlign='left';
    ctx.fillText(clean(label),x+25,68,179);
    ctx.fillStyle=active?ink:'#fff';
    ctx.font='900 87px Arial, sans-serif';
    ctx.textAlign='right';
    ctx.fillText(clean(value),x+375,69,162);
    if(active){
      ctx.fillRect(x+25,98,39,5);
      ctx.fillRect(x+69,98,7,5);
    }
  }
  return (leftLabel,leftValue,rightLabel,rightValue,active=-1)=>{
    if(a===leftLabel && b===leftValue && c===rightLabel && d===rightValue && focus===active)return;
    a=leftLabel;b=leftValue;c=rightLabel;d=rightValue;focus=active;
    ctx.save();
    ctx.translate(0,384);
    ctx.fillStyle='#05111d';
    ctx.fillRect(165,0,859,128);
    panel(185,a,b,active===0,false);
    panel(600,c,d,active===1,true);
    ctx.fillStyle='#6b899f';
    ctx.fillRect(586,28,4,72);
    ctx.restore();
    art.needsUpdate=true;
  };
}

// All hosts use already-public match data. No card identities or account
// details are forwarded to the canvas. Player order follows the local HUD.
export function duelReadout(show,left,right,turn,winner){
  if(winner==='draw')return show(left,'½',right,'½');
  if(winner===0||winner===1)
    return show(left,winner===0?'WIN':'–',right,winner===1?'WIN':'–',winner);
  show(left,turn===0?'PLAY':'–',right,turn===1?'PLAY':'–',turn);
}

export function cueReadout(show,frame,seat,points,replaying,solo=false) {
  if(!frame)return;
  if(replaying)return show('SHOT','↻','REPLAY','●');
  const local=seat==='B'?'B':'A',other=local==='A'?'B':'A';
  const score=frame.players?.[local]?.score??0;
  if(solo) return points ? show('MODE','SOLO','SCORE',score) : show('MODE','SOLO','TABLE','OPEN');
  const winner=frame.winner===local?0:frame.winner===other?1:-1;
  const tie=frame.winner==='TIE';
  const turn=frame.activePlayer===local?0:frame.activePlayer===other?1:-1;
  const focus=tie?-1:winner>=0?winner:turn;
  if(points){
    show(winner===0?'WIN':'YOU',score,winner===1?'WIN':'RIVAL',frame.players?.[other]?.score??0,focus);
  }else duelReadout(show,'YOU','RIVAL',focus,tie?'draw':winner);
}

export function pokerReadout(show,state) {
  if(!state?.handId)return show('HAND','–','TABLE','READY');
  show('HAND',state.handId,'STAGE',state.stage);
}

export function ludoReadout(show,state,goal) {
  if(!state)return;
  const active=state.winner??state.turn;
  const progress=state.progress?.[active];
  if(!progress)return;
  let home=0;
  for(const step of progress)if(step>=goal)home++;
  show(state.winner!=null?'WIN':'TURN',active+1,'HOME',home,0);
}

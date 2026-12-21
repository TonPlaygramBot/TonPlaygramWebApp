import React,{useEffect,useRef,useState} from 'react';
import {createJackpotReels} from './jackpotReels.mjs';
import {createBowlingScene} from '../bowling-royale/bowlingScene.mjs';
import {FULL_RACK} from '../bowling-royale/bowlingCore.mjs';
import {JACKPOT_SYMBOLS,JACKPOT_ODDS,beginJackpotSpin,revealJackpotSpin,settleJackpotSpin,rollJackpotBonus,completeJackpotBonus,loadJackpotState,saveJackpotState} from './jackpotCore.mjs';
import {jackpotGamePiece,labelJackpotGameSymbols} from './jackpotGameSymbols.mjs';
import './arenaJackpot.css';

const gameSymbols=labelJackpotGameSymbols(JACKPOT_SYMBOLS);
const lookup=new Map(gameSymbols.map(s=>[s.id,s.label]));
const first={start:0,aim:0,power:.65,spin:0};
const storage=()=>{try{return globalThis.localStorage;}catch{return undefined;}};
const motion=()=>Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
const pct=v=>Math.round(100*v)+'%';
const chance=new Intl.NumberFormat('sq-AL',{style:'percent',maximumFractionDigits:2});

function ReelView({value,failed,onRetry,host,rolling,phase,anchor,ready,onSpin,onPress}){
 const settled=phase!=='idle'&&phase!=='spinning';
 return <div className="aj-cabinet-stage">
   <div className="aj-cabinet-world" ref={host}/>
   {anchor&&!failed&&<button type="button" className="aj-cabinet-touch" style={{left:anchor.left+'%',top:anchor.top+'%',width:anchor.width+'%'}} aria-label="Rrotullo" disabled={!ready} onClick={onSpin} onPointerDown={()=>onPress(1)} onPointerUp={()=>onPress(0)} onPointerCancel={()=>onPress(0)} onPointerLeave={()=>onPress(0)} onBlur={()=>onPress(0)}><span className="aj-sr">Rrotullo</span></button>}
   {failed&&<div className="aj-reel-failure"><span>Arena 3D nuk mund të shfaqet.</span><button type="button" onClick={onRetry}>Ringarko arenën</button></div>}
   {!failed&&<div className="aj-sr" aria-live="polite">
    {value.map((v,i)=><span key={i} data-bonus={v==='bonus'&&settled}>{settled?lookup.get(v)??v:rolling?'Po rrotullohet':'Gati'} </span>)}
   </div>}
 </div>;
}
function BonusDial({label,value,min,max,onChange,blocked}){
 return <label className="aj-dial"><span>{label} <b>{pct(value)}</b></span><input type="range" min={min} max={max} step=".01" value={value} disabled={blocked} onChange={e=>onChange(Number(e.currentTarget.value))}/></label>;
}
function BowlingBonus({progress,onDeliver,onFinish}){
 const host=useRef(null),scene=useRef(null),alive=useRef(false),pending=useRef(false);
 const [controls,setControls]=useState(first),[busy,setBusy]=useState(false),[ready,setReady]=useState(false),[reset,setReset]=useState(0);
 useEffect(()=>{
  alive.current=true;let current;
  try{current=createBowlingScene(host.current,()=>{if(alive.current)setReady(false);},motion());scene.current=current;setReady(true);}
  catch{setReady(false);}
  return ()=>{alive.current=false;scene.current=null;current?.dispose();};
 },[reset]);
 useEffect(()=>{if(ready&&!busy&&progress.attempts<progress.maxDeliveries){scene.current?.rack(FULL_RACK);scene.current?.focus(controls);}},[controls,progress.attempts,progress.maxDeliveries,ready,busy]);
 async function fire(){
  if(!ready||pending.current||progress.attempts>=progress.maxDeliveries)return;
  const renderer=scene.current;
  if(!renderer)return;
  pending.current=true;setBusy(true);
  try{
   const roll=onDeliver(controls);
   if(!roll)return;
   await renderer.bowl(roll,false);
  } finally {pending.current=false;if(alive.current)setBusy(false);}
 }
 const done=progress.attempts>=progress.maxDeliveries, blocked=busy||!ready||done;
 const shown=progress.deliveries.slice(0,Math.max(0,progress.attempts-(busy?1:0)));
 const visiblePins=shown.reduce((sum,delivery)=>sum+delivery.knockedCount,0);
 return <section className="aj-bonus" aria-label="Sfidë bonus Bowling">
  <header><span className="aj-eyebrow">3 SIMBOLE BOWLING</span><h2>Sfida e bonusit</h2><p>Tri hedhje me 10 kunja secila. Çdo kunj vlen 3 pikë loje.</p></header>
  <div className="aj-attempts" aria-label="Rezultatet e hedhjeve" aria-live="polite">{Array.from({length:progress.maxDeliveries},(_,i)=><div key={i} data-result={shown[i]?'played':i===shown.length?'next':'waiting'}><small>HEDHJA {i+1}</small><strong>{shown[i]?shown[i].knockedCount+' / 10':i===shown.length&&busy?'Në lojë':'—'}</strong></div>)}</div>
  <div className="aj-bonus-rack">
   <div className="aj-bonus-canvas" ref={host}/>
   {!ready&&<div className="aj-reel-failure"><button type="button" onClick={()=>setReset(v=>v+1)}>Ringarko pistën 3D</button></div>}
   <span className="aj-bonus-count">{shown.length} / {progress.maxDeliveries} hedhje · {visiblePins} kunja</span>
  </div>
  {!done&&<div className="aj-tuning">{[['Pozicioni','start',-1,1],['Drejtimi','aim',-1,1],['Fuqia','power',0,1],['Efekti','spin',-1,1]].map(([label,key,min,max])=><BonusDial key={key} label={label} value={controls[key]} min={min} max={max} blocked={blocked} onChange={v=>setControls(c=>({...c,[key]:v}))}/>)}</div>}
  {done?<button className="aj-play" type="button" onClick={onFinish} disabled={busy}>Përfundo sfidën</button>:<button className="aj-play" type="button" onClick={fire} disabled={blocked}>{busy?'Topi në lëvizje…':'Hidh topin'}</button>}
 </section>;
}

export default function ArenaJackpot({onExit,rng}={}){
 const [game,setGame]=useState(()=>loadJackpotState(storage()));
 const state=useRef(game),host=useRef(null),scene=useRef(null),alive=useRef(false),clock=useRef(null),attempt=useRef(0);
 const [failed,setFailed]=useState(false),[revision,setRevision]=useState(0),[rolling,setRolling]=useState(false),[hint,setHint]=useState(''),[anchor,setAnchor]=useState(null);
 const last=game.history.at(-1),display=game.spin?.reels??last?.reels??JACKPOT_SYMBOLS.slice(0,3).map(x=>x.id);
 function write(next){
  if(!next||next===state.current)return next;
  state.current=next;setGame(next);
  if(!saveJackpotState(storage(),next))setHint('Rezultati ruhet vetëm gjatë kësaj seance.');
  return next;
 }
 function unlock(){
  attempt.current++;if(clock.current){clearTimeout(clock.current);clock.current=null;}
 }
 function reveal(id){
  const current=state.current;if(current.phase!=='spinning'||current.spin?.id!==id)return;
  const next=write(revealJackpotSpin(current,id));if(next?.phase==='result')settle(next);
 }
 function settle(next){
  const id=next.spin?.id;
  if(!id||next.phase!=='result')return;
  // Briefly show all three final symbols before exposing a qualifying challenge.
  if(clock.current)clearTimeout(clock.current);
  clock.current=setTimeout(()=>{clock.current=null;if(alive.current&&state.current.phase==='result'&&state.current.spin?.id===id)write(settleJackpotSpin(state.current,id));},motion()?0:400);
 }
 async function animate(next,renderer){
  if(!renderer||!next.spin?.id)return;
  const serial=++attempt.current,id=next.spin.id;
  setRolling(true);
  const finished=await renderer.spin(next.spin.reels);
  if(!alive.current||serial!==attempt.current||scene.current!==renderer)return;
  setRolling(false);
  if(finished)reveal(id);
 }
 const bonus=game.phase==='bonus'&&game.bonus;
 const reelPresent=!bonus;
 useEffect(()=>{
  alive.current=true;
  if(!reelPresent)return ()=>{alive.current=false;unlock();};
  let current;
  try {
   current=createJackpotReels(host.current,gameSymbols,{reduced:motion(),onAnchor:a=>{if(alive.current)setAnchor(a);},onLost:()=>{if(alive.current){unlock();setFailed(true);setRolling(false);}}});
   scene.current=current;setFailed(false);setRolling(false);
   const restored=state.current;
   if(restored.phase==='spinning')animate(restored,current);
   else{
    const ids=restored.spin?.reels??restored.history.at(-1)?.reels;
    current.show(ids);
    if(restored.phase==='result')settle(restored);
   }
  }catch{setFailed(true);setRolling(false);}
  return ()=>{alive.current=false;unlock();scene.current=null;current?.dispose();};
 },[reelPresent,revision]);
 useEffect(()=>{
  if(!reelPresent||failed)return;
  const status=game.phase==='spinning'?'PO RROTULLOHET':game.phase==='result'?'REZULTATI':last?'+'+last.points+' PIKË':'GATI';
  scene.current?.setDisplay({points:game.points,status});
 },[game.points,game.phase,last,reelPresent,failed,revision]);
 function spin(){
  const current=state.current, renderer=scene.current;
  if(!renderer||failed||rolling||!['idle','settled'].includes(current.phase))return;
  try{
   const next=beginJackpotSpin(current,rng);if(next===current||next.phase!=='spinning')return;
   setHint('');write(next);animate(next,renderer);
  }catch{setHint('Rrotullimi nuk nisi. Provo përsëri.');}
 }
 function deliver(controls){
  const current=state.current;if(current.phase!=='bonus'||!current.bonus)return null;
  const result=rollJackpotBonus(current,current.bonus.spinId,controls,current.bonus.attempts);
  if(!result?.delivery||!result?.state)return null;
  write(result.state);return result.delivery;
 }
 function finishBonus(){
  const current=state.current;
  if(current.phase==='bonus'&&current.bonus)write(completeJackpotBonus(current,current.bonus.spinId));
 }
 const ready=!failed&&!rolling&&['idle','settled'].includes(game.phase);
 return <main className={bonus?'aj-game':'aj-game aj-full-cabinet'}>
  <header className={bonus?'aj-head':'aj-head aj-cabinet-header'}>
   {onExit&&<button className="aj-back" type="button" onClick={onExit} aria-label="Kthehu në lobby">‹</button>}
   <div className={bonus?undefined:'aj-sr'}><small className="aj-eyebrow">TONPLAYGRAM ARENA</small><h1>Arena Jackpot</h1></div>
   <div className={bonus?'aj-points':'aj-sr'}><span>PIKË LOJE</span><strong>{game.points}</strong></div>
  </header>
  {bonus&&<p className="aj-context">Arkade lokale · Pa baste · Pikët nuk shkëmbehen.</p>}
  {bonus?<BowlingBonus progress={bonus} onDeliver={deliver} onFinish={finishBonus}/>:<>
   <section className="aj-cabinet-game" aria-label="Arkada 3D me tri rrota">
    <ReelView value={display} failed={failed} onRetry={()=>setRevision(x=>x+1)} host={host} rolling={rolling} phase={game.phase} anchor={anchor} ready={ready} onSpin={spin} onPress={v=>scene.current?.press(v)}/>
    <p className="aj-cabinet-caption">Arkade lokale · Pa baste · Pikët nuk shkëmbehen.</p>
    <div className="aj-sr" role="status">{rolling?'Rrotat po lëvizin…':game.phase==='result'?'Rezultati i rrotave':last?('+'+last.points+' pikë në rrotullimin e fundit'):'Gati për të luajtur.'}</div>
   </section>
   <section className="aj-guide" aria-label="Kombinimet e mundshme">
    <h2>Simbolet e lojërave</h2>
    <div className="aj-icons">{gameSymbols.map(s=><div key={s.id} data-bonus={s.id==='bonus'}><strong aria-hidden="true">{jackpotGamePiece(s.id)?.glyph??'◆'}</strong><span>{s.label}</span><small>{s.id==='bonus'?s.threePoints+' pikë + sfidë':s.threePoints+' pikë për 3'}</small></div>)}</div>
    <p>Tre simbole bonus hapin sfidën Bowling. Mundësia për rrotullim: {chance.format(JACKPOT_ODDS.bonusProbability)}.</p>
   </section>
  </>}
  {hint&&<p role="status" className="aj-context">{hint}</p>}
 </main>;
}

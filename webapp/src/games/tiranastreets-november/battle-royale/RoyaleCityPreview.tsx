import {useEffect,useRef,useState} from 'react';
import {StreetCareerRuntime,type StreetView} from '../street-career/StreetCareerRuntime';
import {MovementStick} from '../MovementStick';
import '../street-career/street-career.css';

export default function RoyaleCityPreview({onExit}:{onExit:()=>void}){
 const root=useRef<HTMLDivElement>(null),runtime=useRef<StreetCareerRuntime|null>(null);
 const [view,setView]=useState<StreetView|null>(null),[error,setError]=useState('');
 const [message,setMessage]=useState('Loading the Tirana 27 3D map'),[pad,setPad]=useState(0);
 const [started,setStarted]=useState(false),[round,setRound]=useState(0);
 useEffect(()=>{
  let dead=false,g:StreetCareerRuntime|undefined;
  if(!root.current)return;
  try{
   g=new StreetCareerRuntime(root.current,v=>{if(!dead)setView({...v});},undefined,undefined,false,true);
   runtime.current=g;
   void g.load(progress=>{if(!dead)setMessage(progress);}).catch(e=>{if(!dead)setError(String(e));});
  }catch(e){setError(String(e));}
  return ()=>{dead=true;g?.dispose();runtime.current=null;};
 },[round]);
 const drop=()=>{
  const g=runtime.current,car=g?.state.cars[pad];if(!g?.ready||!car)return;
  if(!g.beginRoyaleInsertion(car)){setError('No clear landing at this drop point. Choose another.');return;}
  setError('');setStarted(true);
 };
 const press=(a:'gas'|'brake'|'reverse'|'fire')=>({
  onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{
   if(runtime.current?.input.pointerDown(e.pointerId,a,e.clientX,e.clientY))e.currentTarget.setPointerCapture(e.pointerId);
  },
  onPointerUp:(e:React.PointerEvent<HTMLButtonElement>)=>runtime.current?.input.pointerUp(e.pointerId),
  onPointerCancel:(e:React.PointerEvent<HTMLButtonElement>)=>runtime.current?.input.pointerUp(e.pointerId),
  onLostPointerCapture:(e:React.PointerEvent<HTMLButtonElement>)=>runtime.current?.input.pointerUp(e.pointerId),
 });
 const restart=()=>{setView(null);setError('');setMessage('Loading the Tirana 27 3D map');setStarted(false);setPad(0);setRound(n=>n+1);};
 const gameOver=!!(view?.royale?.playerEliminated||view?.royale?.result);
 const car=view?.state.players.local.carId;
 const interact=view?.actions.find(a=>a.id==='interact'&&a.visible&&a.enabled&&['vehicle','exit','loot'].includes(a.kind||''));
 return <main className="tsc" aria-label="Tirana 27 · Battle Royale 3D development preview">
  <div ref={root} className="tsc-world"/>
  <header className="tsc-header"><strong>TIRANA 27 <small>BATTLE ROYALE · 3D PREVIEW</small></strong><button type="button" onClick={onExit}>Leave preview</button></header>
  {!view?.ready&&!error&&<div className="tsc-loading" role="status">{message}…</div>}
  {error&&<div className="tsc-error" role="alert">{error}</div>}
  {view?.ready&&!started&&<section className="tsc-overview">
   <h2>Pick a drop point</h2>
   <p>Development-only 3D match against computer entrants. No matchmaking or rewards.</p>
   <select style={{pointerEvents:'auto'}} aria-label="Drop point" value={pad} onChange={e=>setPad(Number(e.target.value))}>
    {view.state.cars.slice(0,4).map((c,i)=><option value={i} key={c.id}>Drop point {i+1}</option>)}
   </select><button type="button" style={{pointerEvents:'auto'}} onClick={drop}>Board plane</button>
  </section>}
  {view?.royale&&<p className="tsc-notice" role="status">{view.royale.result||view.royale.remaining+' remaining'}</p>}
  {started&&view?.insertion&&<section className="tsc-overview">
   <h2>Flight over Tirana</h2>
   <p role="status">{view.insertion.canJump?'Drop point reached. Auto-drop shortly.':'Approaching your drop point…'}</p>
   <progress aria-label="Flight progress" value={view.insertion.progress} max={1}/>
   <button type="button" style={{pointerEvents:'auto'}} disabled={!view.insertion.canJump} onClick={()=>runtime.current?.jumpRoyaleInsertion()}>Jump</button>
  </section>}
  {started&&view?.paused&&!view.insertion&&!gameOver&&<div className="tsc-loading"><button type="button" onClick={()=>runtime.current?.resume()}>Resume</button></div>}
  {gameOver&&<section className="tsc-overview" role="status"><h2>{view?.royale?.playerEliminated?'Game Over':view?.royale?.result}</h2><button type="button" style={{pointerEvents:'auto'}} onClick={restart}>New match</button></section>}
  {started&&view?.ready&&!view.paused&&!gameOver&&<>
   <div className="tsc-look" onPointerDown={e=>{
    if(runtime.current?.input.pointerDown(e.pointerId,'look',e.clientX,e.clientY))e.currentTarget.setPointerCapture(e.pointerId);
   }} onPointerMove={e=>runtime.current?.input.pointerMove(e.pointerId,e.clientX,e.clientY)}
      onPointerUp={e=>runtime.current?.input.pointerUp(e.pointerId)}
      onPointerCancel={e=>runtime.current?.input.pointerUp(e.pointerId)}/>
   <MovementStick className="tsc-stick" label="Move or steer"
    claim={(id,x,y)=>runtime.current?.input.pointerDown(id,'move',x,y)??false}
    release={id=>runtime.current?.input.pointerUp(id)}
    move={(x,y)=>{if(runtime.current){runtime.current.input.touch.x=x;runtime.current.input.touch.y=y;}}}/>
   {interact&&<div className="tsc-context-action"><button type="button" onClick={()=>runtime.current?.action('interact',interact.targetId)}>{interact.label}</button></div>}
   {!car&&view.royale&&<div className="tsc-actions"><button className="tsc-slot-primary" {...press('fire')}>Play action</button></div>}
   {car&&<div className="tsc-actions"><button className="tsc-slot-primary" {...press('gas')}>Gas</button><button className="tsc-slot-jump" {...press('brake')}>Brake</button></div>}
  </>}
 </main>;
}

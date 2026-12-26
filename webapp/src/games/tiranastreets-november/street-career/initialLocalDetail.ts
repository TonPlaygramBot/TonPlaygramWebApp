export type InitialLocalDetailState='pending'|'ready'|'not-needed';
export type InitialLocalDetailOutcome=Exclude<InitialLocalDetailState,'pending'>|'timeout'|'cancelled'|'error';
type Scheduler={
 now:()=>number;
 frame:(cb:()=>void)=>number;
 cancelFrame:(id:number)=>void;
 timer:(cb:()=>void,ms:number)=>number;
 cancelTimer:(id:number)=>void;
};
type Options={signal:AbortSignal;shouldAbort:()=>boolean;step:()=>InitialLocalDetailState};
const DEADLINE_MS=3000;
const browserScheduler=():Scheduler=>({
 now:()=>performance.now(),
 frame:cb=>requestAnimationFrame(cb),
 cancelFrame:id=>cancelAnimationFrame(id),
 timer:(cb,ms)=>window.setTimeout(cb,ms),
 cancelTimer:id=>window.clearTimeout(id)
});

/** Optional local visual preparation: cancellation and timeout preserve the
 * existing streaming path. The wall-clock timer does not depend on RAF. */
export function waitForInitialLocalDetail(options:Options,scheduler=browserScheduler()):Promise<InitialLocalDetailOutcome>{
 return new Promise(resolve=>{
  let finished=false,frame:number|undefined,timer:number|undefined;
  const deadline=scheduler.now()+DEADLINE_MS;
  const finish=(result:InitialLocalDetailOutcome)=>{
   if(finished)return;
   finished=true;
   if(frame!==undefined)scheduler.cancelFrame(frame);
   if(timer!==undefined)scheduler.cancelTimer(timer);
   options.signal.removeEventListener('abort',abort);
   resolve(result);
  };
  const abort=()=>finish('cancelled');
  const cancelled=()=>options.signal.aborted||options.shouldAbort();
  const tick=()=>{
   frame=undefined;
   if(finished)return;
   try{
    if(cancelled())return finish('cancelled');
    if(scheduler.now()>=deadline)return finish('timeout');
    const state=options.step();
    if(finished)return;
    if(cancelled())return finish('cancelled');
    if(scheduler.now()>=deadline)return finish('timeout');
    if(state!=='pending')return finish(state);
    frame=scheduler.frame(tick);
   }catch{finish('error');}
  };
  options.signal.addEventListener('abort',abort,{once:true});
  try{
   timer=scheduler.timer(()=>{
    try{finish(cancelled()?'cancelled':'timeout');}catch{finish('error');}
   },DEADLINE_MS);
   tick();
  }catch{finish('error');}
 });
}

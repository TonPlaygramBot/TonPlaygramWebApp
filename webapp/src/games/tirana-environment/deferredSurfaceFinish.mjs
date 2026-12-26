// Coalesce the ordinary three-map shader bind, but do not let a
// stalled extra map indefinitely hold a finish already decoded.
export function deferredSurfaceFinish(total, commit, onComplete, {
 wait=300, schedule=setTimeout, unschedule=clearTimeout
}={}) {
 const settled=new Set();
 const ready=new Map();
 let timer,closed=false,updates=0;
 const flush=()=>{
  if(timer!==undefined){unschedule(timer);timer=undefined;}
  if(closed||!ready.size||updates>=2)return;
  const batch=new Map(ready);
  ready.clear();
  updates++;
  commit(batch);
 };
 return {
  settle(slot, texture) {
   if(closed||settled.has(slot))return;
   settled.add(slot);
   // A single material can compile at most twice. After that, a late
   // image remains in its shared source for a future view, not a third swap.
   if(texture!==undefined&&updates<2)ready.set(slot,texture);
   if(settled.size===total) {
    flush();
    closed=true;
    onComplete();
   }else if(ready.size&&timer===undefined){
    timer=schedule(flush,wait);
   }
  },
  cancel() {
   if(closed)return;
   closed=true;
   if(timer!==undefined){unschedule(timer);timer=undefined;}
   ready.clear();
  }
 };
}

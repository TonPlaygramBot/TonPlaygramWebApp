import type {RecoveryInput,SettledObservation} from './SnowRecovery';
import {createSnowSledDriver,sledLimit,type SledFrame,type SledRoute} from './SnowSledDriver';
import type {SnowSledDriver,SnowSledFrame} from './contracts';
export const AI_RACERS=[{id:'red-ai',label:'Red AI',color:0xe45757,side:-1,lane:1.24,turnBrake:.32},{id:'amber-ai',label:'Amber AI',color:0xd89b37,side:1,lane:1.32,turnBrake:.18}] as const;
export type SnowRacerId='player'|typeof AI_RACERS[number]['id'];
export type SnowAiFrame={id:typeof AI_RACERS[number]['id'];label:string;color:number;frame:SledFrame;steer:number;brake:number};
export type SnowStanding={id:SnowRacerId;label:string;position:number;progress:number;elapsed:number;finished:boolean};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const finite=(n:number)=>Number.isFinite(n);
/** Same source physics for all racers. AI commands only steer and brake;
 * there is no speed/position setter or catch-up acceleration. */
export function createSnowAiRace(route:SledRoute,playerDriver:SnowSledDriver=createSnowSledDriver(route)){
 const launchLimit=sledLimit(route.widthAt(0));
 const banked=(route as SledRoute&{berms?:boolean}).berms===true;
 if(launchLimit<1.5)throw new RangeError('Course too narrow for a three-sled start');
 for(let s=0;s<=route.length;s+=1)if(sledLimit(route.widthAt(s))<1.5)throw new RangeError('Course too narrow for a three-sled race');
 if(sledLimit(route.widthAt(route.length))<1.5)throw new RangeError('Course finish too narrow for a three-sled race');
 const racers=AI_RACERS.map(config=>{const initial=config.side*Math.min(config.lane,launchLimit-.18);const driver=createSnowSledDriver(route,{initialLateral:initial});return {config,driver,frame:driver.reset(),steer:0,brake:0};});
 let player=playerDriver.reset(),carry=0;
 const snapshots=():SnowAiFrame[]=>racers.map(r=>({id:r.config.id,label:r.config.label,color:r.config.color,frame:{...r.frame},steer:r.steer,brake:r.brake}));
 const current=()=>({player:{...player},opponents:snapshots()});
 const reset=()=>{player=playerDriver.reset();carry=0;for(const r of racers){r.frame=r.driver.reset();r.steer=r.brake=0;}return current();};
 const stepOpponents=(seconds:number,player:SnowSledFrame)=>{
  for(const r of racers){
   const f=r.frame;if(f.finished)continue;
   const cfg=r.config,limit=sledLimit(route.widthAt(Math.min(route.length,f.distance+Math.max(0,f.speed)*.65)));
   const normalTarget=cfg.side*Math.min(cfg.lane,Math.max(.4,limit-.18));
   let target=normalTarget,brake=0;
   const relative=player.distance-f.distance;
   const playerFuture=player.lateral+player.lateralSpeed*.75;
   const aiFuture=f.lateral+f.lateralSpeed*.75;
   const longitudinalSoon=Math.abs(relative+(player.speed-f.speed)*.75)<2.65;
   const sameSide=cfg.side*playerFuture>.65;
   if(banked&&!player.finished){
    // A restoring bank can hold an outside rider nearer the interior. Keep
    // yielding while the actual current envelope is close, not only while
    // a later longitudinal extrapolation predicts contact. Anticipate a
    // lateral sweep sooner, while preserving ordinary steering and brake.
    const lateralGap=Math.abs(player.lateral-f.lateral);
    const currentNear=Math.abs(relative)<1.95&&lateralGap<1.12;
    const predicted=[.25,.5,.75,1.05].some(t=>Math.abs(relative+(player.speed-f.speed)*t)<2.15&&Math.abs(player.lateral+player.lateralSpeed*t-f.lateral-f.lateralSpeed*t)<1.05);
    if(currentNear||predicted){
      const inwardClear=relative>1.95&&sameSide&&cfg.side*player.lateral>1.05;
      target=inwardClear?0:cfg.side*Math.max(.4,Math.min(limit-.11,cfg.lane+.45));
      if(relative>=-.35&&!inwardClear)brake=.88;
    }else if(sameSide&&relative>1.95&&relative<4.2&&cfg.side*player.lateral>1.05){target=0;}
   }else if(!player.finished&&longitudinalSoon&&Math.abs(playerFuture-aiFuture)<.98){
    // Only yield for real projected conflict. If the player is already
    // beyond our outside edge, or sufficiently ahead to cross behind them,
    // choose the clear inward lane instead of waiting indefinitely at a bank.
    const inwardClear=cfg.side*player.lateral>cfg.side*f.lateral+.22 || relative>1.65&&sameSide;
    target=inwardClear?0:cfg.side*Math.max(.4,limit-.11);
    if(relative>=-.35 && !inwardClear)brake=Math.max(brake,.65+Math.min(.35,Math.abs(player.lateralSpeed)*.2));
   } else if(!player.finished&&sameSide&&relative>1.65&&relative<4.2&&cfg.side*player.lateral>1.05){
    target=0;
   }
   const steer=clamp((target-f.lateral)*1.4-f.lateralSpeed*.72,-1,1);
   const p=route.sample(f.distance,f.lateral),q=route.sample(Math.min(route.length,f.distance+Math.max(1,f.speed*.7)),f.lateral);
   const heading=Math.acos(clamp(p.tangentX*q.tangentX+p.tangentZ*q.tangentZ,-1,1));
   if(f.speed>5&&heading>.07)brake=Math.max(brake,clamp((heading-.07)*cfg.turnBrake,0,.22));
   r.steer=steer;r.brake=brake;r.frame=r.driver.advance(seconds,steer,brake);
  }
 };
 // One fixed-step clock for three riders. Original player driver still owns
 // unchanged gravity/traction math; AI decisions per 120Hz step, not render.
 const advance=(seconds:number,steer:number,brake:number,recoveryInput?:RecoveryInput)=>{
  if(!finite(seconds)||seconds<=0)return current();
  carry+=Math.min(seconds,.125);let count=0;
  while(carry+1e-12>=1/120&&count++<16){
   const recovered=recoveryInput&&playerDriver.advanceRecovery?.(1/120,recoveryInput);
   player=recovered?recovered.frame:playerDriver.advance(1/120,steer,brake);
   stepOpponents(1/120,player);
   carry=Math.max(0,carry-1/120);
  }
  return current();
 };
 const standings=():SnowStanding[]=>{
  const all=[{id:'player' as const,label:'You',frame:player},...racers.map(r=>({id:r.config.id,label:r.config.label,frame:r.frame}))];
  all.sort((a,b)=>a.frame.finished!==b.frame.finished?(a.frame.finished?-1:1):a.frame.finished?(a.frame.elapsed-b.frame.elapsed||['player','red-ai','amber-ai'].indexOf(a.id)-['player','red-ai','amber-ai'].indexOf(b.id)):(b.frame.distance-a.frame.distance||['player','red-ai','amber-ai'].indexOf(a.id)-['player','red-ai','amber-ai'].indexOf(b.id)));
  return all.map((r,i)=>({id:r.id,label:r.label,position:i+1,progress:clamp(r.frame.distance/route.length,0,1),elapsed:r.frame.elapsed,finished:r.frame.finished}));
 };
 // All three receive exactly the same one-shot starting impulse, synchronously.
 const releaseLaunch=()=>{
  if(!playerDriver.releaseLaunch||carry!==0||player.elapsed!==0||player.distance!==0||player.speed!==0||racers.some(r=>r.frame.elapsed!==0||r.frame.distance!==0||r.frame.speed!==0))throw new Error('Elastic race requires three stationary fresh drivers');
  player=playerDriver.releaseLaunch();for(const r of racers)r.frame=r.driver.releaseLaunch();return current();
 };
 const beginRecovery=()=>{const ok=playerDriver.beginRecovery?.()??false;const state=playerDriver.getRecovery?.();if(state)player=state.frame;return ok;};
 const observeRecovery=(o:SettledObservation)=>{const ok=playerDriver.observeRecovery?.(o)??false;const state=playerDriver.getRecovery?.();if(state)player=state.frame;return ok;};
 return {reset,advance,current,standings,releaseLaunch,beginRecovery,observeRecovery,getRecovery:()=>playerDriver.getRecovery?.()??null};
}

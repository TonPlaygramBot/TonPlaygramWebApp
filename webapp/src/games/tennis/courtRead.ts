import {
  BALL_RADIUS, GRAVITY, canQueueSwing, reviewActive, shotPlan, side, returnDelay, TRAINING_GAIN, advance, setInput,
  type Input, type MatchState, type Seat
} from './engine';
import { advanceBall } from '../../../../shared/tennis/physics';
import { predictIntercept } from '../../../../shared/tennis/ai';
import { NET_HALF_WIDTH, groundTime, lineCall } from '../../../../shared/tennis/court';

export type Point = { x: number; z: number };

/** A rejoined match may have acknowledged shots before this page was mounted. */
export function nextSwingId(state: MatchState, seat: Seat, pending: number) {
  return Math.max(pending, state.players[seat].swingId) + 1;
}

/** Suppress the landing hint if the ball must first deflect off the net.
 * Use only public ball motion. No opponent input or line verdict is shown. */
export function incomingBounce(state: MatchState, seat: Seat) {
  const b = state.ball;
  if (state.phase !== 'rally' || b.bounces || b.last === seat ||
      reviewActive(state) || b.vz * side(seat) <= 0) return null;
  const t = groundTime(b), net = -b.z / b.vz;
  if (net > 0 && net <= t && Math.abs(b.x + b.vx * net) < NET_HALF_WIDTH &&
      b.y + b.vy * net - GRAVITY * net * net / 2 < .98 + BALL_RADIUS) return null;
  const x = b.x + b.vx * t, z = b.z + b.vz * t;
  if (z * side(seat) <= 0 || !Number.isFinite(x + z + t)) return null;
  return { x, z, seconds: t };
}

/** The exact service origin is known. In a rally use the player's current
 * anticipated contact as an estimate until the game resolves the strike. */
export function placementGuide(state: MatchState, seat: Seat, gesture: Input | null) {
  if (reviewActive(state)) return null;
  const p = state.players[seat];
  const serving = state.score.server === seat &&
    (state.phase === 'serve' || state.phase === 'toss');
  if (!serving && (state.phase !== 'rally' || state.ball.last === seat)) return null;
  const input = serving && state.phase === 'toss' ? state.serveInput :
    (canQueueSwing(state,seat) && gesture) || (p.queued > state.time ? p.queuedInput : null);
  if (!input) return null;
  const approaching = Math.hypot(state.ball.x - p.x, state.ball.z - p.z) > 2;
  const start = input.direction && !input.placement ? shotContactAnchor(state,seat) :
    approaching ? { x:p.targetX, z:p.targetZ - side(seat)*.35 } : state.ball;
  const {x,z} = shotPlan(state,seat,input,serving,start);
  if (!Number.isFinite(x + z)) return null;
  return {x,z,inside:lineCall(x,z,seat,serving,p.x).in};
}

/** Use the actual launch velocity at the most recent hit. Stop reporting a
 * launch speed once the ball changes velocity at the net or on the court. */
export function launchSpeed(state: MatchState) {
  const b=state.ball;
  if(state.phase!=='rally'||b.netTouch||b.bounces||reviewActive(state))return null;
  const vy=b.vy+GRAVITY*Math.max(0,state.time-state.phaseAt);
  const kmh=Math.round(3.6*Math.hypot(b.vx,b.vz,vy));
  return kmh>0 && Number.isFinite(kmh)?kmh:null;
}

/** A release direction must originate at the ball, not the player's torso.
 * For a queued rally return, predict the first reachable contact using the same
 * ordinary ball response. This is presentation/input only; the server still
 * decides actual contact and receives the existing normalized direction. */
export function shotContactAnchor(state: MatchState, seat: Seat) {
  const p=state.players[seat], sign=side(seat), b=state.ball;
  const fallback={x:p.x,y:1.2,z:p.z-.35*sign};
  if(state.score.server===seat && (state.phase==='serve'||state.phase==='toss'))
    return {x:p.x,y:2.7,z:p.z-.5*sign};
  if(state.phase!=='rally'||b.last===seat||reviewActive(state))return fallback;
  const reach=2.05+(seat===0?(state.config.upgrades[2]||0)*TRAINING_GAIN.reach:0);
  const speed=(7.2+(state.config.upgrades[0]||0)*TRAINING_GAIN.speed)*(.78+p.stamina*.22);
  const ball={...b};
  let x=p.x,z=p.z, ended=false;
  const target=state.inputs[seat].assist?predictIntercept(state,seat,speed):{x:p.targetX,z:p.targetZ};
  const contact=()=> (ball.bounces>0||!ball.serve)&&ball.z*sign>.7&&ball.y>.22&&ball.y<2.7&&Math.hypot(ball.x-x,ball.z-z)<reach;
  const result=()=>({x:ball.x,y:ball.y,z:ball.z});
  if(contact())return result();
  const step=1/30, horizon=returnDelay(state,seat)+.85;
  for(let elapsed=step;elapsed<=horizon+1e-8&&!ended;elapsed+=step){
    advanceBall(ball,step,state.config.surface,{
      net:()=>{ended=true;return false;},
      bounce:(impact,_rebound,_elapsed,first)=>{
        if(!first||!lineCall(impact.x,impact.z,ball.last,ball.serve,ball.serverX??state.players[ball.last].x).in){ended=true;return false;}
      }
    });
    const dx=target.x-x,dz=target.z-z,d=Math.hypot(dx,dz);
    if(d>.015){const distance=Math.min(d,speed*step);x+=dx/d*distance;z+=dz/d*distance;}
    if(!ended&&contact())return result();
  }
  return fallback;
}

/** Only release performs the bounded authoritative-step lookahead. The cloned
 * match never signals, renders, records, rewards or mutates the live game.
 * A future change of player/network state can still change actual contact. */
export function shotReleaseContactAnchor(state:MatchState,seat:Seat){
  const fallback=shotContactAnchor(state,seat);
  if(state.phase!=='rally'||state.ball.last===seat||reviewActive(state))return fallback;
  const projected:MatchState=typeof structuredClone==='function'?structuredClone(state):JSON.parse(JSON.stringify(state));
  const input=projected.inputs[seat];
  setInput(projected,seat,{...input,moveZ:input.moveZ===null?null:Math.abs(input.moveZ),swing:projected.players[seat].swingId+1});
  const frames=Math.min(318,Math.ceil((returnDelay(state,seat)+.85)*120));
  for(let i=0;i<frames;i++){
    advance(projected,1/120);
    if(projected.ball.last===seat)return {x:projected.ball.x,y:projected.ball.y,z:projected.ball.z};
    if(projected.phase!=='rally'||reviewActive(projected))break;
  }
  return fallback;
}

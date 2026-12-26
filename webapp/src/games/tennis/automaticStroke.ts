import { side, type MatchState, type Seat, type Shot } from './engine';
import { readSwipe, swipeShot, type Swipe } from '../../../../shared/tennis/swipe';

/** User owns pace and direction; only stroke style is automatic. Match serves
 * stay flat, explicit gestures use the existing shared classifier and context
 * is used on taps/ambiguous gestures, not to invent a new target. */
function classifierSwipe(swipe:Swipe,viewportHeight?:number):Swipe{
  // Use the shorter touch span for style in landscape. The actual pace and
  // direction remain on the existing readSwipe path.
  return {...swipe,width:Math.min(swipe.width,Math.max(1,viewportHeight??swipe.width))};
}
export function automaticStroke(state:MatchState,seat:Seat,power:number,swipe?:Swipe|null,viewportHeight?:number):Shot{
  if(state.score.server===seat&&(state.phase==='serve'||state.phase==='toss'))return 'flat';
  if(swipe){
    const styleSwipe=classifierSwipe(swipe,viewportHeight);
    const explicit=swipeShot(styleSwipe);
    if(explicit!=='flat')return explicit;
    if(Math.abs(readSwipe(styleSwipe).dx)>.68)return 'flat';
  }
  if(state.phase!=='rally'||state.ball.last===seat)return 'flat';
  const p=state.players[seat],opponent=state.players[seat===0?1:0],b=state.ball;
  const incoming=b.z*side(seat)>.7&&Math.hypot(b.x-p.x,b.z-p.z)<2.4;
  if(incoming&&b.y>.22&&b.y<.70)return 'slice';
  if(Math.abs(opponent.z)<3.6&&power>=.32)return 'lob';
  if(power>=.63)return 'topspin';
  return 'flat';
}
/** A downward gesture explicitly requests a forward backspin slice. Reflect
 * only its vertical screen component. Other swipes retain exact mapping. */
export function automaticSwipe(state:MatchState,seat:Seat,power:number,dx:number,dy:number,swipe:Swipe,viewportHeight?:number){
  const shot=automaticStroke(state,seat,power,swipe,viewportHeight);
  const forwardSlice=shot==='slice'&&dy>0&&swipeShot(classifierSwipe(swipe,viewportHeight))==='slice';
  return {shot,dx,dy:forwardSlice?-dy:dy,forwardSlice};
}
/** For explicit down-slice only, retain lateral world component and keep
 * forward depth when the perspective would otherwise turn it behind the
 * striker. Outside-court directions are not clamped to legal lines. */
export function forwardSliceDirection(direction:{x:number;z:number}|null,seat:Seat,forwardSlice:boolean){
  if(!direction||!forwardSlice||direction.z*side(seat)<-.001)return direction;
  const z=-side(seat)*Math.max(.001,Math.abs(direction.z)),length=Math.hypot(direction.x,z);
  return {x:direction.x/length,z:z/length};
}


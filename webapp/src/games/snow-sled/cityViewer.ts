import type {SnowRoute,SnowSledFrame} from './contracts';

/** The city streams around the player's route state, never an opponent's
 * transient pose scratch vector. During dismounted movement, the driver's
 * authoritative recovery frame remains the city viewer anchor. */
export function resolveSnowCityViewer(
  route:Pick<SnowRoute,'sample'>,
  frame:Pick<SnowSledFrame,'distance'|'lateral'|'heightOffset'>,
  launchVisualDistance?:number,
){
  const distance=launchVisualDistance??frame.distance;
  const heightOffset=Math.max(0,frame.heightOffset??0);
  if(![distance,frame.lateral,heightOffset].every(Number.isFinite))throw new Error('Invalid city viewer state.');
  const p=route.sample(distance,frame.lateral);
  const x=p.x,y=p.y+heightOffset,z=p.z;
  if(![x,y,z].every(Number.isFinite))throw new Error('Invalid city viewer contact.');
  return {x,y,z};
}

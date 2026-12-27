import {circuitNotes} from './raceNavigation.mjs';

const wrap=(d,length)=>(d%length+length)%length;

// Check the full board against every leg, including parallel streets at a hairpin.
function clearOfTrack(points,width,x,z){
  const minDistance=width/2+1;
  for(let k=0;k<points.length;k++){
    const a=points[k],b=points[(k+1)%points.length],dx=b.x-a.x,dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
    if(Math.hypot(x-a.x-t*dx,z-a.z-t*dz)<minDistance)return false;
  }
  return true;
}

/** Keep local chevrons on long sweeps. Near a signed apex, skip a contrary
 * sample and try the next one, so a short kink cannot consume the spacing
 * reserved for the actual turn. Never flip a board against the local road. */
export function turnGuides(track,{lookAhead=24,minTurn=.24,spacing=28,clearanceAt}={}){
  const points=track?.points,length=track?.length;
  if(!points||points.length<4||!Number.isFinite(length)||length<=0||
     !Number.isFinite(track.width)||track.width<=0||!Number.isFinite(lookAhead)||lookAhead<=0)return [];
  const lengths=points.map((p,i)=>Math.hypot(points[(i+1)%points.length].x-p.x,points[(i+1)%points.length].z-p.z));
  if(lengths.some(d=>!Number.isFinite(d)||d<1e-6))return [];
  const yaw=points.map((p,i)=>Math.atan2(points[(i+1)%points.length].x-p.x,points[(i+1)%points.length].z-p.z));
  const {turns}=circuitNotes(track),out=[];
  let distance=0,next=0,last=-Infinity;
  for(let i=0;i<points.length;i++){
    const at=distance;
    distance+=lengths[i];
    if(at-last<spacing)continue;
    let j=i,walk=0;
    while(walk<lookAhead&&walk<length){
      walk+=lengths[j];j=(j+1)%points.length;
      if(j===i)break;
    }
    const delta=Math.atan2(Math.sin(yaw[j]-yaw[i]),Math.cos(yaw[j]-yaw[i]));
    if(Math.abs(delta)<minTurn||Math.abs(delta)>=2.6)continue;
    while(next<turns.length&&turns[next].at<at)next++;
    const turn=turns[next]??turns[0];
    const previous=turns[next-1]??turns.at(-1);
    const lead=turn?wrap(turn.at-at,length):Infinity;
    // Allow for the HUD's three-metre apex hold plus the last six metres
    // before the board. A rapid second turn still gets its own warning.
    if(lead<=lookAhead+9&&delta*turn.change<0)continue;
    if(previous&&wrap(at-previous.at,length)<=9&&previous.change*delta<0)continue;

    const direction=delta<0?'right':'left',side=direction==='right'?1:-1;
    const p=points[i],c=Math.cos(yaw[i]),s=Math.sin(yaw[i]);
    const offset=side*(track.width/2+2);
    const x=p.x+c*offset,z=p.z-s*offset;
    if(!clearOfTrack(points,track.width,x,z)||clearanceAt?.(x,z)<1)continue;
    out.push({x,z,y:1.9,yaw:Math.atan2(-s,-c),direction,approach:{x:-s,z:-c},at});
    last=at;
  }
  if(out.length>1&&length-out.at(-1).at+out[0].at<spacing)out.pop();
  return out;
}

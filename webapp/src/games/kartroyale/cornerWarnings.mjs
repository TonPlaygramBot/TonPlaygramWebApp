import {sampleCircuitDistance} from './circuitMetrics.mjs';

const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
/** Visual-only flush markers on closed circuits, generated from actual bends. */
export function racingCornerWarnings(track){
 if(!track?.points?.length||track.points.length<3||!Number.isFinite(track.length)||track.length<60)return [];
 const limit=Math.min(22,Math.ceil(track.length/7)), pool=[];
 for(let d=14;d<track.length-18;d+=7){
  const at=sampleCircuitDistance(track,d);
  const before=sampleCircuitDistance(track,d-8);
  const after=sampleCircuitDistance(track,d+8);
  const turn=angle(after.yaw,before.yaw);
  if(Math.abs(turn)<.5)continue;
  pool.push({d:at.distance,score:Math.abs(turn),side:turn>0?1:-1});
 }
 const picked=[];
 for(const candidate of pool.sort((a,b)=>b.score-a.score)){
  if(picked.length>=limit)break;
  if(picked.some(p=>Math.min(Math.abs(p.d-candidate.d),track.length-Math.abs(p.d-candidate.d))<39))continue;
  picked.push(candidate);
 }
 return picked.sort((a,b)=>a.d-b.d).flatMap(c=>[17,12].map((lead,i)=>{
    const p=sampleCircuitDistance(track,c.d-lead);
    const width=track.points[p.index].width??track.width;
    if(!Number.isFinite(width)||width<5)return null;
    const offset=-c.side*(width*.5-1.2);
    return {x:p.x+Math.cos(p.yaw)*offset,z:p.z-Math.sin(p.yaw)*offset,
     yaw:p.yaw,side:c.side,near:i===1};
 })).filter(Boolean);
}

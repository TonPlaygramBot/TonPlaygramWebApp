import {sampleGhost, type GhostLap, type RecordedLap} from './ghostLap.mjs';

// A sector replay starts each recording at its own gate. The clocks advance
// together and the first finisher waits at the exit until the other arrives.
export function replaySpan(ghost:GhostLap, sector:number) {
  const start=sector===0?0:ghost.sectors.slice(0,sector-1).reduce((a,b)=>a+b,0);
  const end=sector===0||sector===4?ghost.time:start+ghost.sectors[sector-1];
  return {start,end,duration:end-start};
}

export function defaultPair(entries:readonly RecordedLap[]) {
  const fastest=entries.filter(e=>e.lap>0).reduce((a,b)=>a.ghost.time<=b.ghost.time?a:b);
  // Compare with the incoming record, or with the earliest other legal lap.
  return [fastest,entries.find(e=>e!==fastest)] as const;
}

// Use the same interpolator as the on-track ghost. Speed is approximate
// ground speed from a short chord, independent of how fast we play the clip.
export function replayPose(lap:GhostLap,start:number,end:number,elapsed:number) {
  const time=Math.max(start,Math.min(end,start+elapsed));
  const pose=sampleGhost(lap,time)!;
  const from=Math.max(0,time-.1),to=Math.min(lap.time,time+.1);
  const a=sampleGhost(lap,from)!,b=sampleGhost(lap,to)!;
  return {...pose, speed:3.6*Math.hypot(b.x-a.x,b.z-a.z)/(to-from),time,done:time>=end};
}

export function replayScene(entries:RecordedLap[],sector:number) {
  const clips=entries.map(({ghost,lap})=>({ghost,lap,...replaySpan(ghost,sector)}));
  const duration=Math.max(...clips.map(c=>c.duration));
  // Limit SVG complexity even if a lap takes several minutes.
  const samples=clips.map(c=>{
    const count=Math.max(16,Math.min(1000,Math.ceil(c.duration*10)));
    return Array.from({length:count+1},(_,i)=>replayPose(c.ghost,c.start,c.end,c.duration*i/count));
  });
  const points=samples.flat();
  const x=points.map(p=>p.x),z=points.map(p=>p.z);
  const minX=Math.min(...x),minZ=Math.min(...z);
  const width=Math.max(...x)-minX,height=Math.max(...z)-minZ;
  const scale=Math.min(268/Math.max(1,width),148/Math.max(1,height));
  const place=(p:{x:number;z:number})=>({
    x:152+(p.x-minX-width/2)*scale,y:92+(p.z-minZ-height/2)*scale
  });
  const peak=Math.max(1,...points.map(p=>p.speed));
  const series=clips.map((c,i)=>{
    const line=samples[i].map(p=>{
      const q=place(p);
      return q.x.toFixed(2)+','+q.y.toFixed(2);
    }).join(' ');
    const speeds=samples[i].map(p=>((p.time-c.start)*304/duration).toFixed(2)+','+
      (48-44*p.speed/peak).toFixed(2)).join(' ');
    const frame=(elapsed:number)=>{
      const pose=replayPose(c.ghost,c.start,c.end,elapsed);
      return {...pose,...place(pose)};
    };
    return {...c,line,speeds,frame};
  });
  return {duration,series};
}

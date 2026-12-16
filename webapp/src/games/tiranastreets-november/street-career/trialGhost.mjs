// A 10 Hz trace uses at most 40 KiB. Thin older samples and double the
// interval on longer laps, keeping the start and the exact final pose.
export const MAX_GHOST_SAMPLES=2048;
const stride=5; // simulation milliseconds, x, z, heading, road speed

function replay(frames) {
  const size=frames.length/stride;
  const timeMs=frames[(size-1)*stride];
  // The retained typed array stays private. Each sample is a detached value.
  return Object.freeze({size,timeMs,pose(ms){
    if(!Number.isFinite(ms)||ms<0||ms>timeMs)return null;
    let lo=0,hi=size-1;
    while(hi-lo>1){
      const mid=(lo+hi)>>1;
      if(frames[mid*stride]<=ms)lo=mid;
      else hi=mid;
    }
    const a=lo*stride,b=hi*stride;
    const t=(ms-frames[a])/(frames[b]-frames[a]);
    const mix=k=>frames[a+k]+(frames[b+k]-frames[a+k])*t;
    const turn=frames[b+3]-frames[a+3];
    return {x:mix(1),z:mix(2),speed:mix(4),
      heading:frames[a+3]+Math.atan2(Math.sin(turn),Math.cos(turn))*t};
  }});
}

export class TrialRecorder {
  #frames=new Float32Array(MAX_GHOST_SAMPLES*stride);
  #size=0;
  #interval=100;
  push(ms,player,finish=false) {
    const frames=this.#frames;
    if(!frames)return;
    const {x,z,heading,speed}=player;
    const last=(this.#size-1)*stride;
    const dt=this.#size?ms-frames[last]:0;
    if(this.#size&&dt<this.#interval&&!finish)return;
    // Reject invalid poses and discontinuities without changing lap scoring.
    if(!Number.isSafeInteger(ms)||![x,z,heading,speed].every(Number.isFinite)||
       (this.#size&&(dt<=0||dt>this.#interval+100||
        Math.hypot(x-frames[last+1],z-frames[last+2])>dt*.065+3))){
      this.#frames=null;
      return;
    }
    if(this.#size===MAX_GHOST_SAMPLES){
      this.#size/=2;
      for(let i=1;i<this.#size;i++)frames.copyWithin(i*stride,i*stride*2,(i*2+1)*stride);
      this.#interval*=2;
    }
    const offset=this.#size++*stride;
    frames[offset]=ms;
    frames[offset+1]=x;
    frames[offset+2]=z;
    frames[offset+3]=heading;
    frames[offset+4]=speed;
    if(finish){
      this.#frames=null;
      if(this.#size>=2)return replay(frames.slice(0,this.#size*stride));
    }
  }
}

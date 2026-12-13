import type {MeshStandardMaterial} from 'three';

type Point=[number,number,number];
type Panel=(a:Point,b:Point,c:Point,d:Point,colour:number,hem?:number,top?:number)=>void;
const linen=0xf3e9d1;
const colours=[0xa24135,0x33796e,0x32658d,0xcd8e3b,0x8a354b,0x5a7c95];

/** An apartment keeps its finish across game, time of day and streaming.
 * A concrete canopy leaves room for a drying rack but never another roof. */
export function textilePlan(seed:number,edge:number,bay:number,row:number,nz:number){
  let h=seed^Math.imul(edge+1,0x7feb352d)^Math.imul(bay+1,0x846ca68b)^Math.imul(row,0x45d9f3b);
  h=Math.imul(h^(h>>>16),0x45d9f3b);
  const variant=(h^(h>>>16))>>>0;
  const pick=variant%100;
  if(pick<19)return {kind:'line',variant} as const;
  if(pick<36)return {kind:'rug',variant} as const;
  if(pick<(nz<-.45?45:65)&&(seed+row)%4!==0)return {kind:'awning',variant} as const;
  return null;
}
type Plan=NonNullable<ReturnType<typeof textilePlan>>;

/** Wall-local metres. The rail is .91 above the deck and projects 1.066.
 * Each textile face orders its lower edge first, with a separate wind
 * weight at each end of the drop so the mounting points stay fixed. */
export function drawTextile(plan:Plan,cloth:Panel,metal:Panel){
  const {kind,variant}=plan;
  const index=(variant>>>8)%colours.length,paint=colours[index];
  if(kind==='awning'){
    const front=1.65+.065*((variant>>>16)%3);
    const drop=.155+.075*((variant>>>19)%3);
    for(let i=0;i<7;i++){
      const x=(i-3.5)*.27,r=x+.27;
      const c=i%2?linen:paint;
      const a:Point=[x,front,1.041],b:Point=[r,front,1.041];
      const p:Point=[x,2.012,.064],q:Point=[r,2.012,.064];
      cloth(a,b,q,p,c);
      cloth(b,a,p,q,c);
      const mid=(x+r)*.5,low:Point=[mid,front-drop-.046,1.06],high:Point=[mid,front,1.041];
      cloth([x,front-drop,1.05],low,high,a,c,.34);
      cloth(low,[r,front-drop,1.05],b,high,c,.34);
    }
    for(const s of [-1,1]){
      const x=.945*s;
      const a:Point=[x,1.565,.064],b:Point=[x,front-.05,1.041];
      const c:Point=[x,front,1.041],d:Point=[x,2.012,.064];
      if(s>0)cloth(b,a,d,c,paint);
      else cloth(a,b,c,d,paint);
    }
    return;
  }
  if(kind==='rug'){
    const offset=((variant>>>18)%3-1)*.158,width=1.04+.12*((variant>>>20)%3);
    const drop=.69+.08*((variant>>>22)%3);
    const edge=(i:number,t:number):Point=>[offset+(i/4-.5)*width,.913-t*drop,
      1.085+t*(i%2===0 ? .028 : .072)];
    // A short return over the folded handrail and a pleated woven border.
    const bands=[0,.14,.23,.78,.87,1];
    for(let i=0;i<4;i++){
      const a=edge(i,0),b=edge(i+1,0);
      cloth(a,b,[b[0],.913,.947],[a[0],.913,.947],paint);
      for(let j=1;j<bands.length;j++){
        const top=bands[j-1],hem=bands[j];
        cloth(edge(i,hem),edge(i+1,hem),edge(i+1,top),edge(i,top),j%2?paint:linen,hem,top);
      }
      // The lozenge follows the same fold and wind as the background.
      const motif=(s:number,t:number):Point=>{
        const l=edge(i,t),r=edge(i+1,t);
        return [l[0]+(r[0]-l[0])*s,l[1],l[2]+(r[2]-l[2])*s+.017];
      };
      cloth(motif(.03,.5),motif(.5,.738),motif(.97,.5),motif(.5,.262),linen,.6,.4);
    }
    return;
  }
  const high=1.624;
  for(const x of [-.874,.874]){
    metal([x-.014,0,.843],[x+.014,0,.843],[x+.014,high+.03,.843],[x-.014,high+.03,.843],0x585953);
  }
  metal([-.88,high-.01,.844],[.88,high-.01,.844],[.88,high+.01,.844],[-.88,high+.01,.844],0x978873);
  for(let i=-1;i<=1;i++){
    const mid=i*.55,shirt=i===0,c=shirt?paint:i===-1?linen:colours[(index+3)%colours.length];
    const drop=shirt ? .461 : .51+.06*((variant>>>(i+10))%4);
    const point=(j:number,low:boolean):Point=>[mid+(j-1.5)*(shirt ? .104 : .139),
      high-(low?drop:0),.847+(low ? .038 : 0)+(j%2)*.018];
    for(let j=0;j<3;j++)cloth(point(j,true),point(j+1,true),point(j+1,false),point(j,false),c,1);
    if(shirt)for(const s of [-1,1]){
      const a:Point=[s*.154,high-.166,.87],b:Point=[s*.234,high-.207,.87];
      const d:Point=[s*.154,high,.847],e:Point=[s*.284,high-.065,.847];
      if(s>0)cloth(a,b,e,d,c,.37);else cloth(b,a,d,e,c,.37);
    }
    for(const s of [-1,1]){
      const x=mid+s*.106;
      metal([x-.014,high-.046,.868],[x+.014,high-.046,.868],[x+.014,high+.027,.868],[x-.014,high+.027,.868],0xc28b4c);
    }
  }
}

/** Packed steel is untextured, so negative U marks fabric without adding a
 * vertex stream. V is the hem's displacement weight. No frame allocations. */
export function fitTextiles(m:MeshStandardMaterial){
  const clock={value:0},wind={value:0};
  const motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  m.customProgramCacheKey=()=>'tirana-older-balcony-cloth-v2';
  m.onBeforeCompile=shader=>{
    shader.uniforms.clothClock=clock;
    shader.uniforms.clothWind=wind;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying float vLinen; varying vec2 vHousingBlind; uniform float clothClock,clothWind;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vLinen=step(.5,-uv.x);
        vHousingBlind=uv;
        if(vLinen>0. && clothWind>0. && uv.y>0.){
          float gust=sin(clothClock*1.8+position.x*1.62+position.z*1.24);
          transformed.xz+=vec2(.016,.021)*gust*uv.y;
        }`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float vLinen; varying vec2 vHousingBlind;')
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        metalnessFactor*=1.-vLinen;
        roughnessFactor=mix(roughnessFactor,.92,vLinen);
        // Bevelled louvres without a draw per slat. Filter the repeated
        // pattern to its mean as the blades become subpixel.
        float blindWidth=fwidth(vHousingBlind.y);
        if(vHousingBlind.x>1.5) {
          float blade=fract(vHousingBlind.y);
          float relief=.64+.42*smoothstep(.03,.23,blade)-.44*smoothstep(.64,.96,blade);
          float lip=.22*(1.-smoothstep(.03,.12,abs(blade-.23)));
          diffuseColor.rgb*=mix(relief+lip,.85,smoothstep(.15,.72,blindWidth));
          roughnessFactor=.81;
          metalnessFactor=.11;
        }`);
  };
  return (seconds:number,battery:boolean)=>{
    clock.value=seconds;
    wind.value=battery||motion?.matches?0:1;
  };
}

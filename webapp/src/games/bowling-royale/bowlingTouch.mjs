const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const launchCenter=.5,launchSpread=.33;
const startAt=(x,left,width)=>clamp((x-left-width*launchCenter)/(width*launchSpread),-1,1);
export const bowlingLaunchPercent=start=>100*(launchCenter+launchSpread*clamp(start,-1,1));

export function startBowlingTouch({x,y,t,pointerId,pointerType,isPrimary}, {left,top,width,height}){
 if(pointerType!=='touch'||!isPrimary||!Number.isFinite(t)||width<80||height<100)return null;
 if(x<left||x>left+width||y<top+height*.59||y>top+height)return null;
 const start=startAt(x,left,width);
 return {pointerId,box:{left,top,width,height},anchor:{x,y,t},samples:[{x,y,t}],start,armed:false};
}

export function moveBowlingTouch(g,{x,y,t,pointerId}){
 if(!g||g.pointerId!==pointerId||![x,y,t].every(Number.isFinite)||t<g.anchor.t)return null;
 const {width,height,left}=g.box;
 const rise=g.anchor.y-y;
 if(!g.armed){
   if(rise>=clamp(height*.045,12,23))g.armed=true;
   else if(Math.abs(x-g.anchor.x)>7&&Math.abs(rise)<13){
     g.anchor={x,y,t};g.samples=[{x,y,t}];
     g.start=startAt(x,left,width);
   }
 }
 const last=g.samples.at(-1);
 if(last.x!==x||last.y!==y||last.t!==t){
   if(g.samples.length<96)g.samples.push({x,y,t});else g.samples[95]={x,y,t};
 }
 const deltaY=Math.max(0,g.anchor.y-y);
 const aim=deltaY>3?clamp(g.start*.616+(x-g.anchor.x)/Math.max(height*.09,deltaY)*1.05,-1,1):g.start*.616;
 return {start:g.start,aim,spin:0};
}

export function finishBowlingTouch(g,point,box){
 if(!g||g.pointerId!==point.pointerId)return null;
 if(['left','top','width','height'].some(key=>Math.abs(g.box[key]-box[key])>3))return null;
 const preview=moveBowlingTouch(g,point);
 if(!preview)return null;
 const {height,width}=g.box;
 const rise=g.anchor.y-point.y,dt=point.t-g.anchor.t;
 if(!g.armed)return {placement:g.start};
 if(rise<clamp(height*.12,33,73)||dt<18)return null;
 // A busy 3D frame can delay delivery of both movement and lift. Only
 // extend the grace for a sustained upward sequence with sparse samples.
 const advances=[];
 let prior=g.samples[0];
 for(const sample of g.samples.slice(1)){
   if(sample.t>=point.t)break;
   if(prior.y-sample.y>=2){
     advances.push({t:sample.t,delta:sample.t-prior.t});
     prior=sample;
   }
 }
 const latest=advances.at(-1);
 const cadence=advances.length<4?0:Math.min(440,...advances.slice(-3).map(x=>x.delta));
 const releaseGrace=cadence>=120?clamp(cadence*2,180,560):180;
 const maxGesture=cadence>=120?1600+Math.min(cadence*3.8,1250):1600;
 if(dt>maxGesture||
   (latest?point.t-latest.t>releaseGrace:point.t-g.anchor.t>180))return null;
 const startOfFlick=g.samples.find(s=>s.t>=point.t-120&&s.t<=point.t-35)||g.anchor;
 const releaseSpeed=Math.max(0,startOfFlick.y-point.y)/Math.max(22,point.t-startOfFlick.t);
 const reach=rise/height;
 const power=clamp(.12+releaseSpeed*.42+reach*.49,.18,1);
 const midY=g.anchor.y-rise*.50;
 let midX;
 for(let i=1;i<g.samples.length;i++){
   const a=g.samples[i-1],b=g.samples[i];
   if(a.y>=midY&&b.y<midY){midX=a.x+(b.x-a.x)*(a.y-midY)/(a.y-b.y);break;}
 }
 // A bowed thumb path adds hook; a diagonal but straight flick only changes heading.
 const lineX=(point.x+g.anchor.x)*.5;
 const spin=midX===undefined?0:clamp((lineX-midX)/Math.max(27,Math.min(width,height)*.085),-1,1);
 return {shot:{...preview,power,spin}};
}

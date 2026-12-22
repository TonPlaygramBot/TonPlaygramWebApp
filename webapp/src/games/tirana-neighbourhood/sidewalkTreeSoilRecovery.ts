// Offline scenery audit only. Runtime paints generated poses, using the same
// current donor triangles, but never runs this probe search.
type Point=[number,number,number];
export type TreeSoilRecoveryRecord={
 id:string;x:number;z:number;result:'recovered'|'proven-width'|'proven-root'|'proven-adjacent'|'bounded-miss'|'not-ready';
 attempts:number;requiredRadius:number;available?:number;direction?:number;lastGuard?:string;
};
export const millimetreSoilHalf=(h:number)=>Number.isFinite(h)&&h>=.28&&h<=.62&&Math.round(h*1000)/1000===h;
const snapUp=(n:number)=>Math.ceil((n-1e-10)*1000)/1000;

/** A square with the required root clearance and full border contains a
 * trunk-centred disk. A connected donor interval shorter on either side
 * of the trunk than that disk is a rigorous no-fit witness for any angle or
 * permitted inset. Only call with all possible neighbour donors available. */
export function missingRequiredSoilDisk(root:{x:number;z:number},polygons:readonly Point[][],
 requiredRadius:number,tangent:number){
 const axes=[...Array.from({length:8},(_,i)=>i*Math.PI/8),tangent,tangent+Math.PI/2];
 for(const direction of axes){
  const cx=Math.cos(direction),sz=Math.sin(direction), intervals:number[][]=[];
  for(const p of polygons){
   const cuts:number[]=[];
   for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length];
    const ax=a[0]-root.x,az=a[2]-root.z,bx=b[0]-root.x,bz=b[2]-root.z;
    const sideA=-ax*sz+az*cx,sideB=-bx*sz+bz*cx;
    const alongA=ax*cx+az*sz,alongB=bx*cx+bz*sz;
    if(Math.abs(sideA)<1e-8)cuts.push(alongA);
    if(sideA*sideB<0)cuts.push(alongA+(alongB-alongA)*sideA/(sideA-sideB));
   }
   if(cuts.length>1)intervals.push([Math.min(...cuts),Math.max(...cuts)]);
  }
  intervals.sort((a,b)=>a[0]-b[0]);
  const spans:number[][]=[];
  for(const entry of intervals){
   const last=spans[spans.length-1];
   if(last&&entry[0]<=last[1]+1e-5)last[1]=Math.max(last[1],entry[1]);
   else spans.push(entry);
  }
  const at=spans.find(p=>p[0]<=1e-5&&p[1]>=-1e-5);
  const available=at?Math.min(-at[0],at[1]):0;
  if(available+1e-3<requiredRadius)return {available,direction};
 }
}

/** Improve only formerly unresolved audit sites. The minimum clearance is
 * unchanged; 1 mm dimensions avoid the old 7 cm size quantisation gaps.
 * Rank exact surveyed donor axes, then bounded axis/diagonal insets. */
export function recoverTreeSoilPose(minHalf:number,angles:number[],
 accepts:(half:number,angle:number,u:number,v:number)=>boolean,maxHalf=.49){
 let attempts=0;
 const radii=[...new Set([0,.008,.022,.042,.063,.083,.12].map(n=>snapUp(minHalf+n)).filter(h=>h<=maxHalf&&millimetreSoilHalf(h)))];
 const axis=[...new Set(angles)].slice(0,3);
 for(const angle of axis)for(const half of radii){
  attempts++;
  if(accepts(half,angle,0,0))return {accepted:true,attempts};
 }
 for(const angle of axis)for(const half of radii){
  const margin=Math.min(.13,half-minHalf);
  if(margin<.006)continue;
  const c=Math.cos(angle),s=Math.sin(angle);
  for(const fraction of [.5,1])for(const [ux,vz] of [[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]]){
   const u=ux*margin*fraction,v=vz*margin*fraction;
   attempts++;
   if(accepts(half,angle,u*c-v*s,u*s+v*c))return {accepted:true,attempts};
  }
 }
 return {accepted:false,attempts};
}

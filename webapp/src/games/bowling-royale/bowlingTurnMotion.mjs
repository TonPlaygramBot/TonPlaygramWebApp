const smooth=t=>t*t*(3-2*t);
const clamp=n=>Math.max(0,Math.min(1,n));
const flat=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const lerp=(a,b,t)=>a+(b-a)*t;
const node=(pos,yaw,sit=0)=>({pos,yaw,sit});
const entry=[-3.55,-.04,6.25],aisle=[-2.1,-.04,6.22];
export function seatStand(seat,yaw){return [seat[0]+Math.sin(yaw)*.42,-.04,seat[2]+Math.cos(yaw)*.42];}
export function bowlingTurnWaypoints(from,seat,yaw,approach,sitting){
 const stand=seatStand(seat,yaw),seatRoot=[seat[0],-.04,seat[2]],approachAisle=[approach[0],-.04,6.22];
 const inside=seat[0]<-4.8?[[-3.65,-.04,6.10],[-3.65,-.04,5.16],[-4.55,-.04,5.13]]:[];
 const inward=[node(entry,-Math.PI/2),...inside.map(pos=>node(pos,-Math.PI/2)),node(stand,yaw)];
 const outward=[node(stand,yaw),...inside.slice().reverse().map(pos=>node(pos,Math.PI/2)),node(entry,Math.PI/2)];
 return sitting
 ? [from,node(approachAisle,0),node(aisle,-Math.PI/2),...inward,node(seatRoot,yaw,1)]
 : [from,node(seatRoot,yaw),...outward,node(aisle,Math.PI/2),node(approachAisle,Math.PI/2),node(approach,Math.PI)];
}
export function createBowlingTurnTravel(nodes){
 let index=1,age=0,distance=0;
 let current={...nodes[0],speed:0,distance:0,done:nodes.length<2};
 return {step(dt){
  dt=Math.max(0,Number.isFinite(dt)?dt:0);
  while(index<nodes.length){
   const a=nodes[index-1],b=nodes[index],meters=flat(a.pos,b.pos);
   const sitPhase=a.sit!==b.sit;
   const duration=sitPhase?.60:Math.max(.24,meters/1.65,Math.abs(wrap(b.yaw-a.yaw))/.9*.27);
   const remain=duration-age,spent=Math.min(dt,remain);age+=spent;dt-=spent;
   const t=clamp(age/duration),u=smooth(t);const yaw=wrap(a.yaw+wrap(b.yaw-a.yaw)*u);
   current={pos:a.pos.map((v,k)=>lerp(v,b.pos[k],u)),yaw,sit:lerp(a.sit,b.sit,u),speed:sitPhase?0:meters/duration*6*t*(1-t),distance:distance+meters*u,done:false};
   if(age+1e-8<duration)return current;
   distance+=meters;index++;age=0;if(dt<=0)break;
  }
  current.done=index>=nodes.length;return current;
 }};
}

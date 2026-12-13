import {offsetRiver,CHANNEL_LINER_RUN} from './riverShapeCore.mjs';

// Visual axes and spacing for cast drainage outlets, not a pipe survey.
// Work from the retained liner edge, including its actual miter. The
// local +Z axis points from the headwall towards the channel centre.
export function lanaOutfalls(paths,roads) {
  const bridges=roads.filter(r=>r.bridge&&!r.tunnel);
  const nearDeck=(x,z)=>bridges.some(({a,b,w})=>{
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const u=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return (x-a[0]-u*dx)**2+(z-a[1]-u*dz)**2 < (w/2+5.5)**2;
  });
  const sites=[];
  for(const p of paths){
    if(!p.lana)continue;
    const sides=[-1,1].map(s=>offsetRiver(p.line,s*(p.width/2+CHANNEL_LINER_RUN)));
    let station=0,next=34,side=(Number(p.id.slice(-1))||0)%2;
    for(let i=1;i<p.line.length;i++){
      const a=p.line[i-1],b=p.line[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
      const start=station;
      station+=length;
      if(length<18)continue;
      next=Math.max(next,start+5);
      while(next<station-5){
        const t=(next-start)/length,bank=sides[side],sign=side?1:-1;
        const x=bank[i-1][0]*(1-t)+bank[i][0]*t,z=bank[i-1][1]*(1-t)+bank[i][1]*t;
        if(x>=-2950&&x<=3100&&!nearDeck(x,z)&&!sites.some(q=>(q.x-x)**2+(q.z-z)**2<63**2)){
          sites.push({way:p.id,span:i-1,t,x,z,side:sign,yaw:Math.atan2(-sign*dz,sign*dx)});
          next+=107+(i*17+side*29)%52;
          side=1-side;
        }else next+=17;
      }
    }
  }
  return sites;
}

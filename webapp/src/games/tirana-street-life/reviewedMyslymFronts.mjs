import {windowPlan} from './shopWindows.mjs';

// Merchant/Street View photos were consulted visually only. All parts and
// lettering are original. Host edges come from the existing © OSM WORLD.
export const REVIEWED_MYSLYM_FRONTS=Object.freeze([
  Object.freeze({id:'burger-heaven-myslym-shyri',name:'Burger Heaven',host:'405505337',edge:Object.freeze([Object.freeze([-398.61,252.5]),Object.freeze([-441.71,261.48])]),t:.325,width:4.5,
    fascia:0x202426,text:'#f5d49a',face:'#202426',glass:0x534535,frame:0x151919,plinth:0x494440,
    evidence:'https://burgerheaven.al/sq/myslym-shyri/'}),
  Object.freeze({id:'beautyline-myslym-shyri',name:'Beautyline',host:'405309570',edge:Object.freeze([Object.freeze([-408.75,279.8]),Object.freeze([-399.75,277.91])]),t:.42,width:5.7,
    fascia:0xae282e,text:'#fff2e4',face:'#ae282e',glass:0x516266,frame:0xaeb4b8,plinth:0xa79d90,
    evidence:'https://beautyline.al/'})
]);
export const REVIEWED_MYSLYM_FRONTAGE_HOSTS=new Set(REVIEWED_MYSLYM_FRONTS.map(site=>site.host));
const matches=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.03;
function distance(x,z,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],d=dx*dx+dz*dz;
  const t=d?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/d)):0;
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
}
export function reviewedMyslymModels(world,occupied=[],blocked=null){
  if(world.origin?.[0]!==41.3275||world.origin?.[1]!==19.8188)return [];
  return REVIEWED_MYSLYM_FRONTS.flatMap(site=>{
    const hosts=world.buildings.filter(b=>String(b.id)===site.host);
    if(hosts.length!==1||hosts[0].h<3.4)return [];
    const p=hosts[0].p;
    const i=p.findIndex((a,i)=>matches(a,site.edge[0])&&matches(p[(i+1)%p.length],site.edge[1]));
    if(i<0)return [];
    const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const area=p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length];return sum+a[0]*b[1]-b[0]*a[1];},0);
    if(!length||!area||Math.min(site.t,1-site.t)*length<site.width/2+.55)return [];
    const nx=Math.sign(area)*dz/length,nz=-Math.sign(area)*dx/length;
    const x=a[0]+site.t*dx+nx*.025,z=a[1]+site.t*dz+nz*.025;
    if(blocked?.(x,z,Math.max(4,site.width)))return [];
    const nearbyRoads=world.roads.filter(r=>!r.bridge&&!r.tunnel&&Math.min(r.a[0],r.b[0])<x+14&&Math.max(r.a[0],r.b[0])>x-14&&Math.min(r.a[1],r.b[1])<z+14&&Math.max(r.a[1],r.b[1])>z-14);
    // Conservative half-metre coverage samples, including both ends and
    // deepest part, keep this entirely outside the playable street/path.
    const steps=Math.ceil(site.width*2);
    for(let k=0;k<=steps;k++){
      const along=site.width*(k/steps-.5),px=x+along*nz+.27*nx,pz=z-along*nx+.27*nz;
      if(nearbyRoads.some(r=>distance(px,pz,r.a,r.b)<r.w/2+.65))return [];
    }
    // Ignore a separate front on the same host when around the corner;
    // never put two shopfronts on the same overlapping wall interval.
    if(occupied.some(s=>{
      if(String(s.buildingId)!==site.host)return false;
      if(s.name?.toLowerCase()===site.name.toLowerCase())return true;
      const dx=s.x-x,dz=s.z-z;
      return Math.abs(dx*nx+dz*nz)<.8&&Math.abs(dx*nz-dz*nx)<(site.width+(s.width??3))/2+.2;
    }))return [];
    const w=site.width,parts=[];
    const part=(shape,color,p,s)=>parts.push({shape,color,p,s});
    const box=(color,p,s)=>part('box',color,p,s);
    box(site.plinth,[0,.14,.02],[w,.26,.09]);
    part('glass',site.glass,[0,1.25,.042],[w-.12,2.17,.07]);
    for(const t of [-.49,-.25,0,.25,.49])box(site.frame,[t*w,1.28,.089],[.057,2.34,.06]);
    box(site.frame,[0,2.43,.091],[w,.067,.085]);
    box(site.fascia,[0,2.705,.07],[w,.48,.145]);
    box(site.frame,[0,2.463,.14],[w,.042,.235]);
    // The front references show full-height display glazing. The stylised
    // inner lower sill and mullion detail give it daylight depth, not a decal.
    box(site.plinth,[0,.285,.088],[w-.15,.049,.08]);
    if(site.host==='405505337')box(0xc4a471,[0,2.542,.146],[w*.86,.035,.032]);
    const signs=[{text:site.name,p:[0,2.737,.155],s:[w*.91,.285,1],bg:site.face,fg:site.text,yaw:0,plain:true}];
    const burger=site.host==='405505337';
    const display=windowPlan({id:site.id,kind:burger?'fast_food':'cosmetics',buildingId:site.host,width:w},parts);
    const trim=[];
    const detail=(color,x,y,z,width,height,depth)=>trim.push({shape:'box',color,p:[x,y,z],s:[width,height,depth]});
    const hardware=burger?0xc4a471:0xe5ded7;
    for(const side of [-1,1]){
      const handle=w*.125+side*.071;
      detail(hardware,handle,1.17,.188,.026,.68,.024);
      for(const y of [.87,1.47])detail(site.frame,handle,y,.148,.023,.025,.08);
      detail(hardware,side*(w*.49-.04),1.304,.123,.012,2.225,.016);
      detail(site.frame,side*w*.3,2.1,.101,w*.35,.033,.046);
    }
    detail(site.frame,w*.125,1.295,.103,.031,2.18,.044);
    detail(hardware,w*.125,.34,.115,w*.25-.055,.062,.025);
    // Segmented under-fascia strips, kept inside the reviewed bay clearance.
    for(const offset of [-1,0,1]){
      detail(burger?0xffcf88:0xffebe1,w*offset*.31,2.426,.202,w*.26,.022,.074);
    }
    return [{id:'reviewed-front/'+site.id,type:'reviewed-storefront',x,z,yaw:Math.atan2(nx,nz),width:w,parts,signs,trim,display}];
  });
}

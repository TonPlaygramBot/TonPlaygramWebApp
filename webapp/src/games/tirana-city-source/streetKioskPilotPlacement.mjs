// Authored visual pilot. Pin is retained OSM geodata; yaw and exterior cooler
// are approximate game art, not a survey or a claim about current inventory.
const PILOT=Object.freeze({
 id:'node/11137311492',x:168.57,z:1131.18,yaw:.21,
 source:'https://www.openstreetmap.org/node/11137311492',
 visual:'sLzBjK7_vxdYBScEqnP3yw'
});
const MYSLYM_SHYRI=Object.freeze({
 id:'node/4538197459',x:-1038.24,z:416.80,yaw:.12,
 source:'https://www.openstreetmap.org/node/4538197459',
 visual:'n6CLcUaJ2VJuPrF67ULsYg'
});
const COOLER=Object.freeze({x:-1.79,z:.12,radius:.50});
const SIZES=Object.freeze({kioskRadius:Math.hypot(1.45,1.05),walkGap:1.8,roadGap:.55});
function localPoint(site,x,z){
 const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
 return {x:site.x+c*x+s*z,z:site.z-s*x+c*z};
}
function segDistance(x,z,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;
 const t=l?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l)):0;
 return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
}
function inside(x,z,ring){
 let hit=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const a=ring[i],b=ring[j];
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;
 }
 return hit;
}
function touchesPolygon(q,r,ring){
 if(!Array.isArray(ring)||ring.length<3)return false;
 const [x,z]=[q.x,q.z];
 let left=Infinity,bottom=Infinity,right=-Infinity,top=-Infinity;
 for(const p of ring){left=Math.min(left,p[0]);bottom=Math.min(bottom,p[1]);right=Math.max(right,p[0]);top=Math.max(top,p[1]);}
 if(x+r<left||x-r>right||z+r<bottom||z-r>top)return false;
 return inside(x,z,ring)||ring.some((a,i)=>segDistance(x,z,a,ring[(i+1)%ring.length])<r);
}
function clearance(q,radius,world,exclude,walkGap){
 if(exclude(q.x,q.z,radius))return null;
 let street=Infinity,walk=Infinity;
 for(const r of world.roads){
  const {a,b,w}=r;
  if(!a||!b||!Number.isFinite(w)||w<=0||r.bridge||r.tunnel||r.layer!=null&&r.layer!==0)continue;
  const pad=radius+w/2+12;
  if(q.x+pad<Math.min(a[0],b[0])||q.x-pad>Math.max(a[0],b[0])||q.z+pad<Math.min(a[1],b[1])||q.z-pad>Math.max(a[1],b[1]))continue;
  const edge=segDistance(q.x,q.z,a,b)-w/2-radius;
  if(r.walk||r.cycle)walk=Math.min(walk,edge);else street=Math.min(street,edge);
 }
 if(street<SIZES.roadGap||walk<walkGap||!Number.isFinite(walk))return null;
 if(world.buildings.some(b=>touchesPolygon(q,radius+.35,b.p)))return null;
 if((world.waterAreas??[]).some(a=>(a.polygons??[]).some(p=>touchesPolygon(q,radius+.35,p.outer))))return null;
 return {street,walk};
}
// Preserve the first pilot's margins; use the stricter passage for new sites.
export function selectStreetKioskPilot(world,places,exclude=()=>false,variant='nena-tereza'){
 if(variant!=='nena-tereza'&&variant!=='myslym-shyri')return null;
 const pilot=variant==='myslym-shyri'?MYSLYM_SHYRI:PILOT;
 const walkGap=variant==='myslym-shyri'?2.35:SIZES.walkGap;
 if(!Array.isArray(world?.roads)||!Array.isArray(world?.buildings)||!Array.isArray(places))return null;
 const record=places.find(p=>p.id===pilot.id&&p.tags?.shop==='kiosk');
 const pin=record?.point??record?.p;
 if(!pin||!pin.every(Number.isFinite)||Math.hypot(pin[0]-pilot.x,pin[1]-pilot.z)>.40)return null;
 const cabinet=localPoint(pilot,COOLER.x,COOLER.z);
 const kioskClearance=clearance(pilot,SIZES.kioskRadius,world,exclude,walkGap);
 const coolerClearance=clearance(cabinet,COOLER.radius,world,exclude,walkGap);
 if(!kioskClearance||!coolerClearance)return null;
 return {...pilot,radii:[SIZES.kioskRadius,COOLER.radius],cabinet,kioskClearance,coolerClearance,
  accuracy:'Mapped kiosk pin and visually corroborated type; pose, size and drinks cooler are estimated'};
}

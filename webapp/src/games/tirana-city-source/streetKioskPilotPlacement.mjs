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

// Curated shop=kiosk nodes in the archived ODbL data. Small enclosures omit
// the external cooler. Orientations face nearby streets and are estimates.
// Check the whole set against both worlds and all tracks offline instead
// of walking the 99k road array for every booth during a scene transition.
export const BOOTH_RADIUS=1.3;
export const BOOTH_PINS=[
 ["node/5922575595", -182.62, -911.69, -1.382], // Sheshi Ferenc Nopçka
 ["node/11117937487", -411.14, 474.74, -1.371], // Bulevardi Gjergj Fishta
 ["node/11129833538", 175.43, -349.85, -2.187], // Shtypi Periodik Rruga e Dibrës
 ["node/11129846678", -133.74, -494.17, 1.775], // Bulevardi Zogu i Parë
 ["node/11147007857", -766.24, 1318.85, -1.84], // Rruga Liman Kaba
 ["node/11147220116", -1631.17, 842.65, 0.179], // Rruga Irfan Tomini
 ["node/11163965818", -12.19, 722.67, 1.779], // Rruga Ismail Qemali
 ["node/11186831807", -1079.61, -543.93, -2.051], // Rruga e Durrësit
 ["node/11196859474", 628.24, 201.41, -0.626], // Rruga Petro Nini Luarasi
 ["node/11200859743", -2829.35, -172.33, 1.961], // Rruga Teodor Keko
 ["node/11215357370", 211.61, -278.12, -2.729], // Rruga Qemal Stafa
 ["node/11220643564", -3547.57, -1795.17, -2.221], // Rruga Kastriotët
 ["node/11349433122", 163.25, -81.98, -2.887], // Sita Rruga Luigj Gurakuqi
 ["node/11395209529", 1487.22, -1866.39, 2.314], // Kioske Rruga Metush Luli
 ["node/11413562831", -1246.78, 199.85, -2.365], // Rruga e Kavajës
 ["node/11421716098", -2344.02, 625.52, -2.781], // Rruga e Kavajës
 ["node/11421745170", -2893.33, 858.12, -2.696], // Rruga Konferenca e Pezës
 ["node/11514675898", -3742.15, 284.7, 1.925], // Rruga Tre Dëshmorët
 ["node/11514836321", -4331.52, 1497.73, 2.06], // Rruga Shaban Bardhoshi
 ["node/11544090949", -776.54, -801.08, -1.356], // Rruga Kongresi i Tiranës
 ["node/11548247472", -1001.51, 893.22, 2.567], // Rruga Sulejman Delvina
 ["node/11561491251", 998.25, -1468.39, -2.573], // Rruga e Dibrës
 ["node/11565605938", 1445.17, -831.62, -1.015], // Rruga Odhise Paskali
 ["node/11571431000", -633.47, 609.9, 1.788], // Rruga Gjin Bue Shpata
 ["node/11669753093", 1433.61, -1311.88, 0.549], // Rruga Kongresi i Manastirit
 ["node/11678896652", 1569.07, -436.05, 0.516], // Bulevardi Bajram Curri
 ["node/11678951426", 1458.61, -48.25, -2.435], // Rruga Ali Demi
 ["node/11914268811", 1675.1, -580.89, -2.323], // Kiosk Rruga Sitki Çiço
 ["node/12476120268", -2691.17, -1266.47, -2.137], // Rruga Teodor Keko
 ["node/13615694564", -3564.21, -2110.06, 2.972], // Rruga Kastriotët
].map(([id,x,z,yaw])=>({id,x,z,yaw}));

export function boothClearance(site,world,exclude=()=>false){
 return clearance(site,BOOTH_RADIUS,world,exclude,1.3);
}

export function mappedKiosks(places,exclude=()=>false) {
 const pins=new Map();
 for(const place of places)if(place.tags?.shop==='kiosk')pins.set(place.id,place.point??place.p);
 return BOOTH_PINS.filter(({id,x,z})=>{
  const pin=pins.get(id);
  return pin&&pin[0]===x&&pin[1]===z&&!exclude(x,z,BOOTH_RADIUS);
 });
}

// The city map is north-up: +x is screen right, +z is screen down.
const RANGE=146, SIZE=120, SCALE=SIZE/(2*RANGE), CENTER=SIZE/2;
const xy=(x,z,center)=>[CENTER+(x-center.x)*SCALE,CENTER+(z-center.z)*SCALE];
export function buildRoyaleMiniMapRoads(roads,center){
 const minX=center.x-RANGE,maxX=center.x+RANGE,minZ=center.z-RANGE,maxZ=center.z+RANGE;
 const local=[],major=[];
 for(const {a,b,w,walk,tunnel} of roads){
  if(walk||tunnel||Math.min(a[0],b[0])>maxX||Math.max(a[0],b[0])<minX||Math.min(a[1],b[1])>maxZ||Math.max(a[1],b[1])<minZ)continue;
  const [x1,y1]=xy(a[0],a[1],center),[x2,y2]=xy(b[0],b[1],center);
  const path='M'+x1.toFixed(2)+' '+y1.toFixed(2)+'L'+x2.toFixed(2)+' '+y2.toFixed(2);
  (w>=10?major:local).push(path);
 }
 return {local:local.join(' '),major:major.join(' ')};
}
export function projectRoyaleMiniMap(player,zone){
 const dx=player.x-zone.x,dz=player.z-zone.z,d=Math.hypot(dx,dz);
 const mapCenter={x:zone.anchorX??zone.x,z:zone.anchorZ??zone.z};
 const [x,y]=xy(player.x,player.z,mapCenter);
 const [ringX,ringY]=xy(zone.x,zone.z,mapCenter);
 const edgeLimit=SIZE/2-7;
 const fit=Math.min(1,edgeLimit/Math.max(1,Math.abs(x-CENTER),Math.abs(y-CENTER)));
 return {x:CENTER+(x-CENTER)*fit,y:CENTER+(y-CENTER)*fit,heading:-player.heading*180/Math.PI,
  radius:zone.radius*SCALE,ringX,ringY,outside:d>zone.radius,offMap:fit<1};
}

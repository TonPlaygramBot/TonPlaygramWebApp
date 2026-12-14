// The city map is north-up: +x is screen right, +z is screen down.
const RANGE=146, SIZE=120, SCALE=SIZE/(2*RANGE), CENTER=SIZE/2;

export function buildRoyaleMiniMapRoads(roads,center,range=RANGE,includeFootpaths=false){
 const scale=SIZE/(2*range);
 const xy=([x,z])=>[CENTER+(x-center.x)*scale,CENTER+(z-center.z)*scale];
 const minX=center.x-range,maxX=center.x+range,minZ=center.z-range,maxZ=center.z+range;
 const local=[],major=[],footpaths=[];
 for(const {a,b,w,walk,tunnel} of roads){
  if((walk&&!includeFootpaths)||tunnel||Math.min(a[0],b[0])>maxX||Math.max(a[0],b[0])<minX||Math.min(a[1],b[1])>maxZ||Math.max(a[1],b[1])<minZ)continue;
  const [x1,y1]=xy(a),[x2,y2]=xy(b);
  const path='M'+x1.toFixed(2)+' '+y1.toFixed(2)+'L'+x2.toFixed(2)+' '+y2.toFixed(2);
  (walk?footpaths:w>=10?major:local).push(path);
 }
 const streets={local:local.join(' '),major:major.join(' ')};
 return includeFootpaths?{...streets,footpaths:footpaths.join(' ')}:streets;
}
// Roads stay cached at the original scale. Slide the virtual camera off
// the touchdown point as the ring tightens and magnify the last streets.
export function royaleMapFrame(zone,player){
 const anchorX=zone.anchorX??zone.x,anchorZ=zone.anchorZ??zone.z;
 const blend=Math.max(0,Math.min(1,(115-zone.radius)/40));
 const cx=(zone.x-anchorX)*blend,cz=(zone.z-anchorZ)*blend;
 // Zoom back out when the ring moves away from the player. Within the
 // street cache, keep the real return distance visible instead of pinning
 // the player to the rim. Never zoom beyond the cached touchdown view.
 const extent=player?Math.max(Math.abs(player.x-anchorX-cx),Math.abs(player.z-anchorZ-cz)):0;
 const zoom=Math.max(1,Math.min(9,115/Math.max(zone.radius,1),51/(Math.max(1,extent)*SCALE)));
 const travel=RANGE*(1-1/zoom);
 const x=anchorX+Math.max(-travel,Math.min(travel,cx));
 const z=anchorZ+Math.max(-travel,Math.min(travel,cz));
 return {x,z,zoom,roadX:CENTER-(CENTER+(x-anchorX)*SCALE)*zoom,roadY:CENTER-(CENTER+(z-anchorZ)*SCALE)*zoom};
}
export function projectRoyaleMiniMap(player,zone,frame){
 const dx=player.x-zone.x,dz=player.z-zone.z,d=Math.hypot(dx,dz);
 const mapCenter=frame??{x:zone.anchorX??zone.x,z:zone.anchorZ??zone.z},scale=SCALE*(frame?.zoom??1);
 const x=CENTER+(player.x-mapCenter.x)*scale,y=CENTER+(player.z-mapCenter.z)*scale;
 const ringX=CENTER+(zone.x-mapCenter.x)*scale,ringY=CENTER+(zone.z-mapCenter.z)*scale;
 const edgeLimit=SIZE/2-7;
 const fit=Math.min(1,edgeLimit/Math.max(1,Math.abs(x-CENTER),Math.abs(y-CENTER)));
 return {x:CENTER+(x-CENTER)*fit,y:CENTER+(y-CENTER)*fit,heading:-player.heading*180/Math.PI,
  radius:zone.radius*scale,ringX,ringY,outside:d>zone.radius,offMap:fit<1};
}

// Two positions can clip to the same edge pixel while the players are on
// different streets. Establish proximity in the world before applying zoom.
// The small offset badges indicate direction, never a substitute map position.
export function projectDuoMarker(player,playerY,ally,zone,frame,marker){
 if(!ally||!(ally.health>0)||!Number.isFinite(ally.x)||!Number.isFinite(ally.z)||
    ally.y!=null&&!Number.isFinite(ally.y))return null;
 const point=projectRoyaleMiniMap({x:ally.x,z:ally.z,heading:0},zone,frame);
 const dx=ally.x-player.x,dz=ally.z-player.z;
 const distance=Math.hypot(dx,dz),pixels=Math.hypot(point.x-marker.x,point.y-marker.y);
 const level=ally.y-playerY;
 const angle=Math.atan2(dx,-dz)*180/Math.PI;
 if(pixels>=9)return {x:point.x,y:point.y,kind:point.offMap?'bearing':'dot',angle};
 if(distance<=7){
  if(Math.abs(level)>=1.2){
   const y=marker.y>18?marker.y-12:marker.y+12;
   return {x:marker.x,y,kind:level>0?'above':'below',angle:level>0?0:180};
  }
  return {x:marker.x,y:marker.y,kind:'near',angle:0};
 }
 // Keep a bearing visible even when looking straight out from a map corner.
 const x=marker.x+12*dx/distance,y=marker.y+12*dz/distance;
 if(x>=6&&x<=114&&y>=6&&y<=114)return {x,y,kind:'bearing',angle};
 return {x:marker.x+(marker.x>60?-12:12),y:marker.y,kind:'bearing',angle};
}

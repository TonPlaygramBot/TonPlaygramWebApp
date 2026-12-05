// Authored upper mass over the licensed OSM podium; visual estimate only.
const HOST='1227869699';
export const GORENJE_UPPER_ID='98227869699';
export const PETRO_GAP_UPPER_ID='98227869700';
function clip(ring,axis,limit,direction){
 const out=[],inside=p=>direction*(p[axis]-limit)>=0;
 for(let i=0;i<ring.length;i++){
  const a=ring[i],b=ring[(i+1)%ring.length],ina=inside(a),inb=inside(b);
  if(ina)out.push(a);
  if(ina!==inb){
   const t=(limit-a[axis])/(b[axis]-a[axis]);
   const p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
   p[axis]=limit;out.push(p);
  }
 }
 return out;
}
export function petroGorenjeUpperParts(buildings){
 const host=buildings.find(b=>String(b.id)===HOST);
 if(host?.tags?.building!=='apartments'||host.p?.length!==20||host.h!==3.2)return [];
 // Preserve the existing Gorenje/Adex part byte-for-byte, including its outline.
 const p=clip(clip(host.p,0,988.5,1),1,210.5,-1);
 if(p.length<4)return [];
 const east={id:GORENJE_UPPER_ID,p,h:28.8,minHeight:host.h,minY:host.h,
  visualLevels:9,visualMinLevel:1,neighbourhood:true,part:true,
  name:'Petro Nini · Gorenje upper apartments',special:'',tags:{building:'apartments','roof:shape':'flat'},
  sourceBuildingId:HOST,source:host.source,
  visualHeightSource:'https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDj4YOvxgE&heading=175&pitch=23',
  heightBasis:'Street imagery identifies the apartments above Gorenje. Nine storeys including the plinth follow the local brief. The 28.8 m height and setback are visual estimates, not surveyed.'};
 // Separate western tower above its existing podium, beside source footway
 // 1227869698. Clip from the ODbL host, not from imagery. The authored setback
 // keeps the rear low portion and stays clear of both the lane and east part.
 const west=clip(clip(host.p,0,987.8,-1),1,219,-1);
 if(west.length<4)return [east];
 return [east,{...east,id:PETRO_GAP_UPPER_ID,p:west,
  name:'Petro Nini · Vjosa passage upper apartments',
  visualHeightSource:'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=41.3257179,19.8302156&heading=183&pitch=36',
  heightBasis:'Public panorama shows a distinct apartment tower over the western podium east of the Vjosa pedestrian gap. Nine game storeys including the podium follow the local brief; the 28.8 m height and upper setback are visual estimates.'}];
}

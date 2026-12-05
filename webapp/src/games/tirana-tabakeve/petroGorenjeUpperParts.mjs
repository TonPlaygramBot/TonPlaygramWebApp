// Authored upper mass over the licensed OSM podium; visual estimate only.
const HOST='1227869699';
export const GORENJE_UPPER_ID='98227869699';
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
 // Retain the original low western wing and rear corner; the new part starts
 // above the podium and covers Gorenje/Adex only. Outline is an art estimate.
 const p=clip(clip(host.p,0,988.5,1),1,210.5,-1);
 if(p.length<4)return [];
 return [{id:GORENJE_UPPER_ID,p,h:28.8,minHeight:host.h,minY:host.h,
  visualLevels:9,visualMinLevel:1,neighbourhood:true,part:true,
  name:'Petro Nini · Gorenje upper apartments',special:'',tags:{building:'apartments','roof:shape':'flat'},
  sourceBuildingId:HOST,source:host.source,
  visualHeightSource:'https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDj4YOvxgE&heading=175&pitch=23',
  heightBasis:'Street imagery identifies the apartments above Gorenje. Nine storeys including the plinth follow the local brief. The 28.8 m height and setback are visual estimates, not surveyed.'}];
}

export const TRADE_SIGN_LIMIT=Object.freeze({near:12,battery:5,range:105,batteryRange:65});
/** Respect existing shopfront placement and leave bespoke architecture alone. */
export function tradeSignFor(site,face){
 if(!face||face.yaw!==0||site.facadeEntrance||site.visualStyle||site.placementMatch==='estimated-adjacent-footprint'||!site.buildingId||!Number.isFinite(site.width)||site.width<2.1)return null;
 const type=site.shop||site.category||site.kind;
 const barber=type==='barber'||(type==='hairdresser'&&/\b(?:barber(?:shop)?|berber(?:i)?|men['’]s lab)\b/i.test(site.name||''));
 const kind=barber?'Barber':type==='pharmacy'&&!/distributor|depo/i.test(site.name||'')?'Pharmacy':null;
 if(!kind)return null;
 return {kind,x:site.width*.5-.25,y:Math.min(2.42,face.p[1]-.93),z:site.shallowMount?.125:.19,depth:site.shallowMount?.62:1};
}
const QUALIFIERS=Object.freeze([
 [/^le[ -]?bon(?: (?:bakery|pastry|pasticeri|cafe|patisserie|tirana|parfe|sugar|\d+))?$/i,'#514034','#fff0d2','FURRË & PASTIÇERI'],
 [/^caffeine(?: (?:coffee|cafe|\d+))?$/i,'#292c2b','#fff0ca','KAFE'],
 [/^(?:kafe |cafe |bar kafe )?flora$/i,'#3b4d3a','#fff1d3','KAFE'],
]);
/** Original wordmarks only. Existing packaged brand artwork keeps priority. */
export function localFoodSign(site,face){
 if(site.visualStyle||site.facadeEntrance||!face?.text||face.caption)return null;
 const type=site.shop||site.category||site.kind;
 if(!['cafe','coffee','bar','bakery','pastry','confectionery','restaurant','fast_food'].includes(type))return null;
 const name=face.text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ');
 const brand=QUALIFIERS.find(([re])=>re.test(name));
 const style=brand?brand.slice(1):type==='fast_food'?['#5c2d21','#ffe7b6','FAST FOOD']:null;
 return style?{bg:style[0],fg:style[1],caption:style[2],frontage:true}:null;
}

/** Original sign at the publicly mapped, heritage-listed Kafe Flora block.
 * OSM's tenant point is on the plaza; the face is an estimated game mount,
 * not a survey of the current storefront or an exact historical logo. */
export function floraWallSign(world){
 const building=world.buildings.find(b=>String(b.id)==='478329155');
 const a=building?.p.find(([x,z])=>x===-366.83&&z===-242.08);
 const b=building?.p.find(([x,z])=>x===-359.89&&z===-251.81);
 if(!a||!b)return null;
 const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
 const outward={x:-dz/length,z:dx/length};
 return {id:'named-wall-sign:flora',x:(a[0]+b[0])/2+outward.x*.13,z:(a[1]+b[1])/2+outward.z*.13,
  yaw:Math.atan2(outward.x,outward.z),type:'named-wall-sign',parts:[{shape:'box',color:0x293728,p:[0,2.94,0],s:[2.82,.49,.07]}],
  signs:[{text:'Kafe Flora',p:[0,2.94,.037],s:[2.73,.40,1],bg:'#3b4d3a',fg:'#fff1d3',yaw:0,caption:'KAFE',frontage:true,plain:true}]};
}

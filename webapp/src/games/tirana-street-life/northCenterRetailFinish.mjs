// North-center streets only. These are original game signs, not retailer
// artwork or claims about existing fascia geometry. OSM supplies tenant/host
// matching; public merchant sources corroborate identity and street only.
export const NORTH_CENTER_RETAIL_FINISH = Object.freeze([
  Object.freeze({id:'node/4437922190',host:'406072145',name:'Mulliri Vjeter',label:'Mulliri i Vjetër',street:'Rruga e Kavajës',shop:'cafe',
    bg:'#3b241c',fg:'#fff0ce',trim:0xb89359,secondary:0x291d1a,source:'https://mullirivjeter.al/en/coffee-shops/'}),
  Object.freeze({id:'node/6841226808',host:'405763963',name:'Sophie',label:'Sophie',street:'Rruga e Kavajës',shop:'cafe',
    bg:'#ddd3bb',fg:'#293d30',trim:0x77684d,secondary:0x344333,source:'https://www.sophiecaffe.com/kontakt/'}),
  Object.freeze({id:'node/2609894078',host:'318665798',name:'Mon Cheri',label:'Mon Chéri',street:'Rruga e Durrësit',shop:'cafe',
    bg:'#302923',fg:'#f3dcb9',trim:0xb98d56,secondary:0x4b3a2d,source:'https://www.visit-tirana.com/sq/locations/mon-cheri-kafeja-popullore-ne-tirane/'})
]);
const byId = new Map(NORTH_CENTER_RETAIL_FINISH.map(s=>[s.id,s]));
const inZone=(x,z)=>Number.isFinite(x)&&Number.isFinite(z)&&x>=-1400&&x<700&&z<400;

/** Only restyle the existing visible fascia on corroborated mapped cafés.
 * Never bypass mount filtering, add building access, or project onto the road.
 * Returns a new model if applied, leaves unrelated signs (e.g. projecting boards) unchanged.
 */
export function applyNorthCenterRetailFinish(site,model) {
  const s=byId.get(site?.id);
  const w=site?.width;
  if(!s||s.host!==String(site.buildingId)||s.name!==site.name||s.street!==site.street||site.kind!==s.shop||
     !inZone(site.x,site.z)||!(w>=3.1&&w<=8)||site.shallowMount||site.facadeEntrance||site.visualStyle||
     !Array.isArray(model?.parts)||!Array.isArray(model?.signs))return model;
  // Legacy fascia is an inset box with a single forward panel. A redesigned
  // model is intentionally ignored instead of getting duplicate signage.
  const match=(part)=>part.shape==='box'&&Math.abs(part.p[0])<.001&&Math.abs(part.p[1]-3.21)<.001&&Math.abs(part.p[2]-.11)<.001&&Math.abs(part.s[0]-w-.05)<.001&&Math.abs(part.s[1]-.48)<.001&&Math.abs(part.s[2]-.20)<.001;
  const signMatch=face=>face.text===s.name&&face.p?.[0]===0&&Math.abs(face.p?.[1]-3.21)<.001&&Math.abs(face.p?.[2]-.218)<.001;
  if(model.parts.filter(match).length!==1||model.signs.filter(signMatch).length!==1)return model;
  const ring=[-.202,.202].map((offset,i)=>({shape:'box',color:i?s.trim:s.secondary,
    p:[0,3.21+offset,.2105],s:[w-.08,.034,.003]}));
  const parts=model.parts.map(p=>match(p)?{...p,color:parseInt(s.bg.slice(1),16)}:p).concat(ring);
  const signs=model.signs.map(f=>signMatch(f)?{...f,text:s.label,bg:s.bg,fg:s.fg,plain:true,
    s:[Math.min(f.s[0],w-.32),Math.min(f.s[1],.31),f.s[2]]}:f);
  return {...model,parts,signs};
}

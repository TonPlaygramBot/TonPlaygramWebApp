// Hotel identity cross-checked at https://hotelpikloti.com/contact/ and from
// the public Dec 2023 photograph. Approximate authored mass, not surveyed.
export const PIK_LOTI_ID='1227872007';
export const PIK_LOTI_UPPER_ID='review:1227872007:street-wing';
export const PIK_LOTI_PHOTO='https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDjjv7eIg&heading=356&pitch=21';
const A=[754.15,227.30],B=[764.78,227.40],C=[764.91,214.94],D=[754.27,214.84];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const equal=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.15;
export function pikLotiVolume(buildings){
 const host=buildings.find(b=>String(b.id)===PIK_LOTI_ID);
 if(!host||host.h!==3.2||!host.neighbourhood||host.p.length!==4||
     ![A,B,C,D].every(p=>host.p.some(v=>equal(v,p))))return null;
 // Preserve mapped shell at ground level. The narrow glazed tower does not
 // take up the entire low mapped frontage; no geometry taken from imagery.
 const coords=[mix(A,B,.04),mix(A,B,.735),mix(D,C,.735),mix(D,C,.04)],p=[coords[0],coords[1],mix(coords[1],coords[2],.91),mix(coords[0],coords[3],.91)];
 return {id:PIK_LOTI_UPPER_ID,sourceId:PIK_LOTI_ID,name:'Hotel Pik Loti',p,h:12.38,minHeight:3.2,part:true,neighbourhood:true,holes:[],polygons:null,tags:{building:'hotel'},source:host.source,visualHeightSource:PIK_LOTI_PHOTO,heightBasis:'Three glazed tiers over entry; 12.38 m eaves visually estimated, not surveyed'};
}
export function pikLotiUpperParts(buildings){
 if(buildings.some(b=>b.id===PIK_LOTI_UPPER_ID))return [];
 const volume=pikLotiVolume(buildings);return volume?[volume]:[];
}

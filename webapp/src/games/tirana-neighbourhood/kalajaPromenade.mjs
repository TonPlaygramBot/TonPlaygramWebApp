/** The retained ODbL way 458859558 (and spur 742358126) has surface=paving_stones
 * and highway=pedestrian. A precise endpoint fallback is needed because the
 * sole visible WORLD records are older, metadata-light copies of these ways.
 * Sources: docs/tirana-kalaja-promenade.md. World coordinates are unchanged. */
export const KALAJA_PAVING_ID=18;
const main=[
 [25.53,173.33],[33.53,171.56],[44.68,168.89],[89.61,159.51],[154.66,145.78],
 [186.7,138.64],[188.36,137.99],[262.47,108.92],[269.33,106.22],[274.75,104.16],
 [344.04,78.1],[347.21,76.91],[363.41,71.39],[373.78,67.86],[379.36,65.96],
 [382.84,65.14],[385.94,64.43],
];
const key=(a,b)=>[a.join(','),b.join(',')].sort().join('|');
const segments=new Map(main.slice(1).map((b,i)=>[key(main[i],b),'458859558']));
segments.set(key([274.75,104.16],[272.09,89.55]),'742358126');
const cleanKalajaName=name=>typeof name==='string'?name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' '):'';
export function isKalajaPromenade(road){
 if(!road?.walk||road.bridge||road.tunnel||!road.a||!road.b)return false;
 if(road.a[0]<25||road.a[0]>386||road.a[1]<64||road.a[1]>174||
    road.b[0]<25||road.b[0]>386||road.b[1]<64||road.b[1]>174)return false;
 const name=cleanKalajaName(road.name);
 if(name!=='shetitorja murat toptani'&&name!=='rruga murat toptani')return false;
 const way=segments.get(key(road.a,road.b));
 if(!way||(road.way!=null&&String(road.way)!==way))return false;
 return !road.tags?.surface||road.tags.surface==='paving_stones';
}

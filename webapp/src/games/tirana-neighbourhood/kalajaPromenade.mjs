/** The retained ODbL ways below have surface=paving_stones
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
const segments=new Map();
function register(way,points,name){
 for(let i=1;i<points.length;i++)segments.set(key(points[i-1],points[i]),{way,name});
}
register('458859558',main,'shetitorja murat toptani');
register('742358126',[[274.75,104.16],[272.09,89.55]],'rruga murat toptani');
// © OpenStreetMap contributors, ODbL. Keep the castle walk and the
// unnamed pedestrian continuation separate from the nearby car streets.
register('685126660',[
 [269.33,106.22],[271.96,112.69],[275.59,113.76],[281.52,111.71],[283.07,114.83],
 [290.07,129.36],[296.54,135.03],[299.65,140.2],[297.03,149.06],[299.51,159.76],
 [303.12,170.85],[309.16,182.44],[316.04,188.69],[321.91,194.22],[323.38,200.65],
 [322.71,206.2],[322.09,212.97],
],'kalaja e tiranes');
register('735901346',[
 [322.09,212.97],[324.58,220.86],[333.27,245.42],
],'kalaja e tiranes');
register('232051787',[
 [385.94,64.43],[391.36,64.15],[391.8,64.13],[394.47,63.99],[402.9,64.89],
 [412.99,67.26],[422.88,71.49],[424.61,72.46],[434.72,78.17],[436.34,79.08],
 [446.1,85.46],[447.63,86.46],[454.04,91.61],[457.52,94.4],[462.63,99.05],
 [464.62,100.87],[469.35,106.0],[472.81,109.74],[476.52,113.74],[482.11,119.76],
 [486.68,126.21],
],'');
const cleanKalajaName=name=>typeof name==='string'?name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' '):'';
export function isKalajaPromenade(road){
 if(!road?.walk||road.bridge||road.tunnel||!road.a||!road.b)return false;
 if(road.a[0]<25||road.a[0]>487||road.a[1]<63||road.a[1]>246||
    road.b[0]<25||road.b[0]>487||road.b[1]<63||road.b[1]>246)return false;
 const match=segments.get(key(road.a,road.b));
 if(!match||match.name!==cleanKalajaName(road.name))return false;
 if(road.way!=null&&String(road.way)!==match.way)return false;
 const surface=road.tags?.surface??road.surface,highway=road.tags?.highway??road.highway;
 return !road.cycle&&(!surface||surface==='paving_stones')&&(!highway||highway==='pedestrian');
}

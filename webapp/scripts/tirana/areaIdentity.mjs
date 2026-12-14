// The order of OSM inner rings, winding direction and initial vertex may
// change between assemblers. Never compare unordered bags of coordinates.
function key(ring){
 const vs=ring.map(p=>p.join(','));
 let min=0;
 for(let i=1;i<vs.length;i++)if(vs[i]<vs[min])min=i;
 const reordered=[...vs.slice(min),...vs.slice(0,min)];
 const a=reordered.join(';'),b=[reordered[0],...reordered.slice(1).reverse()].join(';');
 return a<b?a:b;
}
export const shape=([outer,...holes])=>[key(outer),...holes.map(key).sort()].join('|');
export const rings=b=>[b.p,...b.holes??[]];

// The PBF exporter rounds projected coordinates to centimetres. Only compare
// at this precision after testing full equality. Never round the world model.
export function compareArea(polygon,b){
 const source=shape(polygon);
 if(source===shape(rings(b)))return 'exact';
 const cm=rings(b).map(ring=>ring.map(p=>p.map(n=>Math.round(n*100)/100)));
 return source===shape(cm)?'precision':'changed';
}

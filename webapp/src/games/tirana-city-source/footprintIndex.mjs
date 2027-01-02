/** Conservative broad phase: footprints are indexed in every touched cell.
 * The caller retains its exact polygon/hole test after candidate selection.
 */
export function footprintIndex(buildings,size=80,padding=0){
 const columns=new Map();
 for(const building of buildings){
  const p=building.p;if(!p?.length)continue;
  // Compute extrema once. Large footprints may span several rows and columns.
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(let i=0;i<p.length;i++){
   const x=p[i][0],z=p[i][1];
   left=Math.min(left,x);right=Math.max(right,x);
   top=Math.min(top,z);bottom=Math.max(bottom,z);
  }
  const x0=Math.floor((left-padding)/size),x1=Math.floor((right+padding)/size);
  const z0=Math.floor((top-padding)/size),z1=Math.floor((bottom+padding)/size);
  for(let x=x0;x<=x1;x++){
   let column=columns.get(x);
   if(!column)columns.set(x,column=new Map());
   for(let z=z0;z<=z1;z++){
    const cell=column.get(z);
    if(cell)cell.push(building);
    else column.set(z,[building]);
   }
  }
 }
 return (x,z)=>columns.get(Math.floor(x/size))?.get(Math.floor(z/size))??[];
}

// Roadside clearance and reflected skylines read the same immutable city
// footprints. Preserve the original clearance grid and its 2 m bounds pad.
// A different map gets its own index. No city is imported by this module.
const streetGrids=new WeakMap();
export const STREET_CELL=80;
export function streetBuildingGrid(buildings){
 let query=streetGrids.get(buildings);
 if(!query){
  query=footprintIndex(buildings,STREET_CELL,2);
  streetGrids.set(buildings,query);
 }
 return query;
}

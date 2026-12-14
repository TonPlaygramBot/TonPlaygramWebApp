const CELL = 512;
const cell = n => Math.floor(n / CELL);
const overlap = (a, b) => a.minX <= b.maxX && a.minZ <= b.maxZ && a.maxX >= b.minX && a.maxZ >= b.minZ;
export function mapCellWindow({x,z,w,h}) {
  // The margin covers stroke and protects against flicker when panning.
  return [cell(x-12),cell(z-12),cell(x+w+12),cell(z+h+12)];
}
export function featureBounds(points) {
  const box={minX:Infinity,minZ:Infinity,maxX:-Infinity,maxZ:-Infinity};
  for (const [x,z] of points) if(Number.isFinite(x)&&Number.isFinite(z)){
    box.minX=Math.min(box.minX,x);box.minZ=Math.min(box.minZ,z);
    box.maxX=Math.max(box.maxX,x);box.maxZ=Math.max(box.maxZ,z);
  }
  return Number.isFinite(box.minX)?box:null;
}
// Only filters presentation; full path rings and topology stay unchanged.
export function createMapGeometryIndex(items,boundsFor) {
  const grid=new Map(), long=[];
  items.forEach((item,id)=>{
    const bounds=boundsFor(item); if(!bounds)return;
    const x0=cell(bounds.minX), x1=cell(bounds.maxX), z0=cell(bounds.minZ),z1=cell(bounds.maxZ);
    const entry={item,id,bounds};
    if((x1-x0+1)*(z1-z0+1)>32){long.push(entry);return;}
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
      const key=x+','+z;const bucket=grid.get(key)??[];
      if(!grid.has(key))grid.set(key,bucket);
      bucket.push(entry);
    }
  });
  return function query([x0,z0,x1,z1]){
    const result=new Map();
    const bounds={minX:x0*CELL,minZ:z0*CELL,maxX:(x1+1)*CELL,maxZ:(z1+1)*CELL};
    for(const entry of long)if(overlap(entry.bounds,bounds))result.set(entry.id,entry.item);
    if((x1-x0+1)*(z1-z0+1)>grid.size*2){
      for(const bucket of grid.values())for(const entry of bucket)if(overlap(entry.bounds,bounds))result.set(entry.id,entry.item);
    }else{
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)for(const entry of grid.get(x+','+z)??[])result.set(entry.id,entry.item);
    }
    return [...result].sort((a,b)=>a[0]-b[0]).map(([,item])=>item);
  };
}

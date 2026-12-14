import type {BufferGeometry} from 'three';

// The market kit has a left display pane (-1.745 to .305) and a glazed
// door on the right (.455 to 1.625). Its four detached trays originally
// spanned both. Move the wood and the goods together before instancing.
// Extending each closed box down to the base needs no extra triangles.
export function fitMarketCounter(geometry:BufferGeometry,material:string){
  const timber=material==='Timber slats';
  if(!timber&&material!=='Grand pale green bands'&&material!=='Warm limestone trim')return;
  const points=geometry.getAttribute('position');
  for(let i=0;i<points.count;i++){
    const y=points.getY(i),z=points.getZ(i);
    // All of the goods are beyond the fascia and the limestone threshold.
    if(!timber&&z<.5)continue;
    const height=timber&&y<.4?0:y+(timber ? .32 : .31);
    points.setXYZ(i,-.72+points.getX(i)*.49,height,z*.5);
  }
  points.needsUpdate=true;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
}

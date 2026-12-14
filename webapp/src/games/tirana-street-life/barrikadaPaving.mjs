import {SHOP_SHOULDERS,SHOP_LANDINGS,SHOP_PAVING} from './shopPavingData.mjs';
import {BARRIKADA} from './barrikadaData.mjs';

// One owner for every shop threshold. Keep the road-facing pavement infill
// out of existing slabs, including the unpaved interior rings for trees.
export const shopPavingRows=[...BARRIKADA,...SHOP_PAVING,...SHOP_LANDINGS,...SHOP_SHOULDERS];

export function shopPavingMasks(rows=shopPavingRows){
 const polygons=[];
 for(const [x,z,,,,,parts] of rows){
  for(const [xy,holes] of parts){
   const rings=[];
   let ring=[];
   for(let i=0,j=0;i<xy.length;i+=2){
    if(i===holes[j]*2){rings.push(ring);ring=[];j++;}
    ring.push([x+xy[i]/1000,z+xy[i+1]/1000]);
   }
   rings.push(ring);
   polygons.push(rings);
  }
 }
 return polygons;
}

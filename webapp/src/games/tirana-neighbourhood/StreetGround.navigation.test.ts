import {expect,it} from 'vitest';
import {UrbanRoadCells} from './UrbanRoadCells';
import {pavingCell} from '../tirana-environment/roadSurfaceRegistry';

it('keeps the audited finish on the clipped sidewalk and renders unpaved footpaths without the slab pattern',()=>{
 const layer=new UrbanRoadCells(false);
 try{
  // Each query checks vertices of an actual clipped donor, not just the
  // presence of the same material somewhere in a 240-metre neighbourhood.
  for(const [key,way,finish,grain] of [
    ['-5:-3','173430970',32+28,null],
    ['-5:1','173691260',32+19,null],
    ['4:-4','725443508',32+28,null],
    ['4:-4','725443508',29,null],
    ['2:7','442380839',20,0],
    ['3:5','839643450',20,254]
  ] as const){
   const cell=layer['cells'].get(key)!;
   if(!cell.paving){
    layer['visible'].add(cell);
    [...layer['buildRoad'](cell)];
    [...layer['buildPaving'](cell)];
   }
   const donor=new Set<string>();
   const id=(x:number,z:number)=>Math.fround(x)+','+Math.fround(z);
   for(const item of pavingCell(cell,layer['bends'])){
    if(item?.r.way!==way||item.raised!==(finish>=32))continue;
    for(const [x,z] of item.polygon[0])donor.add(id(x,z));
   }
   const geometry=cell.paving!.geometry;
   const codes=geometry.getAttribute('corridorMaterial'),pos=geometry.getAttribute('position');
   let matches=0;
   for(let i=0;i<codes.count;i++){
    if(codes.getX(i)===finish&&(grain===null||codes.getY(i)===grain)&&
       donor.has(id(pos.getX(i),pos.getZ(i))))matches++;
   }
   expect(matches,way+' / '+finish).toBeGreaterThan(0);
  }
 }finally{layer.dispose();}
},90000);

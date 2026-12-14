import {expect,it} from 'vitest';
import {UrbanRoadCells} from '../tirana-neighbourhood/UrbanRoadCells';

it('preserves the outer sidewalk and planted median through clipping and batching',()=>{
 const layer=new UrbanRoadCells(false);
 try{
  for(const key of ['5:0','5:5','5:6']){
   const cell=layer['cells'].get(key)!;
   layer['visible'].add(cell);
   [...layer['buildRoad'](cell)];
   [...layer['buildPaving'](cell)];
   const geometry=cell.paving!.geometry;
   const codes=geometry.getAttribute('corridorMaterial');
   let pavers=0,grass=0,sidewalk=0;
   for(let i=0;i<codes.count;i++){
    const code=codes.getX(i);
    if(code>=32&&code<64)sidewalk++;
    if(code===32+28)pavers++;
    if(code===29&&codes.getY(i)===255)grass++;
   }
   expect(sidewalk).toBeGreaterThan(0);
   if(key==='5:0'){
    expect(pavers).toBeGreaterThan(0);
    expect(grass).toBe(0);
   }else expect(grass).toBeGreaterThan(0);
  }
 }finally{layer.dispose();}
},60000);

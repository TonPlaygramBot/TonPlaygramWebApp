// @vitest-environment node
import {expect,it} from 'vitest';
import {inside} from '../tirana-city-completion/placementCore.mjs';
import {splitRoadCells,staticRoadBends,type Polygon} from '../tirana-environment/roadSurfaceCore.mjs';
import {pavingCell} from '../tirana-environment/roadSurfaceRegistry';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {BENCH_INPUT,BENCHES} from './benchSites.mjs';
import {BENCH_WIDTH} from './BenchKits';

it('all four contacts of every shifted seat remain supported after real street, building and river cuts',()=>{
  const bends=staticRoadBends(WORLD.roads),cells=splitRoadCells(WORLD.roads,240,bends);
  const unsupported:number[]=[];
  for(const [i,seat] of BENCHES.entries()){
    if(seat===BENCH_INPUT[i])continue;
    const [id,x,z,yaw,width,style]=seat;
    const c=Math.cos(yaw),s=Math.sin(yaw),stone=style===2||style===3;
    const half=(stone ? .69 : .615)*width/100/BENCH_WIDTH;
    const depth=stone ? .2 : style===1 ? .12 : .185;
    const points=[];
    for(const dx of [-half,half])for(const dz of [-depth,depth]){
      points.push([x+dx*c+dz*s,z-dx*s+dz*c]);
    }
    // Keep the full masks and donor order, clipping the output to the
    // seat's immediate neighbourhood so this stays cheap across the city.
    const roads=cells.get(Math.floor(x/240)+':'+Math.floor(z/240))!.roads;
    const patches:Polygon[]=[];
    for(const item of pavingCell({roads,bounds:[x-2,z-2,x+2,z+2]},bends)){
      if(item)patches.push(item.polygon);
    }
    if(points.some(([u,v])=>!patches.some(([outer,...holes])=>inside(u,v,outer,holes))))unsupported.push(id);
  }
  expect(unsupported).toEqual([]);
},90000);

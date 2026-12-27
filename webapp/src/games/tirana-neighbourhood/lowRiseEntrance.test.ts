import * as T from 'three';
import {expect,test} from 'vitest';
import {facadeModules} from '../tirana-city-completion/facadeCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {buildingDetails} from '../tirana-regional-detail/layout';
import {appendBuildingShell} from './buildingShell';
import {MappedBuildingCells} from './MappedBuildingCells';
import {lowRiseFinish,lowRiseFront} from './lowRiseFacade';
import {windowRows} from './buildingAppearance';
import {NEIGHBOURHOOD} from './data.mjs';

test('packed wall, streamed glass and recessed regional frames clear the same door in both windings',()=>{
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([],wall,glass,true,false,true);
 const surveyed=['822633796','1210711120','398662864','318664715','928993254']
   .map(id=>NEIGHBOURHOOD.buildings.find(h=>String(h.id)===id)!);
 const fixtures=[5.2,6.6,7.9,8.35,10,14,16,20,25,40,112].flatMap(width=>{
   const p=[[0,0],[width,0],[width,5],[0,5]];
   return [p,[...p].reverse()].map(p=>({id:'front',neighbourhood:true,p,h:3.2,tags:{building:'residential'}}));
 });
 try{
  for(const b of [...surveyed,...fixtures]){
   const door=facadeModules(b,{allowEstimatedHeight:true}).find(m=>m.model==='entrance_bay')!;
   const e=facadeEdges(b.p).find(e=>Math.hypot(e.x-door.x,e.z-door.z)<.001)!;
   const win:number[]=[],batch={indices:[],normals:[],uv:[]};
   appendBuildingShell(b,[],[],[],win,undefined,batch);
   const i=4*(b.p.length+4*b.p.indexOf(e.a));
   const lo=24*win[i]/65535,hi=24*win[i+4]/65535;
   const count=Math.round(lo+hi),pitch=e.length/(hi-lo);
   const width=pitch*(win[i+3]>>8)/255;
   const detail=cells.build([b],true,true);
   try{
    const g=(detail.children.find(c=>c.userData.windows) as T.Mesh).geometry;
    const pos=g.getAttribute('position'),normal=g.getAttribute('normal');
    const panes:number[]=[];
    for(let v=0;v<pos.count;v+=4){
      if(normal.getX(v)*e.nx+normal.getZ(v)*e.nz<.99999)continue;
      const x=(pos.getX(v)+pos.getX(v+2))/2-door.x,z=(pos.getZ(v)+pos.getZ(v+2))/2-door.z;
      if(Math.abs(x*e.nx+z*e.nz-.055)>.001)continue;
      const w=Math.hypot(pos.getX(v)-pos.getX(v+2),pos.getZ(v)-pos.getZ(v+2));
      const u=x*e.ux+z*e.uz;
      expect(Math.abs(u)-w/2).toBeGreaterThan(1.5);
      expect(Math.abs(u)+w/2).toBeLessThan(e.length/2);
      expect(Math.abs(w-width)).toBeLessThan(.025);
      panes.push(u);
    }
    expect(panes.length).toBe(count);
    expect(count%2).toBe(0);
    if(e.length>=6.6)expect(count).toBeGreaterThanOrEqual(2);
    for(const [j,u] of panes.entries())expect(Math.abs((j+.5-lo)*pitch-e.length/2-u)).toBeLessThan(.005);
    const frames=buildingDetails(b).filter(p=>p.model==='window'&&Math.cos(p.yaw-door.yaw)>.99999);
    expect(frames).toHaveLength(Math.min(count,6));
    for(const f of frames){
     const x=f.x-door.x,z=f.z-door.z;
     const u=x*e.ux+z*e.uz;
     expect(panes.some(v=>Math.abs(u-v)<.001)).toBe(true);
     expect(Math.abs(u)-.9*f.sx).toBeGreaterThan(1.5);
     const offset=x*e.nx+z*e.nz;
     expect(offset+.12).toBeLessThan(.055);
     expect(offset+.15).toBeGreaterThan(.055);
    }
   }finally{detail.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});}
  }
 }finally{cells.dispose();wall.dispose();glass.dispose();}
});

test('fitted, elevated, reviewed and nonresidential owners keep their original layout',()=>{
 const h={id:'front',neighbourhood:true,p:[[0,0],[14,0],[14,6],[0,6]],h:3.2,tags:{building:'apartments'}};
 const forHouse=(b:typeof h)=>lowRiseFront(b,lowRiseFinish(b,windowRows(b)));
 expect(forHouse(h)).toBeDefined();
 for(const patch of [{name:'authored'},{reviewedWall:0},{roofShape:'gabled'},{minHeight:1},{eastern:true},
   {h:6.4},{part:true},{tags:{building:'house'}},{tags:{building:'office'}},{tags:{...h.tags,shop:'yes'}}])
   expect(forHouse({...h,...patch})).toBeUndefined();
});

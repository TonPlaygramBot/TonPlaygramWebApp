// @vitest-environment node
import * as T from 'three';
import {afterEach,expect,it,vi} from 'vitest';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {UrbanRoadCells} from '../tirana-neighbourhood/UrbanRoadCells';
import {fixtureContact} from '../tirana-neighbourhood/raisedPaving';
import {NorthernTransitLayer} from './NorthernTransitLayer';
import {TRANSIT_SITES} from './transitSites';
import {finish} from './TransitFinish';

afterEach(()=>vi.unstubAllGlobals());

it('grounds all six curb-straddling posts and holds route signs still across tile loads',()=>{
  const road=new UrbanRoadCells(false);
  const ctx=new Proxy({},{get:()=>()=>{}});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  // Compare a fully supported post on Ndre Mjeda to the six whose centres
  // miss the raised pavement while one or more corners touch its edge.
  const raised=2875282887;
  const sites=[raised,5304648928,5329339863,5346991929,5358820978,9700361474,13994449448];
  let attached=false;
  const paving={raisedPavingAt:(x:number,z:number)=>attached?road.raisedPavingAt(x,z):undefined};
  for(const id of sites){
    const [,x,z,yaw,,,,,,,level]=TRANSIT_SITES.find(r=>r[0]===id)!;
    const transit=new NorthernTransitLayer((u,v)=>u!==x||v!==z,paving);
    const boxes=transit.group.getObjectByName('Frames, seats and posts') as T.InstancedMesh;
    const signs=transit.group.getObjectByName('Mapped stops and line references') as T.InstancedMesh;
    const tags=boxes.geometry.getAttribute('transitFinish');
    const ground=groundHeight(x,z);
    const matrix=new T.Matrix4();
    const snapshot=(tick:number)=>{
      transit.update(tick,{x,z});
      const index=Array.from({length:boxes.count},(_,i)=>i).find(i=>tags.getX(i)===finish.foot)!;
      expect(index).toBeDefined();
      boxes.getMatrixAt(index,matrix);
      const e=matrix.elements;
      expect(e[13]-e[5]/2).toBeLessThan(ground);
      const top=e[13]+e[5]/2-ground;
      const panels=[];
      for(let i=0;i<signs.count;i++){
        signs.getMatrixAt(i,matrix);
        panels.push(matrix.toArray());
      }
      expect(panels[0][13]-ground).toBeCloseTo(level+2.46,4);
      return {top,panels};
    };
    try{
      attached=false;
      const initial=snapshot(0);
      expect(initial.top).toBeCloseTo(level+.15,4);
      attached=true;
      let highest=-Infinity;
      for(const dx of [-.107,0,.107])for(const dz of [-.097,0,.097]){
        const u=x+Math.cos(yaw)*dx+Math.sin(yaw)*dz;
        const v=z-Math.sin(yaw)*dx+Math.cos(yaw)*dz;
        const cell=road['cells'].get(Math.floor(u/240)+':'+Math.floor(v/240))!;
        if(!cell.root){
          road['visible'].add(cell);
          [...road['buildRoad'](cell)];
          [...road['buildPaving'](cell)];
        }
        const contact=fixtureContact(road,u,v,ground+level);
        if(dx===0&&dz===0)expect(contact!==undefined).toBe(id===raised);
        if(contact!==undefined)highest=Math.max(highest,contact-ground);
      }
      expect(highest).toBeCloseTo(.23,4);
      const loaded=snapshot(1);
      expect(loaded.top).toBeCloseTo(highest+.15,4);
      expect(loaded.panels).toEqual(initial.panels);
      attached=false;
      expect(snapshot(2)).toEqual(initial);
    }finally{transit.dispose();}
  }
  road.dispose();
},120000);

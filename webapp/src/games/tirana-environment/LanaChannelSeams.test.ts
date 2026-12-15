import {expect,test} from 'vitest';
import * as T from 'three';
import {WATER_PATHS,bankGeometry,riverRing,WATER_LEVEL,BANK_WIDTH,BED_LEVEL} from './riverGeometry';
import {CHANNEL_LINER_RUN,offsetRiver,riverDisplayProfile,riverFlowOrigins} from './riverShapeCore.mjs';
import {flowSurface} from './RiverSurface';
import {TerrainGround} from './TerrainGround';
import {LANA_SOLO_WATER_LEVEL} from '../tiranastreets-november/lanaWatercraftLayout.mjs';

const pairs=[
  ['458895693','672838260'],['672838259','733080610'],['672838260','672838259'],
  ['672845660','467613337'],['672845669','458895693'],['672845670','672845669']
].map(ids=>ids.map(id=>WATER_PATHS.find(p=>p.id===id)!));

test('both water datums, all liner facets and both banks meet on the same six Lana cross-sections',()=>{
  const phase=riverFlowOrigins(WATER_PATHS);
  function compare(a:T.BufferGeometry,b:T.BufferGeometry,bands:number){
    const p=a.getAttribute('position'),q=b.getAttribute('position');
    for(let k=0;k<bands;k++)for(let j=0;j<2;j++){
      const u=(k+1)*p.count/bands-2+j,v=k*q.count/bands+j;
      expect([p.getX(u),p.getY(u),p.getZ(u)]).toEqual([q.getX(v),q.getY(v),q.getZ(v)]);
      for(const name of ['riverAxis','riverFlow']){
        if(!a.hasAttribute(name))continue;
        const x=a.getAttribute(name),y=b.getAttribute(name);
        expect([x.getX(u),x.getY(u)]).toEqual([y.getX(v),y.getY(v)]);
      }
    }
    a.dispose();b.dispose();
  }
  for(const [a,b] of pairs){
    for(const level of [WATER_LEVEL,LANA_SOLO_WATER_LEVEL]){
      const flow=(p:typeof a)=>flowSurface(p,level,BED_LEVEL,-1.6,phase.get(p.id)!);
      compare(flow(a),flow(b),1);
      for(const s of [-1,1]){
        const liner=(p:typeof a)=>bankGeometry(p,4*s,BED_LEVEL,(4+CHANNEL_LINER_RUN)*s,-1.6,level,phase.get(p.id),true);
        compare(liner(a),liner(b),5);
      }
    }
    for(const s of [-1,1]){
      const slope=(p:typeof a)=>bankGeometry(p,(4+CHANNEL_LINER_RUN)*s,-1.6,(4+BANK_WIDTH)*s,.025);
      compare(slope(a),slope(b),1);
    }
    const bed=riverRing(a,.2),next=riverRing(b,.2);
    expect(bed[a.line.length-1]).toEqual(next[0]);
    expect(bed[a.line.length]).toEqual(next.at(-1));
  }
});

test('the packed terrain leaves both halves of every joined profile open and stops at the original verge',()=>{
  const material=new T.MeshBasicMaterial(),ground=new TerrainGround(material);
  ground.updateMatrixWorld();
  const ray=new T.Raycaster();
  ray.ray.direction.set(0,-1,0);
  try{
    for(const [a,b] of pairs){
      const mid=a.line.at(-1)!;
      for(const s of [-1,1]){
        const outer=offsetRiver([a.line.at(-2)!,mid,b.line[1]],s)[1];
        const landAt=(d:number)=>{
          ray.ray.origin.set(mid[0]+(outer[0]-mid[0])*d,1,mid[1]+(outer[1]-mid[1])*d);
          return ray.intersectObject(ground,false).length>0;
        };
        for(let d=1;d<=10;d++)expect(landAt(d)).toBe(false);
        expect(landAt(a.width/2+BANK_WIDTH+.15)).toBe(true);
      }
    }
  }finally{ground.dispose();material.dispose();}
});

test('avoid inferred connections across gaps, forks, width changes or short folding banks',()=>{
  const way=(id:string,line:number[][],width=8)=>({id,line,width,lana:true});
  const first=way('a',[[0,0],[20,0]]),next=way('b',[[20,0],[40,4]]);
  const actual=riverDisplayProfile([next,first]);
  const joint=actual.offsetRiver(first.line,6.6).at(-1)!;
  expect(joint).toEqual(actual.offsetRiver(next.line,6.6)[0]);
  offsetRiver([[0,0],[20,0],[40,4]],6.6)[1].forEach((v,i)=>expect(joint[i]).toBeCloseTo(v,12));
  for(const paths of [[first,next,way('branch',[[20,0],[47,-7]])],[first,{...next,width:7}],
    [first,{...next,lana:false}],[first,way('gap',[[20.001,0],[40,4]])],[first,way('fold',[[20,0],[20.2,.1]])]]){
    const profile=riverDisplayProfile(paths);
    for(const p of paths)expect(profile.offsetRiver(p.line,6.6)).toEqual(offsetRiver(p.line,6.6));
  }
});

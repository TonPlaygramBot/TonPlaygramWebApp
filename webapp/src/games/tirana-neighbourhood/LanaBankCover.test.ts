import {expect,test} from 'vitest';
import * as T from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {neighbourhoodCover} from './lanaBankCover';

// Reproduce CityRelief's vertex displacement on the CPU, including the
// actual top face of the instanced bridge. Checking the original y alone
// misses long triangles that rise into view only after vertex projection.
test('both mapped banks stay below the timber bridge from rail to rail after terrain lift',()=>{
  const a=[-649.09,546.31],b=[-642.84,579.71];
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  const top=new T.BoxGeometry(3,.03,length)
    .rotateY(Math.atan2(dx,dz)).translate(a[0]+dx*.5,.155,a[1]+dz*.5);
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide});
  function lift(g:T.BufferGeometry){
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+cityAltitude(p.getX(i),p.getZ(i)));
    return new T.Mesh(g,mat);
  }
  const deck=lift(top),ray=new T.Raycaster();
  for(const id of ['way/248993243','way/248993239']){
    const bank=NEIGHBOURHOOD.polygonFeatures.find(f=>f.id===id);
    if(!bank)throw Error(id);
    const meshes=neighbourhoodCover(id,bank.p,bank.holes??[],.05).map(lift);
    let hits=0,minClearance=Infinity;
    for(let i=1;i<80;i++)for(const side of [-1.44,0,1.44]){
      const x=a[0]+dx*i/80+dz*side/length,z=a[1]+dz*i/80-dx*side/length;
      ray.set(new T.Vector3(x,150,z),new T.Vector3(0,-1,0));
      const hit=ray.intersectObjects(meshes)[0];
      if(!hit)continue;
      const surface=ray.intersectObject(deck)[0];
      minClearance=Math.min(minClearance,surface.point.y-hit.point.y);
      hits++;
    }
    console.log(id,{hits,minClearance,vertices:meshes.reduce((n,m)=>n+m.geometry.attributes.position.count,0)});
    expect(hits).toBeGreaterThan(10);
    expect(minClearance).toBeGreaterThan(.08);
    meshes.forEach(m=>m.geometry.dispose());
  }
  mat.dispose();top.dispose();
});

import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import games from '../webapp/src/config/gamesCatalog.js';
import {FestivalVenue} from '../webapp/src/games/seasonal-festival/FestivalVenue.mjs';
import {FESTIVAL} from '../webapp/src/games/seasonal-festival/festivalLayout.mjs';

test('original 17m festival tree remains inside the existing collision bed and uses finite solid branch geometry',()=>{
  const venue=new FestivalVenue(games,{labelFactory:null,openLobby:()=>{},returnToCity:()=>{}});
  try{
    const treeNames=new Set(['branch','pineBough','treeLamp','treeBauble','treeStar']);
    const tree=venue.group.children.filter(m=>m.isInstancedMesh&&treeNames.has(m.name.split(' ')[1].split('/')[0]));
    assert.equal(tree.length,7); // two inner leaf surfaces, boughs, lamps, two bauble materials, star
    const pos=new T.Vector3(),m=new T.Matrix4();let maxRadius=0,maxHeight=0,triangles=0,count=0;
    for(const o of tree){
      const g=o.geometry,p=g.attributes.position,n=g.attributes.normal;
      assert.ok(!o.material.map&&!o.material.transparent);assert.ok(n);
      for(let j=0;j<p.count;j++){assert.ok([p.getX(j),p.getY(j),p.getZ(j),n.getX(j),n.getY(j),n.getZ(j)].every(Number.isFinite));assert.ok(Math.hypot(n.getX(j),n.getY(j),n.getZ(j))>.5);}
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);count++;triangles+=(g.index?.count??p.count)/3;
        for(let j=0;j<p.count;j++){pos.fromBufferAttribute(p,j).applyMatrix4(m);maxRadius=Math.max(maxRadius,Math.hypot(pos.x,pos.z));maxHeight=Math.max(maxHeight,pos.y);assert.ok(pos.y>0);}
      }
    }
    assert.ok(maxRadius<FESTIVAL.treeRadius);assert.ok(maxHeight>=16.5&&maxHeight<=17.0);
    assert.ok(count>450&&count<800);assert.ok(triangles<25000);
    assert.equal(venue.layout.length,15);assert.equal(venue.pavilionRoots.length,15);
    assert.equal(venue.walkable(0,FESTIVAL.treeRadius+.1),false);
    assert.equal(venue.walkable(0,FESTIVAL.treeRadius+.5),true);
    assert.equal(venue.group.children.some(o=>o.isLight),false);
    const bough=tree.find(x=>x.name==='Festival pineBough/pine');
    assert.ok(bough.count>150&&bough.geometry.attributes.color.count===bough.geometry.attributes.position.count);
    assert.equal(bough.material.vertexColors,true);
  }finally{venue.dispose();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,MeshBasicMaterial,Raycaster,Vector3} from '../webapp/node_modules/three/build/three.module.js';
import {yardGateGeometry} from '../webapp/src/games/tirana-environment/yardGateArt.ts';

test('open yard gate ends stay inside the reserved strip and batch as one indexed geometry per LOD',()=>{
  for(const detail of [true,false]){
    const g=yardGateGeometry(detail);
    const {position,normal,color}=g.attributes;
    assert.deepEqual(g.boundingBox.min.toArray(),[-.5,0,-.5]);
    assert.deepEqual(g.boundingBox.max.toArray(),[.5,1,.5]);
    assert.ok(g.boundingSphere.radius>0);
    assert.equal(g.groups.length,0);
    assert.ok(g.index.count/3<=(detail?350:60));
    assert.equal(position.count,normal.count);
    assert.equal(position.count,color.count);
    assert.ok(color.array.every(c=>c>=0&&c<=1));
    const a=new Vector3(), b=new Vector3(), c=new Vector3();
    for(let i=0;i<g.index.count;i+=3){
      const j=g.index.getX(i);
      a.fromBufferAttribute(position,j);
      b.fromBufferAttribute(position,g.index.getX(i+1));
      c.fromBufferAttribute(position,g.index.getX(i+2));
      const area=b.sub(a).cross(c.sub(a));
      assert.ok(area.lengthSq()>1e-13);
      assert.ok(area.normalize().dot(a.fromBufferAttribute(normal,j))>.999);
    }
    g.dispose();
  }
});

test('garden and pavement faces retain an open grille, solid lower panel and a pier on the opening side',()=>{
  for(const detail of [true,false]){
    const material=new MeshBasicMaterial({vertexColors:true});
    const gate=new Mesh(yardGateGeometry(detail),material);
    for(const side of [-1,1]){
      function depth(x,y){
        const ray=new Raycaster(new Vector3(x,y,1.2*side),new Vector3(0,0,-side));
        const hit=ray.intersectObject(gate,false)[0];
        return hit && hit.point.z*side;
      }
      assert.ok(depth(.36,.5)>.4,'stone pier');
      assert.ok(depth(-.3,.28)>.04,'lower panel');
      assert.equal(depth(-.099,.491),undefined,'open bars');
      assert.ok(depth(-.15,.55)>0,'middle picket');
      if(detail){
        assert.ok(depth(-.202,.682)>.04,'lozenge on the iron grille');
        assert.ok(depth(.221,.804)>.11,'top hinge strap spans to pier');
        assert.ok(depth(-.468,.53)>.14,'raised handle');
      }
    }
    gate.geometry.dispose();
    material.dispose();
  }
});

test('house paint is normalized on the metal only at both levels of detail',()=>{
  for(const detail of [true,false]){
    const g=yardGateGeometry(detail);
    const {enamel,position}=g.attributes;
    assert.ok(enamel.array instanceof Uint8Array && enamel.normalized);
    assert.equal(enamel.itemSize,1);
    assert.equal(enamel.count,position.count);
    assert.ok(enamel.array.every(v=>v===0||v===255));
    const material=new MeshBasicMaterial();
    const gate=new Mesh(g,material);
    function painted(x,y){
      const ray=new Raycaster(new Vector3(x,y,1),new Vector3(0,0,-1));
      const {face}=ray.intersectObject(gate,false)[0];
      return [face.a,face.b,face.c].map(i=>enamel.getX(i));
    }
    assert.deepEqual(painted(.36,.5),[0,0,0]);
    assert.deepEqual(painted(-.3,.28),[1,1,1]);
    assert.deepEqual(painted(-.15,.55),[1,1,1]);
    if(detail){
      assert.deepEqual(painted(-.202,.682),[0,0,0]);
      assert.deepEqual(painted(-.468,.53),[0,0,0]);
    }
    g.dispose();
    material.dispose();
  }
});

test('compact gate piers keep the same opening and depth at body height from both sides',()=>{
  const material=new MeshBasicMaterial();
  const gates=[true,false].map(detail=>new Mesh(yardGateGeometry(detail),material));
  try{
    for(const y of [.14,.5,.89]){
      for(const [x,z,dx,dz] of [[1,0,-1,0],[.36,1,0,-1],[.36,-1,0,1]]){
        const ray=new Raycaster(new Vector3(x,y,z),new Vector3(dx,0,dz));
        const [near,far]=gates.map(g=>ray.intersectObject(g,false)[0].point);
        assert.ok(near.distanceTo(far)<1e-6);
      }
    }
  }finally{
    for(const gate of gates)gate.geometry.dispose();
    material.dispose();
  }
});

test('the gate cap shelters the pier in both meshes and the lower paint weathers on both faces',()=>{
  for(const detail of [true,false]){
    const g=yardGateGeometry(detail);
    try{
      const {position:p,color:c,enamel}=g.attributes;
      for(const side of [-1,1]){
        const cap=[],rim=[],foot=[],upper=[];
        for(let i=0;i<p.count;i++){
          if(Math.sign(p.getZ(i))!==side)continue;
          const y=p.getY(i);
          if(!enamel.getX(i)){
            if(y>.917&&y<.93)cap.push(c.getY(i));
            if(y>=.99)rim.push(c.getY(i));
          }else if(p.getX(i)<-.499){
            if(y<.05)foot.push(c.getX(i)/c.getZ(i));
            if(y>.8)upper.push(c.getX(i)/c.getZ(i));
          }
        }
        assert.ok(cap.length&&rim.length&&foot.length&&upper.length);
        assert.ok(Math.min(...cap)<.35*Math.max(...rim),'shadow directly beneath coping');
        assert.ok(Math.min(...foot)>1.18*Math.max(...upper),'warm splash zone on gate paint');
      }
    }finally{g.dispose();}
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {fenceCloseUp,stoneTones,wallUnit} from '../webapp/src/games/tirana-environment/perimeterFinishes.ts';

test('a sloped crown closes the span and both ends with a single skin on either side',()=>{
  const material=new T.MeshBasicMaterial();
  for(const style of Object.keys(stoneTones)){
    const g=wallUnit(style),mesh=new T.Mesh(g,material);
    try{
      assert.ok(g.index.count<=132*3&&g.attributes.position.count<=264);
      assert.deepEqual(g.boundingBox.min.toArray(),[-.5,0,-.5]);
      assert.deepEqual(g.boundingBox.max.toArray(),[.5,1,.5]);
      const down=(x,z)=>new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0)).intersectObject(mesh);
      for(const side of [-1,1]){
        for(const x of [-.482,.17,.472]){
          const [ridge]=down(x,side*.006),[shoulder]=down(x,side*.33);
          assert.ok(ridge.point.y>shoulder.point.y+.007);
          assert.ok(shoulder.face.normal.y>0&&shoulder.face.normal.z*side>0);
          for(const y of [.05,.115,.127,.55,.928,.95]){
            const ray=new T.Raycaster(new T.Vector3(x,y,side),new T.Vector3(0,0,-side));
            const hits=ray.intersectObject(mesh);
            assert.equal(hits.length,1,style+' overlapping faces at '+[side,x,y]);
            assert.ok(hits[0].face.normal.z*side>0);
          }
        }
        for(const y of [.05,.117,.123,.55,.933,.962,.995]){
          const ray=new T.Raycaster(new T.Vector3(side,y,.063),new T.Vector3(-side,0,0));
          const [hit]=ray.intersectObject(mesh);
          assert.equal(hit.point.x,side*.5);
        }
        // The change of grade under the drip must never open a slot
        // between the half pier and the face on a narrow return.
        const depth=(x,y)=>Math.abs(new T.Raycaster(new T.Vector3(x,y,side),new T.Vector3(0,0,-side)).intersectObject(mesh)[0].point.z);
        for(const y of [.108,.119,.131,.917,.918,.937,.964]){
          assert.ok(depth(.451,y)>depth(.449,y),style+' exposed return at '+y);
        }
      }
    }finally{g.dispose();}
  }
  material.dispose();
});

test('mortar lines stay continuous across the baked contact bands at both piers',()=>{
  for(const style of Object.keys(stoneTones)){
    const g=wallUnit(style);
    try{
      const {position:p,uv,color}=g.attributes;
      let count=0;
      for(let i=0;i<p.count;i++){
        if(uv.getY(i)>=.8)continue;
        assert.ok(Math.abs(uv.getX(i)-(.5+Math.sign(p.getZ(i))*p.getX(i)))<1e-6);
        assert.ok(Math.abs(uv.getY(i)-(.012+.721*p.getY(i)/.935))<1e-6);
        assert.equal(color.getX(i)<.8,Math.abs(p.getX(i))>.44);
        count++;
      }
      assert.equal(count,16);
    }finally{g.dispose();}
  }
});

test('rolled iron catches light on both shaft edges but keeps planar finials and the raised sill morph',()=>{
  const a=fenceCloseUp('metal-rail'),b=fenceCloseUp('metal-rail',.125);
  try{
    assert.deepEqual(a.index.array,b.index.array);
    const {position:p,normal:n,color}=a.attributes;
    let shaft=0,tip=0;
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getX(i))>.403)continue;
      const z=Math.abs(p.getZ(i));
      if(Math.abs(z-.104)<1e-6){
        shaft++;
        assert.ok(Math.abs(n.getX(i))>.01 && Math.abs(n.getZ(i))>.01);
        assert.ok(n.getZ(i)*p.getZ(i)>0);
        assert.ok(color.getX(i)>color.getZ(i));
        assert.ok(Math.abs(b.attributes.position.getY(i)-p.getY(i)-.125)<1e-6);
      }else if(p.getY(i)>.86&&z===0){
        tip++;
        assert.ok(n.getY(i)>0&&color.getX(i)>1.3);
        assert.equal(p.getY(i),b.attributes.position.getY(i));
      }
    }
    assert.equal(shaft,80);
    assert.equal(tip,40);
  }finally{a.dispose();b.dispose();}
});

test('each wire catches light across its width and follows the centreline on a rising sill',()=>{
  for(const rise of [0,.125]){
    const g=fenceCloseUp('wire-mesh',rise);
    const {position:p,normal:n}=g.attributes;
    try{
      let faces=0;
      for(let i=0;i<p.count;i++){
        if(Math.abs(Math.abs(p.getZ(i))-.049)>1e-6)continue;
        const dx=p.getX(i+2)-p.getX(i),dy=p.getY(i+2)-p.getY(i);
        for(let j=i;j<i+4;j++){
          assert.ok(Math.abs(dx*n.getX(j)+dy*n.getY(j))<1e-6);
          assert.ok(n.getZ(j)*p.getZ(j)>0);
        }
        assert.ok(n.getY(i)<0&&n.getY(i+1)>0);
        i+=3;
        faces++;
      }
      assert.ok(faces>=20);
    }finally{g.dispose();}
  }
});

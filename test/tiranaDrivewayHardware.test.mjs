import test from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,MeshBasicMaterial,Raycaster,Vector3,ShaderLib} from '../webapp/node_modules/three/build/three.module.js';
import {paintYard} from '../webapp/src/games/tirana-environment/YardArt.ts';
import {RESIDENTIAL_YARD_ROWS as rows} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';
import {yardGateGeometry} from '../webapp/src/games/tirana-environment/yardGateArt.ts';
import {yardMaterial} from '../webapp/src/games/tirana-environment/yardMaterial.ts';

test('driveway hinge axes sit outside the jambs while their mounts touch both posts',()=>{
  let entrances=0;
  for(const row of rows){
    const [a,b,x,z,,,gap]=row;
    if(!gap)continue;
    entrances++;
    const length=Math.hypot(x-a,z-b),ux=(x-a)/length,uz=(z-b)/length;
    const leaves=[{},{}];
    let hinges=0,stiles=0;
    paintYard(row,true,(cx,y,cz,w,h,d,yaw)=>{
      const along=(cx-a)*ux+(cz-b)*uz-length*.5;
      const depth=(cz-b)*ux-(cx-a)*uz;
      const angle=yaw+Math.atan2(uz,ux);
      const c=Math.cos(angle),s=Math.sin(angle);
      if(Math.abs(s)<.1)return;
      const pier=gap/2+.0265-Math.abs(along);
      const reach=(Math.abs(c)*w+Math.abs(s)*d)*.5;
      if(w===.054&&d===.103){
        assert.ok(pier>0&&pier<reach,'barrel centre is visible and outer edge meets masonry');
        assert.ok(depth<.122);
        hinges++;
      }
      if(w===.064&&d===.074){
        assert.ok(pier>reach,'stile clears the jamb');
        stiles++;
      }
      const leaf=leaves[along>0?1:0];
      const part={along,depth,y,w,h,d,c,s};
      if(w===.079&&d===.095)leaf.lock=part;
      if(w===.035&&d===.071)leaf.spindle=part;
      if(w===.145&&d===.029)leaf.grip=part;
    });
    assert.equal(hinges,4);
    assert.equal(stiles,2);
    for(const {lock,grip,spindle} of leaves){
      // Measure normal separation in the leaf frame, positive to the street.
      const forward=p=>Math.sign(lock.along)*(lock.s*(p.along-lock.along)+lock.c*(p.depth-lock.depth));
      assert.ok(forward(grip)>(lock.d+grip.d)/2+.04);
      assert.ok(forward(spindle)<(lock.d+spindle.d)/2);
      assert.ok(forward(grip)-forward(spindle)<(grip.d+spindle.d)/2);
      assert.ok(grip.depth<lock.depth&&grip.y===spindle.y);
      assert.ok(Math.abs(grip.along)-(Math.abs(grip.c)*grip.w+Math.abs(grip.s)*grip.d)/2>.7);
    }
  }
  assert.ok(entrances>5700);
});

test('a raised handle also clears the walk through narrower custom driveways',()=>{
  for(const gap of [1.4,1.55,1.95,2.6,2.95])for(const style of [0,1,2,3]){
    let levers=0;
    paintYard([0,0,10,0,1.25,style,gap,27],true,(x,y,z,w,h,d,yaw)=>{
      if(w!==.145||d!==.029)return;
      const reach=(Math.abs(Math.cos(yaw))*w+Math.abs(Math.sin(yaw))*d)*.5;
      assert.ok(Math.abs(x-5)-reach>=.7);
      levers++;
    });
    assert.equal(levers,2);
  }
});

test('compact gates have a raised return grip on each face and space behind the lever',()=>{
  const mesh=new Mesh(yardGateGeometry(true),new MeshBasicMaterial());
  try{
    for(const side of [1,-1]){
      function ray(x,z,direction){
        return new Raycaster(new Vector3(x,.53,z*side),new Vector3(0,0,direction*side)).intersectObject(mesh)[0];
      }
      const face=ray(-.412,1,-1),inside=ray(-.412,.1,1);
      assert.ok(face&&inside);
      assert.ok(face.distance+inside.distance<.9);
      assert.ok((side*inside.point.z-.096)*.30>.035);
      assert.ok(Math.abs(ray(-.472,1,-1).distance-face.distance)<1e-7);
      assert.equal(ray(-.472,.1,1),undefined,'solid stem behind the grip');
    }
    assert.ok(mesh.geometry.index.count/3<=350);
  }finally{mesh.geometry.dispose();mesh.material.dispose();}
});

test('only the two lock case sizes select the close-up metal inlay, separate from the light pool',()=>{
  const material=yardMaterial();
  try{
    const shader={...ShaderLib.standard};
    material.onBeforeCompile(shader,{});
    const sizing=shader.vertexShader.split('float lockSize = ')[1].split(';')[0];
    const shapes=[...sizing.matchAll(/vec3\(([^)]+)\)/g)].map(v=>v[1].split(',').map(Number));
    assert.equal(shapes.length,2);
    const hits=[0,0];
    for(const row of rows)if(row[6])paintYard(row,true,(x,y,z,w,h,d,yaw,color)=>{
      if(w<.078||w>.100)return;
      for(let i=0;i<shapes.length;i++){
        const [a,b,c]=shapes[i];
        if(Math.hypot(w-a,h-b,d-c)<.001){
          assert.equal(color,0x262828);
          hits[i]++;
        }
      }
    });
    assert.equal(hits[0],rows.filter(r=>r[6]).length*2);
    assert.ok(hits[1]>4500);
    assert.match(shader.fragmentShader,/lampPool\*max\(0\.,vYardFinish\.w\)/);
  }finally{material.map.dispose();material.dispose();}
});

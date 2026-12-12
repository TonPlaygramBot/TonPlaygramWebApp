import test from 'node:test';
import assert from 'node:assert/strict';
import {Euler, Matrix3, Matrix4, Vector3, ShaderLib, RepeatWrapping, LinearMipmapLinearFilter} from '../webapp/node_modules/three/build/three.module.js';
import {OBB} from '../webapp/node_modules/three/examples/jsm/math/OBB.js';
import {yardMaterial} from '../webapp/src/games/tirana-environment/yardMaterial.ts';
import {urbanLightLevel} from '../webapp/src/games/tirana-environment/urbanLightingCore.mjs';
import {paintYard} from '../webapp/src/games/tirana-environment/YardArt.ts';
import {RESIDENTIAL_YARD_ROWS} from '../webapp/src/games/tirana-environment/residentialYardData.mjs';

const parts = (row,near=true)=>{
  const result=[];
  paintYard(row,near,(...part)=>result.push(part));
  return result;
};

test('all generated yard edges respect the allocated strip and leave pedestrian clearance in both LODs',()=>{
  let metres=0, boxCount=0, distant=0;
  for (const row of RESIDENTIAL_YARD_ROWS) {
    const [ax,az,bx,bz,height,,gate]=row;
    const length=Math.hypot(bx-ax,bz-az), ux=(bx-ax)/length, uz=(bz-az)/length;
    const angle=Math.atan2(-uz,ux);
    metres+=length;
    for (const near of [true,false]) {
      let count=0,tiles=0,leaves=0;
      paintYard(row,near,(x,y,z,w,h,d,yaw,color,roll)=>{
        count++;
        assert.ok(w>0 && h>0 && d>0 && Number.isInteger(color));
        // Bounds projected to the original edge including both rotations.
        const u=(x-ax)*ux+(z-az)*uz, v=(z-az)*ux-(x-ax)*uz;
        const half=(Math.abs(Math.cos(roll))*w+Math.abs(Math.sin(roll))*h)/2;
        const ry=(Math.abs(Math.sin(roll))*w+Math.abs(Math.cos(roll))*h)/2;
        const c=Math.abs(Math.cos(yaw-angle)), s=Math.abs(Math.sin(yaw-angle));
        const ru=c*half+s*d/2, rv=s*half+c*d/2;
        assert.ok(u-ru>=-1e-6 && u+ru<=length+1e-6 && y-ry>=-1e-6 && y+ry<=height+1e-6);
        assert.ok(v-rv>=-.18 && v+rv<=(gate ? .85 : .18));
        if (!gate) return;
        if (y+ry>.1) {
          assert.ok(Math.abs(u-length/2)-ru>=.7);
          if (v+rv>.18) leaves|=u<length/2 ? 1 : 2;
        } else if (v+rv>.8) {
          assert.ok(y-ry<1e-6 && Math.abs(u-length/2)+ru<=gate/2);
          tiles++;
        }
      });
      assert.ok(count>0);
      if (gate) {
        assert.ok(tiles>=(near ? 3 : 1));
        if (near) assert.equal(leaves,3);
      }
      if (near) boxCount+=count;
      else {
        assert.ok(count<=(gate ? 9 : 7));
        distant+=count;
      }
    }
  }
  assert.ok(metres>0);
  // Both budgets are per ten metres. A solitary frontage includes the
  // gate and threshold, whereas a full perimeter shares one among four rows.
  assert.ok(10*boxCount/metres<=55);
  assert.ok(10*distant/metres<=7);
});

test('angled braces, open leaves, plants and entry lights are connected to the ground or another supported part',()=>{
  for (const gate of [0,3.1,3.6]) for (const style of [0,1,2,3]) for (const h of [1.05,1.62]) {
    const layout=parts([12.4,13,2.7,20,h,style,gate,130+style]);
    const shapes=layout.map(([x,y,z,w,h,d,yaw,,roll])=>{
      const rotation=new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0,yaw,roll,'YXZ')));
      return new OBB(new Vector3(x,y,z),new Vector3(w/2,h/2,d/2),rotation);
    });
    const grounded=new Set(shapes.filter(b=>b.center.y-b.halfSize.y<1e-7));
    for (const part of grounded) {
      for (const other of shapes) if (!grounded.has(other) && part.intersectsOBB(other,1e-7)) grounded.add(other);
    }
    const loose=layout.filter((_,i)=>!grounded.has(shapes[i]));
    assert.deepEqual(loose,[],`style ${style} at height ${h}, gate ${gate}`);
  }
});

test('a yard keeps its finish across streamed cells without sharing one palette across all houses',()=>{
  const row=[123.17,420,134.82,426,1.25,0,3.3];
  const bases=new Set();
  for (let i=1;i<=24;i++) {
    const edge=[...row,i], front=parts(edge);
    assert.deepEqual(front,parts(edge));
    const base=front[0][7];
    bases.add(base);
    assert.equal(base,parts(edge,false)[0][7]);
    assert.equal(base,parts([134.82,426,128,437,1.25,0,0,i])[0][7]);
  }
  assert.ok(bases.size>=4);
  assert.equal(parts([0,0,0,0,1.2,0,0,1]).length,0);
  assert.equal(parts([0,0,3,0,1.2,2,3.4,1]).length,0);
});

test('weathering uses a mipmapped shared plaster tile, with independent texture ownership per layer',t=>{
  const a=yardMaterial(),b=yardMaterial();
  t.after(()=>{for(const m of [a,b]){m.map.dispose();m.dispose();}});
  assert.ok(a.map.isDataTexture);
  assert.notEqual(a.map,b.map);
  assert.equal(a.map.image.data,b.map.image.data);
  assert.equal(a.map.wrapS,RepeatWrapping);
  assert.equal(a.map.wrapT,RepeatWrapping);
  assert.equal(a.map.minFilter,LinearMipmapLinearFilter);
  assert.ok(a.map.generateMipmaps);
  const {data,width,height}=a.map.image;
  assert.equal(data.length,4*width*height);
  assert.equal(width,height);
  assert.ok(data.byteLength<=256*1024);
  for(let channel=0;channel<4;channel++)
    assert.ok(new Set(data.filter((_,i)=>i%4===channel)).size>150);
  // Normal slopes at the seam sample the opposite edge of the tile.
  for(let y=0;y<height;y++) {
    const offset=4*y*width;
    assert.equal(data[offset+2],(data[offset+4*(width-1)]-data[offset+4]+256)>>1);
  }
});

test('the yard batch uses the city night cycle and masks emission to the two entrance lanterns',t=>{
  const material=yardMaterial();
  t.after(()=>{material.map.dispose();material.dispose();});
  assert.equal(material.userData.environmentSurface,true);
  assert.equal(material.userData.environmentLight,'street');
  assert.equal(material.emissiveIntensity,0);
  const level=hour=>urbanLightLevel({hour,night:hour<6?1:0},material.userData.environmentLight)*material.userData.nightIntensity;
  assert.equal(level(13),0);
  assert.ok(level(1)>0);
  const shader={...ShaderLib.standard};
  material.onBeforeCompile(shader,{});
  assert.match(shader.vertexShader,/length\(instanceMatrix\[0\]/);
  assert.match(shader.fragmentShader,/totalEmissiveRadiance \*= vYardFinish\.z/);
  assert.match(shader.fragmentShader,/roughnessFactor \*= mix/);
  assert.doesNotMatch(shader.fragmentShader,/#include <map_fragment>/);
  // Check the glass size selected by the shader against the generated parts.
  const glass=shader.vertexShader.match(/distance\(yardSize,vec3\(([^)]+)\)/)[1].split(',').map(Number);
  for (const style of [0,1,2,3]) for(const gate of [0,3.3]) {
    const layout=parts([0,0,10,0,1.41,style,gate,123]);
    const selected=layout.filter(([,,,w,h,d])=>Math.hypot(w-glass[0],h-glass[1],d-glass[2])<.001);
    assert.equal(selected.length,gate ? 2 : 0);
    assert.ok(selected.every((part)=>part[7]===0xffe5a2));
  }
});

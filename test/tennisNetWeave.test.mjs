import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const result=await build({stdin:{contents:"export {createTennisNetWeave} from './netWeave'; export * as T from 'three';",resolveDir:fileURLToPath(new URL('../webapp/src/games/tennis/',import.meta.url))},bundle:true,write:false,platform:'node',format:'esm'});
const {createTennisNetWeave,T}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const almost=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,`${a} vs ${b}`);
test('software net keeps every pre-existing line, coordinate and material',()=>{
 const old=createTennisNetWeave(false),positions=old.geometry.attributes.position.array;
 const expected=[];const strand=(x,r)=>.055+(.84+.12*(x/5.6)**2)*r;
 for(let c=0;c<=100;c++){const x=c*.112-5.6;expected.push(x,.055,0,x,strand(x,1),0);}
 for(let row=0;row<10;row++)for(let c=0;c<20;c++){const x=c*.56-5.6;expected.push(x,strand(x,row/10),0,x+.56,strand(x+.56,row/10),0);}
 assert.ok(old instanceof T.LineSegments);
 assert.deepEqual(positions,Float32Array.from(expected));
 assert.equal(positions.length/6,301);
 assert.equal(old.material.opacity,.41);
 assert.equal(old.material.depthWrite,false);
 assert.equal(old.material.color.getHex(),0x04101e);
});
test('WebGL weave uses existing 20-section sag, width and tape clearance',()=>{
 const candidate=createTennisNetWeave(true),g=candidate.geometry;
 assert.ok(candidate instanceof T.Mesh);
 assert.equal(g.index.count/3,40);
 assert.equal(g.attributes.position.count,42);
 assert.ok(g.index.array.every(i=>i<42));
 for(let col=0;col<=20;col++){
  const x=col*.56-5.6,p=g.attributes.position;
  almost(p.getX(col*2),x);almost(p.getX(col*2+1),x);
  almost(p.getY(col*2),.055);
  almost(p.getY(col*2+1),.055+.84+.12*(x/5.6)**2);
  almost(p.getZ(col*2),0);almost(p.getZ(col*2+1),0);
  almost(g.attributes.uv.getX(col*2),col/20);almost(g.attributes.uv.getY(col*2),0);almost(g.attributes.uv.getY(col*2+1),1);
 }
 const b=new T.Box3().setFromObject(candidate,true);
 almost(b.min.x,-5.6);almost(b.max.x,5.6);almost(b.min.y,.055);almost(b.max.y,1.015);
 assert.equal(candidate.material.transparent,true);assert.equal(candidate.material.depthTest,true);assert.equal(candidate.material.depthWrite,false);assert.equal(candidate.material.forceSinglePass,true);assert.equal(candidate.material.side,T.DoubleSide);
 assert.equal(candidate.castShadow,false);assert.equal(candidate.receiveShadow,false);
});
test('analytic thin fibre shader has one pass and no texture or screen-width lines',()=>{
 const net=createTennisNetWeave(true);const shader={uniforms:{},vertexShader:'#include <uv_vertex>',fragmentShader:'#include <alphamap_fragment>'};net.material.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/vTennisNetUv=uv/);assert.match(shader.fragmentShader,/fwidth\(cell\)/);
 assert.match(shader.fragmentShader,/ax\+ay-ax\*ay/);
 assert.equal(shader.uniforms.tennisNetCells.value.x,249);assert.equal(shader.uniforms.tennisNetCells.value.y,20);
 assert.equal(shader.uniforms.tennisNetFibre.value,.0048);
 assert.match(shader.fragmentShader,/tennisNetHem/);
 assert.match(shader.fragmentShader,/weave\+edge-weave\*edge/);
 assert.ok(Object.values(net.material).every(value=>!value?.isTexture));
});

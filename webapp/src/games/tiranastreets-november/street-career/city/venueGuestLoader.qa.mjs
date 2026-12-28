import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as T from 'three';
import {VENUE_GUESTS} from './venueGuestCatalog.mjs';
import {NeutralVenueGuest} from './NeutralVenueGuest.ts';
globalThis.self=globalThis;
const nativeFetch=globalThis.fetch;
globalThis.fetch=async (url,opts)=>{
 if(typeof url==='string'&&url.startsWith('/assets/')){const b=await readFile('public'+url);return new Response(b,{headers:{'content-length':b.byteLength}});}
 return nativeFetch(url,opts);
};
// Geometry and skin are decoded by the actual pinned Three GLTFLoader.
// Image decode is represented by an image-size stub (no browser/GPU here).
globalThis.createImageBitmap=async blob=>{
 const b=new Uint8Array(await blob.arrayBuffer());let width=0,height=0;
 if(b[0]===137&&b[1]===80){const d=new DataView(b.buffer);width=d.getUint32(16);height=d.getUint32(20);}
 else throw Error('Unexpected nonPNG image');
 return {width,height,close(){}};
};
const out=[];
for(let i=0;i<VENUE_GUESTS.length;i++){
 const g=new NeutralVenueGuest(i,[0,2,8,9].includes(i)?new T.Texture():undefined),s=new T.Scene();s.add(g.group);
 g.update(true,{x:0,y:0,z:0},0,false);
 const deadline=Date.now()+8000;
 while(!g.group.visible&&Date.now()<deadline){await new Promise(r=>setTimeout(r,15));g.update(true,{x:0,y:0,z:0},1,false);}
 assert.ok(g.group.visible,'loaded '+i);
 let mesh;g.group.traverse(o=>{if(o.isSkinnedMesh)mesh=o;});
 assert.ok(mesh&&mesh.skeleton.bones.length===22);
 g.group.updateMatrixWorld(true);const b=new T.Box3().setFromObject(mesh);assert.ok(Math.abs(b.min.y)<.001);assert.ok(Math.abs(b.max.y-(VENUE_GUESTS[i].height??1.76))<.001)
 let weights=mesh.geometry.attributes.skinWeight.array;let maxDeviation=0;
 for(let j=0;j<weights.length;j+=4)maxDeviation=Math.max(maxDeviation,Math.abs(weights[j]+weights[j+1]+weights[j+2]+weights[j+3]-1));
 assert.ok(maxDeviation<.002);
  g.update(true,{x:0,y:0,z:0},0,false);const before=mesh.skeleton.bones.find(x=>x.name.includes('Head')).quaternion.clone();
 for(let t=0;t<60;t++)g.update(true,{x:0,y:0,z:0},t/60,false);
 g.group.updateMatrixWorld(true);
 assert.ok(before.angleTo(mesh.skeleton.bones.find(x=>x.name.includes('Head')).quaternion)>0);
 let maxHeight=0;let finite=true;
 for(let j=0;j<mesh.geometry.attributes.position.count;j+=20){const p=mesh.getVertexPosition(j,new T.Vector3()).applyMatrix4(mesh.matrixWorld);finite&&=Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);maxHeight=Math.max(p.y,maxHeight);}
 assert.ok(finite&&maxHeight<1.9);
 if([0,2,8,9].includes(i)){const prop=g.group.getObjectByName('Neutral leisure flag');assert.ok(prop?.visible);}
 g.update(false,null,0,false);assert.equal(g.group.visible,false);
 g.dispose();assert.equal(s.children.length,0);
 out.push({i,vertices:weights.length/4,bones:22,maxDeviation,height:maxHeight,hidden:true,disposed:true});
}
console.log(JSON.stringify(out,null,2));

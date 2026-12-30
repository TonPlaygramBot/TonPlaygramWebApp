// Node 24. Measures decoded geometry buffers only. Does not estimate VRAM,
// network transfer, texture bytes or FPS. Both passes use identical GLBs.
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {load} from './loadAsset.mjs';
import {prepareModelWheels} from '../../src/games/tiranastreets-november/rollingWheels.ts';
import {CareerRoadModels} from '../../src/games/tiranastreets-november/street-career/CareerRoadModels.ts';
import {CIVILIAN_VEHICLE_MODELS, CAREER_VANS} from '../../src/games/tiranastreets-november/shared/vehicleCollection.mjs';

async function measure(reuse) {
  const sources=new Map(), buffers=new Set(), geometries=new Set();
  const templates=new CareerRoadModels(), hash=createHash('sha256');
  let prepared=0, triangles=0, bytes=0;
  for (const [role,id] of Object.entries(CIVILIAN_VEHICLE_MODELS)) {
    if (CAREER_VANS.has(id)) continue;
    const url=new URL('../../public/assets/tirana-streets/vehicle-collection/'+id+'.glb',import.meta.url);
    let root=reuse && templates.reuse(url.href);
    if (!root) {
      if (!sources.has(id)) sources.set(id, await load(url));
      root=sources.get(id).clone(true);
      prepareModelWheels(root,id);
      assert.ok(!root.userData.wheelRigWarning,role);
      if (reuse) templates.remember(url.href,root);
      prepared++;
    }
    hash.update(role);
    root.traverse(node=>{
      if (!node.isMesh) return;
      const g=node.geometry;
      geometries.add(g);
      triangles+=(g.index?.count ?? g.attributes.position.count)/3;
      hash.update(node.name);
      for (const [key,attr] of Object.entries({...g.attributes,index:g.index})) {
        if (!attr) continue;
        const a=attr.array;
        // Compare index values regardless of the integer storage width.
        hash.update(JSON.stringify([key,attr.itemSize,attr.count,attr.normalized]));
        hash.update(key==='index' ? new Uint32Array(a) : a);
        if (buffers.has(a.buffer)) continue;
        buffers.add(a.buffer);
        bytes+=a.buffer.byteLength;
      }
    });
  }
  return {prepared,geometries:geometries.size,triangles,bytes,hash:hash.digest('hex')};
}

const separate=await measure(false), shared=await measure(true);
assert.equal(shared.triangles,separate.triangles);
assert.equal(shared.hash,separate.hash);
console.log({separate,shared,saved:separate.bytes-shared.bytes});

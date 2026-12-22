import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const result = await build({
  stdin: {
    contents: "export {buildCompetitionTable} from './competitionTable'; export {instanceCompetitionEquipment} from './equipmentInstances'; export * as T from 'three';",
    resolveDir: fileURLToPath(new URL('../webapp/src/games/tabletennis/', import.meta.url))
  },
  bundle: true, write: false, platform: 'node', format: 'esm'
});
const {buildCompetitionTable,instanceCompetitionEquipment,T} = await import(
  'data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')
);

function pieces(table) {
  const result=[];
  table.updateWorldMatrix(true,true);
  for (const mesh of table.children) {
    const matrices=[];
    if(mesh instanceof T.InstancedMesh){
      for(let i=0;i<mesh.count;i++){
        const matrix=new T.Matrix4();
        mesh.getMatrixAt(i,matrix);
        matrices.push(new T.Matrix4().multiplyMatrices(mesh.matrixWorld,matrix));
      }
    }else matrices.push(mesh.matrixWorld);
    for(const matrix of matrices) result.push({
      mesh,matrix,centre:new T.Vector3().setFromMatrixPosition(matrix)
    });
  }
  return result;
}

test('WebGL equipment batches identical original pieces, retaining all triangles and material/shadow properties', () => {
  const originals = buildCompetitionTable();
  const optimized = buildCompetitionTable();
  let disposed=0;
  for(const part of optimized.children) part.geometry.addEventListener('dispose',()=>disposed++);
  instanceCompetitionEquipment(optimized);
  const originalCalls=originals.children.length, batchedCalls=optimized.children.length;
  const originalShadow=originals.children.filter(m=>m.castShadow).length;
  const batchedShadow=optimized.children.filter(m=>m.castShadow).length;
  assert.equal(originalCalls,30);
  assert.equal(batchedCalls,16);
  assert.equal(originalShadow,20);
  assert.equal(batchedShadow,9);
  assert.equal(disposed,originalCalls-batchedCalls);
  assert.ok(optimized.getObjectByName('Competition net weave') instanceof T.Mesh);
  assert.ok(!(optimized.getObjectByName('Competition net weave') instanceof T.InstancedMesh));
  for(const rotation of [0,Math.PI]){
    originals.rotation.y=optimized.rotation.y=rotation;
    const original=pieces(originals), candidate=pieces(optimized);
    assert.equal(candidate.length,original.length);
    const seen=new Set();
    for(const {mesh,matrix,centre} of original){
      const index=candidate.findIndex((value,i)=>!seen.has(i)&&value.mesh.name===mesh.name&&value.centre.distanceTo(centre)<1e-6);
      assert.notEqual(index,-1,mesh.name);
      seen.add(index);
      const next=candidate[index];
      assert.equal(next.mesh.renderOrder,mesh.renderOrder);
      assert.equal(next.mesh.castShadow,mesh.castShadow);
      assert.equal(next.mesh.receiveShadow,mesh.receiveShadow);
      assert.equal(next.mesh.material.color.getHex(),mesh.material.color.getHex());
      assert.equal(next.mesh.material.roughness,mesh.material.roughness);
      assert.equal(next.mesh.material.metalness,mesh.material.metalness);
      assert.deepEqual(Array.from(next.mesh.geometry.index.array),Array.from(mesh.geometry.index.array));
      for(const [name,attr] of Object.entries(mesh.geometry.attributes)){
        assert.deepEqual(Array.from(next.mesh.geometry.attributes[name].array),Array.from(attr.array),name);
      }
      assert.ok(matrix.elements.every((v,j)=>Math.abs(v-next.matrix.elements[j])<1e-6));
    }
  }
});

test('instanced equipment has a culling sphere covering all original pieces and supports GPU buffer cleanup',()=>{
  const equipment=instanceCompetitionEquipment(buildCompetitionTable());
  const v=new T.Vector3(),matrix=new T.Matrix4();
  let batches=0;
  for(const mesh of equipment.children)if(mesh instanceof T.InstancedMesh){
    batches++;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      const position=mesh.geometry.attributes.position;
      for(let j=0;j<position.count;j++){
        v.fromBufferAttribute(position,j).applyMatrix4(matrix);
        assert.ok(v.distanceTo(mesh.boundingSphere.center)<=mesh.boundingSphere.radius+1e-6);
      }
    }
    let disposed=false;mesh.addEventListener('dispose',()=>disposed=true);
    mesh.dispose();assert.ok(disposed);
  }
  assert.equal(batches,10);
});

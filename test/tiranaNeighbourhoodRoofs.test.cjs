const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const web=createRequire(resolve(__dirname,'../webapp/package.json'));
const bundle=web('esbuild').build({
  entryPoints:[resolve(__dirname,'../webapp/src/games/tirana-environment/yardRoofs.ts')],
  platform:'node',format:'esm',bundle:true,write:false,logLevel:'silent'
}).then(result=>import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')));
const house={id:'row',tags:{building:'yes'},heightSource:'unknown',p:[[3,8],[3,20],[10,20],[10,8]],h:3.2};

test('a modeled hip stays on a simple unknown roof and respects the height and shape metadata',async()=>{
  const {roofFor,roofGeometry}=await bundle;
  const saved=structuredClone(house);
  for (const patch of [{roofShape:'flat'}, {heightSource:'levels'},{roofHeight:1},
      {tags:{building:'house'}},{tags:{...house.tags,'roof:material':'tile'}},
      {tags:{...house.tags,'building:levels':'2'}},{p:[[3,8],[8,13],[10,20],[10,8]]}]) {
    assert.equal(roofFor({...house,...patch},7),undefined);
  }
  for(const p of [house.p,house.p.toReversed(),house.p.slice(1).concat([house.p[0]])]){
    const geo=roofGeometry([[{...house,p},7]],1,2);
    assert.equal(geo.attributes.position.count,66);
    geo.computeBoundingBox();
    assert.ok(geo.boundingBox.min.y<house.h && geo.boundingBox.min.y>house.h-.05 && geo.boundingBox.max.y<=house.h+2.45);
    for (let i=0;i<18;i++) {
      assert.ok(geo.attributes.normal.getY(i)>.4);
      assert.ok(geo.attributes.position.getZ(i)>=5.78 && geo.attributes.position.getZ(i)<=18.22);
    }
    for (let i=18;i<66;i++) {
      const n=geo.attributes.normal, v=geo.attributes.position;
      assert.ok(n.getX(i)*(v.getX(i)-5.5)+n.getZ(i)*(v.getZ(i)-12)>0,'return faces point outside');
    }
    assert.ok(geo.attributes.uv.array.every(Number.isFinite));
    geo.dispose();
  }
  assert.deepEqual(house,saved);
});

test('terracotta uses a single local tile at all distances',async()=>{
  const {terracotta}=await bundle;
  const m=terracotta();
  assert.equal(m.map,m.bumpMap);
  assert.equal(m.map.image.data.length,128*128*4);
  assert.ok(m.map.generateMipmaps);
  m.map.dispose();
  m.dispose();
});

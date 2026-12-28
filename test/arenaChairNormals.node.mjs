import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ShaderLib} from '../webapp/node_modules/three/build/three.module.js';
import {buildArenaChair} from '../webapp/src/games/shared/arenaFurniture.js';

for (const style of ['club','studio','classic']) {
  test(style+' chair preserves every normal to half a signed-short step',()=>{
    const {chairTemplate:seat,materials}=buildArenaChair({style});
    let live=0,baseline=0;
    assert.equal(seat.children.length,2);
    for(const {geometry:g} of seat.children) {
      const packed=g.attributes.normal;
      assert.ok(packed.normalized && packed.array instanceof Int16Array);
      const ref=g.clone().deleteAttribute('normal');
      ref.computeVertexNormals();
      const original=ref.attributes.normal;
      const size=geo=>geo.index.array.byteLength+
        Object.values(geo.attributes).reduce((n,a)=>n+a.array.byteLength,0);
      live+=size(g);
      baseline+=size(ref);
      let error=0;
      for(let i=0;i<packed.count;i++) for(const key of ['getX','getY','getZ'])
        error=Math.max(error,Math.abs(packed[key](i)-original[key](i)));
      assert.ok(error<=.5/32767, String(error));
      ref.dispose();
      g.dispose();
    }
    assert.ok(live < .9*baseline);
    const shader={...ShaderLib.standard};
    materials.seat.onBeforeCompile(shader);
    assert.match(shader.fragmentShader,/roughnessFactor \*= mix\(1.12, .76, smoothstep\(.58, 1.54, vColor.g\)\)/);
    assert.equal(materials.seat.metalness,0);
    materials.seat.dispose();
    materials.leg.dispose();
    console.log(style, {baseline,live});
  });
}

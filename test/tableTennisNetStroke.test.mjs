import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const result = await build({
  stdin: {
    contents: "export {buildCompetitionTable} from './competitionTable'; export {SoftwareRenderer} from './software'; export {tableCamera} from './camera'; export * as T from 'three';",
    resolveDir: fileURLToPath(new URL('../webapp/src/games/tabletennis/', import.meta.url))
  },
  bundle: true, write: false, platform: 'node', format: 'esm'
});
const {buildCompetitionTable,SoftwareRenderer,tableCamera,T} = await import(
  'data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64')
);

test('only the 1 mm competition weave opts out of compatibility seam outlines', () => {
  const table = buildCompetitionTable();
  const net = table.getObjectByName('Competition net weave');
  assert.deepEqual(table.children.filter(o => o.userData.softwareSeamStroke === false), [net]);
  const pos = net.geometry.attributes.position;
  for (let i=0; i<pos.count; i+=4) {
    const w=Math.abs(pos.getX(i+1)-pos.getX(i));
    const h=Math.abs(pos.getY(i+2)-pos.getY(i));
    assert.ok(Math.abs(Math.min(w,h)-0.001)<1e-6);
  }
  assert.equal(net.geometry.index.count/3, 346);
  assert.equal(net.material.side,T.DoubleSide);
  assert.equal(net.material.transparent,false);
  assert.equal(net.receiveShadow,true);
  const board=new T.Box3().setFromObject(table.getObjectByName('Matte playing bed'),true);
  const size=board.getSize(new T.Vector3());
  assert.ok(Math.abs(size.x-1.525)<1e-6);
  assert.ok(Math.abs(size.z-2.74)<1e-6);
  assert.ok(Math.abs(board.max.y-.76)<1e-6);
  const top=new T.Box3().setFromObject(table.getObjectByName('Net top binding'),true);
  assert.ok(Math.abs(top.max.y-.9125)<1e-6);
});

test('compatibility render preserves fills and other outlines while suppressing only the weave outline', () => {
  const previous=globalThis.document;
  let strokes=0, fills=0;
  const context={
    setTransform(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},
    fill(){fills++},stroke(){strokes++}
  };
  globalThis.document={createElement(){return {getContext(){return context}}}};
  try {
    const renderer=new SoftwareRenderer();
    const table=buildCompetitionTable();
    const net=table.getObjectByName('Competition net weave');
    const scene=new T.Scene();
    const controls=new T.Group();
    const opaque=new T.Mesh(new T.PlaneGeometry(.08,.08),new T.MeshBasicMaterial({side:T.DoubleSide}));
    const translucent=new T.Mesh(new T.PlaneGeometry(.08,.08),new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,opacity:.5}));
    opaque.position.set(-.2,1.03,0); translucent.position.set(.2,1.03,0);
    const line=new T.LineSegments(new T.BufferGeometry().setFromPoints([new T.Vector3(-.1,1.25,0),new T.Vector3(.1,1.25,0)]),new T.LineBasicMaterial());
    line.userData.softwareSeamStroke=false;
    controls.add(opaque,translucent,line);
    scene.add(table,controls);
    const camera=new T.PerspectiveCamera(65,1,.06,70);
    for(const [w,h] of [[390,844],[844,390]]) {
      tableCamera(camera,w,h);
      renderer.setSize(w,h);
      const frame=() => {
        strokes=fills=0;renderer.last=-1e9;renderer.render(scene,camera);
        return {strokes,fills};
      };
      // Both source versions render the same number of triangle fills.
      net.userData.softwareSeamStroke=true;
      const outlined=frame();
      net.userData.softwareSeamStroke=false;
      const clean=frame();
      assert.equal(clean.fills,outlined.fills);
      assert.equal(outlined.strokes-clean.strokes,net.geometry.index.count/3);
      // All remaining line/opaque outlines must still exist.
      net.visible=false;
      const noNet=frame();
      assert.equal(noNet.strokes,clean.strokes);
      assert.equal(clean.fills-noNet.fills,net.geometry.index.count/3);
      net.visible=true;
      opaque.visible=false;
      const noOpaque=frame();
      assert.equal(clean.strokes-noOpaque.strokes,2);
      opaque.visible=true;
      translucent.visible=false;
      const noTranslucent=frame();
      assert.equal(clean.strokes,noTranslucent.strokes);
      translucent.visible=true;
      line.visible=false;
      const noLine=frame();
      assert.equal(clean.strokes-noLine.strokes,1);
      line.visible=true;
    }
  } finally {
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
});

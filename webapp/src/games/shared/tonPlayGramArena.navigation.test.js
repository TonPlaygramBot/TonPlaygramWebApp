import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import * as T from 'three';
import { installTonPlayGramArena } from './tonPlayGramArena.js';

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null); });
afterEach(() => vi.restoreAllMocks());

function draw(scene, x, y, z) {
  const camera = new T.PerspectiveCamera();
  camera.position.set(x, y, z);
  camera.updateMatrixWorld();
  scene.updateMatrixWorld(true);
  scene.onBeforeRender(null, scene, camera);
}

test('zooming through a stand or roof keeps the board visible in local coordinates', () => {
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene, null, {radius:12, x:7, z:-2, floorY:4, game:'Snake'});
  const stand = scene.getObjectByName('Terrace 5');
  const roof = scene.getObjectByName('Suspended lighting');
  const fans = scene.getObjectByName('Audience · seated fans');
  expect(fans.count).toBe(240);
  expect(venue.group.userData.game).toBe('Snake');
  // A host can move the entire playing area to an offset group.
  const parent = new T.Group();
  parent.position.y = 2;
  parent.scale.setScalar(0.5);
  scene.add(parent);
  parent.add(venue.group);
  draw(scene, 3.5, 5, 5);
  expect(stand.visible).toBe(false);
  expect(scene.getObjectByName('Terrace 1').visible).toBe(true);
  expect(fans.material.uniforms.arenaEye.value.toArray()).toEqual([0, 1, 6]);
  draw(scene, 3.5, 11, -1);
  expect(roof.visible).toBe(false);
  expect(stand.visible).toBe(true);
  draw(scene, 3.5, 6, -1);
  expect(roof.visible).toBe(true);
  const ray = new T.Raycaster(new T.Vector3(3.5, 6, -1), new T.Vector3(0, -1, 0));
  expect(ray.intersectObject(venue.group)).toHaveLength(0);
  venue.dispose();
  expect(parent.children).toHaveLength(0);
});

test.each([['bowl', 240], ['gallery', 180]])('%s releases owned resources once and restores the host', (layout, count) => {
  const scene = new T.Scene();
  const previous = scene.onBeforeRender = vi.fn();
  const env = scene.environment = new T.Texture();
  const bg = scene.background = new T.Color();
  const target = {texture:new T.Texture(), dispose:vi.fn()};
  const pmremDispose = vi.fn();
  const three = {...T, PMREMGenerator:class {
    fromScene() { return target; }
    dispose() { pmremDispose(); }
  }};
  const venue = installTonPlayGramArena(scene, {isWebGLRenderer:true}, {three, layout});
  const resources = new Set();
  venue.group.traverse(obj => {
    if (obj.isMesh) {
      resources.add(obj.geometry);
      resources.add(obj.material);
    }
  });
  const disposers = Array.from(resources, obj => vi.spyOn(obj, 'dispose'));
  expect(venue.group.userData.spectators).toBe(count);
  expect(scene.environment).toBe(target.texture);
  venue.cheer();
  draw(scene, 0, 3, 2);
  expect(previous).toHaveBeenCalledTimes(1);
  venue.dispose();
  venue.dispose();
  for (const dispose of disposers) expect(dispose).toHaveBeenCalledTimes(1);
  expect(pmremDispose).toHaveBeenCalledTimes(1);
  expect(target.dispose).toHaveBeenCalledTimes(1);
  expect(scene.background).toBe(bg);
  expect(scene.environment).toBe(env);
  expect(scene.onBeforeRender).toBe(previous);
  expect(scene.children).toHaveLength(0);
});

test('a game can replace the background and callback before arena cleanup', () => {
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene, null);
  const next = scene.onBeforeRender = vi.fn();
  const bg = scene.background = new T.Color(0x29305a);
  venue.dispose();
  expect(scene.background).toBe(bg);
  expect(scene.onBeforeRender).toBe(next);
  expect(() => installTonPlayGramArena(scene, null, {radius:0})).toThrow(RangeError);
});

test('gallery lettering reads left to right from the playing area on both sides', () => {
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene, null, {layout:'gallery'});
  const {position, uv} = scene.getObjectByName('Glazed spectator boxes').geometry.attributes;
  let ribbons = 0;
  for (let i = 0; i < position.count; i += 4) {
    if (uv.getX(i) === uv.getX(i+1)) continue;
    const fromLeft = position.getZ(i+1) - position.getZ(i);
    expect(position.getX(i) * fromLeft * (uv.getX(i+1)-uv.getX(i))).toBeGreaterThan(0);
    ribbons++;
  }
  expect(ribbons).toBe(20);
  venue.dispose();
});

test('host metre scale calibrates the audience and floor as one rig', () => {
  const scene = new T.Scene();
  const scale = 47 / 0.78;
  const venue = installTonPlayGramArena(scene, null, {
    game: 'Pool Royale', radius: 146, floorY: -43,
    unitsPerMetre: scale, tableSize: [65, 95]
  });
  expect(venue.group.scale.toArray()).toEqual([scale, scale, scale]);
  draw(scene, 0, -43 + scale * 1.6, 5 * scale);
  expect(scene.getObjectByName('Terrace 5').visible).toBe(false);
  draw(scene, 0, -43 + scale * 1.6, 3 * scale);
  expect(scene.getObjectByName('Terrace 5').visible).toBe(true);
  expect(scene.getObjectByName('Competition floor').getWorldPosition(new T.Vector3()).y).toBe(-43);
  venue.dispose();
});

test('an established minimum radius still protects the host furniture and rejects invalid scales', () => {
  const scene = new T.Scene();
  const wide = installTonPlayGramArena(scene, null, {radius: 9, unitsPerMetre: 1});
  expect(wide.group.scale.x).toBe(1.5);
  const fans = wide.group.getObjectByName('Audience · seated fans');
  const first = new T.Matrix4();
  fans.getMatrixAt(0, first);
  const unit = new T.Vector3().setFromMatrixScale(first).z;
  expect(unit * wide.group.scale.z).toBeCloseTo(1);
  expect((first.elements[13] - 0.27) * wide.group.scale.y).toBeCloseTo(0.45);
  expect(fans.material.uniforms.roomUnit.value).toBe(1);
  expect(fans.material.uniforms.scaleUnit.value).toBeCloseTo(2 / 3);
  draw(scene, 0, 1, 6.5);
  expect(scene.getObjectByName('Terrace 5').visible).toBe(true);
  wide.dispose();
  for (const unitsPerMetre of [0, -1, NaN, Infinity]) {
    expect(() => installTonPlayGramArena(scene, null, {unitsPerMetre})).toThrow(RangeError);
  }
  expect(scene.children).toHaveLength(0);
});

test.each([['bowl', 10, 23000], ['gallery', 3, 9000]])(
  '%s upholstery and lighting stay in the static batches and use 16-bit geometry',
  (layout, meshes, triangleBudget) => {
    const scene = new T.Scene();
    const venue = installTonPlayGramArena(scene, null, {layout});
    const pieces = venue.group.children.filter(m => m.isMesh && !m.isInstancedMesh);
    expect(pieces).toHaveLength(meshes);
    let triangles = 0;
    for (const {geometry} of pieces) {
      expect(geometry.index.array.BYTES_PER_ELEMENT).toBe(2);
      expect(geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      triangles += geometry.index.count / 3;
    }
    expect(triangles).toBeLessThan(triangleBudget);
    venue.dispose();
  }
);

test('all four competition court corners clear the curved front fascia', async () => {
  const {buildArena, FRONT_ROW_RADIUS} = await import('../tabletennis/arena.ts');
  const court = buildArena(false).root;
  const bounds = new T.Box3().setFromObject(court);
  const corner = Math.hypot(
    Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x)),
    Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z))
  );
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene, null, {radius: FRONT_ROW_RADIUS, unitsPerMetre: 1});
  // Check the midpoints of the actual chords, where the round wall is
  // closest to the playing area, not just the nominal seat positions.
  let nearest = Infinity;
  for (const section of venue.group.children.filter(m => m.name.startsWith('Terrace '))) {
    const pos = section.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i += 4) {
      const x = (pos.getX(i) + pos.getX(i + 1)) / 2;
      const z = (pos.getZ(i) + pos.getZ(i + 1)) / 2;
      nearest = Math.min(nearest, Math.hypot(x, z) * venue.group.scale.x);
    }
  }
  expect(Number.isFinite(nearest)).toBe(true);
  expect(nearest - corner).toBeGreaterThan(0.35);
  court.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } });
  venue.dispose();
});

test('a score warms the LEDs and prompts the fans on the same clock, both respecting reduced motion', () => {
  const preference = {matches:false};
  vi.stubGlobal('matchMedia', () => preference);
  let now = 100;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene, null);
  try {
    const response = scene.getObjectByName('Audience · seated fans').material.uniforms.response;
    const shader = {uniforms:{},vertexShader:T.ShaderLib.basic.vertexShader};
    scene.getObjectByName('Terrace 1').material.onBeforeCompile(shader);
    const fans = scene.getObjectByName('Audience · seated fans').material;
    expect(fans.defines.TIER_LAMPS).toBe(1);
    expect(fans.uniforms.celebration).toBe(shader.uniforms.celebration);
    const lights = shader.uniforms.celebration.value;
    draw(scene,0,1,1);
    expect(lights.length()).toBe(0);
    expect(response.value).toBe(0);
    venue.cheer();
    for(let i=0;i<6;i++) {
      now += 100;
      draw(scene,0,1,1);
    }
    expect(lights.z).toBe(1);
    expect(response.value).toBe(1);
    preference.matches = true;
    draw(scene,0,1,1);
    expect(lights.length()).toBe(0);
    expect(response.value).toBe(0);
    preference.matches = false;
    for(let i=0;i<30;i++) {
      now += 100;
      draw(scene,0,1,1);
    }
    expect(lights.length()).toBe(0);
    expect(response.value).toBe(0);
  } finally {
    venue.dispose();
    vi.unstubAllGlobals();
  }
});

test('bank lenses sit behind the last row, above seated heads and line up with each terrace',()=>{
  const scene = new T.Scene();
  const venue = installTonPlayGramArena(scene,null);
  try {
    const banks = Array(24).fill(0);
    const lamps = [], fans = scene.getObjectByName('Audience · seated fans');
    venue.group.traverse(o=>{ if(o.isLight) lamps.push(o); });
    expect(lamps).toHaveLength(0);
    const seat=new T.Matrix4();
    let maxRow=0, headY=0;
    for(let i=0;i<fans.count;i++){
      fans.getMatrixAt(i,seat);
      const y=seat.elements[13];
      headY=Math.max(headY,y+.9*seat.elements[5]);
      maxRow=Math.max(maxRow,Math.hypot(seat.elements[12],seat.elements[14]));
    }
    for(const section of venue.group.children.filter(m => m.name.startsWith('Terrace '))){
      const {position,color}=section.geometry.attributes;
      for(let i=0;i<position.count;i+=4){
        const top=new T.Color().fromBufferAttribute(color,i+2).getHex();
        if(top!==0xfff3cf && top!==0xd8fcff)continue;
        const lens=new T.Vector3().fromBufferAttribute(position,i);
        lens.lerp(new T.Vector3().fromBufferAttribute(position,i+2),.5);
        const theta=Math.atan2(lens.x,-lens.z);
        const bank=Math.round(theta*12/Math.PI);
        expect(Math.abs(theta-bank*Math.PI/12)).toBeLessThan(.06);
        expect(top).toBe(bank%3===0 ? 0xfff3cf : 0xd8fcff);
        banks[(bank+24)%24]++;
        expect(Math.hypot(lens.x,lens.z)-maxRow).toBeGreaterThan(.30);
        expect(position.getY(i)).toBeGreaterThan(headY);
      }
    }
    expect(banks).toEqual(Array(24).fill(5));
  } finally { venue.dispose(); }
});

test('side galleries without tier floods preserve their own illumination',()=>{
  const scene=new T.Scene();
  const venue=installTonPlayGramArena(scene,null,{layout:'gallery'});
  try{
    const fans=scene.getObjectByName('Audience · seated fans').material;
    expect(fans.defines.TIER_LAMPS).toBeUndefined();
    expect(fans.uniforms.celebration).toBeUndefined();
  }finally{venue.dispose();}
});

test('a restored canvas rebuilds GPU house lights once and keeps the same audience', () => {
  const scene = new T.Scene();
  const original = scene.environment = new T.Texture();
  const canvas = document.createElement('canvas');
  const targets = [];
  const three = {...T, PMREMGenerator:class {
    fromScene() {
      const target = {texture:new T.Texture(), dispose:vi.fn()};
      targets.push(target);
      return target;
    }
    dispose() {}
  }};
  const venue = installTonPlayGramArena(scene, {isWebGLRenderer:true, domElement:canvas}, {three});
  const lose = () => canvas.dispatchEvent(new Event('webglcontextlost', {cancelable:true}));
  const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'));
  const guest=new T.Mesh();
  venue.group.add(guest);
  const disposeGuest=vi.spyOn(guest.geometry,'dispose');
  expect(lose()).toBe(false);
  expect(lose()).toBe(false);
  expect(targets[0].dispose).toHaveBeenCalledTimes(1);
  expect(disposeGuest).not.toHaveBeenCalled();
  expect(scene.environment).toBe(original);
  guest.removeFromParent();
  guest.geometry.dispose();guest.material.dispose();
  restore();
  restore();
  expect(scene.environment).toBe(targets[1].texture);
  expect(targets[0].dispose).toHaveBeenCalledTimes(1);
  expect(scene.children).toEqual([venue.group]);
  venue.dispose();
  expect(scene.environment).toBe(original);
  expect(targets[1].dispose).toHaveBeenCalledTimes(1);
  expect(lose()).toBe(true);
  restore();
  expect(targets).toHaveLength(2);
});

test('failed lighting bake preserves host GL state and a later host override', () => {
  const scene = new T.Scene();
  const original = scene.environment = new T.Texture();
  const canvas = document.createElement('canvas');
  const renderer = {isWebGLRenderer:true, domElement:canvas, getRenderTarget:()=>null,
    setRenderTarget:vi.fn(), autoClear:true, toneMapping:5, xr:{enabled:true}};
  const dispose = vi.fn();
  const warn = vi.spyOn(console,'warn').mockImplementation(()=>{});
  const three = {...T, PMREMGenerator:class {
    fromScene() {
      renderer.autoClear=false;
      renderer.toneMapping=0;
      renderer.xr.enabled=false;
      throw new Error('Allocation failed');
    }
    dispose() { dispose(); }
  }};
  const venue = installTonPlayGramArena(scene, renderer, {three});
  draw(scene, 0, 2, 3);
  expect(scene.environment).toBe(original);
  expect(renderer).toMatchObject({autoClear:true, toneMapping:5, xr:{enabled:true}});
  expect(renderer.setRenderTarget).toHaveBeenCalledWith(null,undefined,undefined);
  const replacement = scene.environment = new T.Texture();
  canvas.dispatchEvent(new Event('webglcontextlost'));
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  venue.dispose();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(scene.environment).toBe(replacement);
});

test('spectators track a visible object under transformed parents and release hidden or stale targets',()=>{
  let now=100;
  vi.spyOn(performance,'now').mockImplementation(()=>now);
  const scene=new T.Scene(),stage=new T.Group(),board=new T.Group(),piece=new T.Object3D();
  const focusObject=vi.fn(()=>piece);
  const venue=installTonPlayGramArena(scene,null,{radius:12,x:2,z:-4,floorY:3,focusObject});
  const reference=new T.Scene(),base=installTonPlayGramArena(reference,null);
  const camera=new T.ArrayCamera();
  scene.add(stage);
  stage.add(venue.group,board);
  stage.position.set(91,2,-42);
  stage.rotation.y=-1.7;
  stage.scale.setScalar(2.6);
  board.add(piece);
  board.position.set(2,3,-4);
  board.rotation.y=Math.PI/2;
  piece.position.set(0,1.56,4);
  const gaze=scene.getObjectByName('Audience · seated fans').geometry.attributes.gesture;
  const neutral=reference.getObjectByName('Audience · seated fans').geometry.attributes.gesture;
  const frames=(n)=>{
    for(let tick=0;tick<n;tick++){
      now+=50;
      for(const s of [scene,reference]){
        s.updateMatrixWorld(true);
        s.onBeforeRender(null,s,camera);
      }
    }
  };
  try{
    frames(28);
    // The first terrace faces +Z. In its coordinates this piece is
    // two metres to the right despite both rotated and translated parents.
    expect(gaze.getY(0)-neutral.getY(0)).toBeGreaterThan(.17);
    board.visible=false;
    frames(45);
    expect(gaze.data.array).toEqual(neutral.data.array);
    board.visible=true;
    piece.position.z=-4;
    frames(28);
    expect(gaze.getY(0)-neutral.getY(0)).toBeLessThan(-.17);
    piece.removeFromParent();
    frames(45);
    expect(gaze.data.array).toEqual(neutral.data.array);
    board.add(piece);
    piece.position.y=NaN;
    frames(3);
    expect(gaze.data.array).toEqual(neutral.data.array);
    const samples=focusObject.mock.calls.length;
    venue.group.visible=false;
    frames(10);
    venue.dispose();
    frames(10);
    expect(focusObject).toHaveBeenCalledTimes(samples);
  }finally{venue.dispose();base.dispose();}
});

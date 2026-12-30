import * as T from 'three';
import { createMallBrand } from '../../../tirana-mall/MallBrand';
import type { CityVenue } from './venues.mjs';
import { outdoorSetting } from './VenueFixtures';
import { loadGameFloor, releaseTree } from './gameFloor';

export function createClubInterior(
  place: CityVenue,
  onStatus?: (status: 'loading' | 'ready' | 'error') => void,
  initialStation = 0
) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.05, 180);
  scene.background = new T.Color(0x111822);
  const loader = new T.TextureLoader(),
    size = new T.Vector2();
  let width = 0,
    height = 0,
    dirty = true,
    disposed = false,
    selected = -1;
  let pending: AbortController | undefined;
  let floor: Awaited<ReturnType<typeof loadGameFloor>> | undefined;

  function surface(url: string, linear = false) {
    const texture = loader.load(url, () => {
      dirty = true;
    });
    texture.colorSpace = linear ? T.NoColorSpace : T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(5, 4);
    texture.anisotropy = 2;
    return texture;
  }
  const room = new T.Group();
  scene.add(room);
  let terrace: T.Group | undefined;
  let courtBackdrop = false;
  if (!place.outdoor) {
    const wood = surface('/assets/arena/woodfloor070-color-1024-q92.jpg');
    const plaster = surface('/assets/tirana-streets/materials/storefront-plastered-wall-nor_gl.webp', true);
    const ground = new T.Mesh(
      new T.PlaneGeometry(18, 16),
      new T.MeshStandardMaterial({ map: wood, roughness: 0.58 })
    );
    ground.rotation.x = -Math.PI / 2;
    room.add(ground);
    const wall = new T.Mesh(
      new T.PlaneGeometry(18, 9),
      new T.MeshStandardMaterial({ normalMap: plaster, color: 0x222635 })
    );
    wall.position.set(0, 4.5, -3.3);
    room.add(wall);
    const frame = new T.MeshStandardMaterial({ color: 0x593e30, roughness: 0.58 });
    const lamp = new T.MeshBasicMaterial({ color: 0xffd4a9, toneMapped: false });
    const slats = new T.InstancedMesh(new T.BoxGeometry(.062,6,.12), frame, 16);
    const strips = new T.InstancedMesh(new T.BoxGeometry(.03,5,.04), lamp, 2);
    const shift = new T.Matrix4();
    for (let side = 0; side < 2; side++) {
      const sign = side ? 1 : -1;
      for (let i = 0; i < 8; i++) {
        slats.setMatrixAt(side*8+i, shift.makeTranslation(sign * (1.78 + i * .105), 3, -3.23));
      }
      strips.setMatrixAt(side, shift.makeTranslation(sign * 1.65, 2.52, -3.18));
    }
    room.add(slats, strips);
    const logo = createMallBrand(1.82).children[0];
    logo.position.set(-0.34, 1.71, -3.08);
    room.add(logo);
  }
  scene.add(new T.HemisphereLight(0xd5eaff, 0x915c50, 1.4));
  const main = new T.DirectionalLight(0xffe9cd, 2.1);
  main.position.set(-3, 6, 3);
  const wash = new T.PointLight(0x67deff, 5, 4);
  wash.position.set(0, 2, -2);
  room.add(wash);
  scene.add(main);
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 4096; i++) {
    const u = ((i % 64) - 31.5) / 32,
      v = (Math.floor(i / 64) - 31.5) / 32;
    pixels.set(
      [255, 255, 255, Math.round(255 * (1 - T.MathUtils.smoothstep(u ** 4 + v ** 4, 0.025, 1)))],
      4 * i
    );
  }
  const shadowMap = new T.DataTexture(pixels, 64, 64);
  shadowMap.magFilter = T.LinearFilter;
  shadowMap.needsUpdate = true;
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: shadowMap,
      color: 0x080609,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.001;
  scene.add(shadow);
  function select(index: number) {
    if (disposed || selected === index || !place.games[index]) return;
    selected = index;
    pending?.abort();
    floor?.dispose();
    floor = undefined;
    shadow.visible = false;
    dirty = true;
    onStatus?.('loading');
    pending = new AbortController();
    const signal = pending.signal;
    const { slug } = place.games[index];
    const tennis = slug === 'tennisroyal';
    const outside = place.outdoor || tennis ||
      (slug === 'kartroyale' && (place.id === 'skenderbej' || place.id === 'mother'));
    if (outside && (!terrace || courtBackdrop!==tennis)) {
      if(terrace)releaseTree(terrace);
      courtBackdrop=tennis;
      terrace = outdoorSetting(()=>{dirty=true;},tennis);
      scene.add(terrace);
    }
    if (terrace) {
      terrace.visible = outside;
      terrace.position.y = tennis ? -.085 : 0;
    }
    room.visible = !outside;
    scene.background = new T.Color(outside ? 0xb0d5eb : 0x111822);
    void loadGameFloor(slug, signal, () => {
      dirty = true;
    }, undefined, place.id === 'liqeni-clay')
      .then((next) => {
        if (signal.aborted) {
          next.dispose();
          return;
        }
        onStatus?.('ready');
        floor = next;
        scene.add(next.root);
        shadow.scale.set(next.width * 1.36, next.depth * 1.26, 1);
        shadow.visible = !tennis;
        dirty = true;
      })
      .catch(() => {
        if (!signal.aborted) onStatus?.('error');
      });
  }
  select(place.games[initialStation] ? initialStation : 0);
  return {
    select,
    draw(renderer: T.WebGLRenderer, _dt: number, _reduced: boolean) {
      if (disposed) return;
      renderer.getDrawingBufferSize(size);
      if (!size.x || !size.y || (!dirty && width === size.x && height === size.y)) return;
      width = size.x;
      height = size.y;
      dirty = false;
      camera.aspect = width / height;
      const depth = floor?.depth ?? 2.5,
        span = floor?.width ?? 2;
      const distance = Math.max(
        2.75,
        depth * 0.82 + 0.98,
        (span * 1.13 + depth * 0.14) / camera.aspect + depth * 0.41
      );
      if (place.games[selected].slug === 'tennisroyal') {
        const range = Math.max(44, distance);
        camera.position.set(range * .17, range * .8, range * .68);
        camera.lookAt(0, 0, 4);
      } else {
        camera.position.set(0.1 * distance, 0.8 + distance * 0.56, distance * 0.81);
        camera.lookAt(0, 0.61, 0);
      }
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      pending?.abort();
      floor?.dispose();
      releaseTree(scene);
    }
  };
}

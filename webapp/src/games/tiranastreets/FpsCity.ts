import {upperWindowCentres} from '../tirana-city-source/centralStoreys.mjs';
import {coversCrossing} from '../tirana-street-detail/sharedRoadDetails.mjs';
import {facadeFinish,installUpperGlass,paneCode} from '../tirana-neighbourhood/upperFacade';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {windowBayDimensions} from '../tirana-neighbourhood/wallWindows.mjs';
import {installStreetPlinth} from '../tirana-neighbourhood/streetPlinth';
import {colorCentralFacade} from '../tirana-neighbourhood/districtFacadeTint';
import * as T from 'three';
import {applyWindowLighting} from '../tirana-environment/windowLighting';
import {RealisticFacadeLayer,updateFacadeFallback,updateFacadeShell,type FacadeShellRange} from '../tirana-environment/RealisticFacadeLayer';
import {CITY_RADIUS} from './renderSettings';
import {SkanderbegBuildingLayer} from '../tirana-landmarks/SkanderbegBuildingLayer';
import {ROCK_REPLACEMENT_IDS} from '../tirana-landmarks/skanderbegBuilding.mjs';
import {VisibilityIndex,selectVisibilityBands} from './shared/visibilityIndex.mjs';
import {groundCoverGeometry} from '../tirana-environment/groundCoverGeometry';
import {EnvironmentMaterials} from '../tirana-environment/EnvironmentMaterials';
import {assignBuildingSurfaceGroups} from '../tirana-environment/buildingSurfaceGroups.mjs';
import {facadeTextureUV,facadeTextureVariant,type FacadeTextureVariant} from '../tirana-environment/buildingSurfaceUV.mjs';
import {UrbanRoadCells} from '../tirana-neighbourhood/UrbanRoadCells';
import {allowsFacadeAirConditioner} from '../tirana-city-source/shopfrontClimate.mjs';
import {AgedHousingLayer} from '../tirana-city-source/AgedHousingLayer';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ReferenceFacades } from '../tirana-city-source/ReferenceFacades';
import { REFERENCE_BUILDINGS } from '../tirana-city-source/profiles.mjs';
import {FUEL_CANOPY_IDS} from '../tirana-street-life/fuelCollision.mjs';
import { LANDMARK_REPLACED_IDS } from '../tirana-city-source/landmarkCatalog.mjs';
import { WORLD } from './shared/world.mjs';
import { buildingProfile, polygonContains } from './shared/architecture.mjs';
import { onCarriageway, SIGNALS } from './shared/streetLayout.mjs';
import { StreetVisuals } from './streetVisuals';
import { LandscapeVisuals } from './landscapeVisuals';
import { NativeLandmarkLayer } from '../tirana-landmarks/NativeLandmarkLayer';
import { resolveNativeLandmarks } from '../tirana-landmarks/nativeLocations.mjs';

type Batch = { geometry: T.BufferGeometry; material: T.Material; matrices: T.Matrix4[]; x: number; z: number; detail:boolean; facadeIds:string[]; bayCodes?:number[] };
type Cell = { object: T.Object3D; x: number; z: number; detail: boolean; facadeIds?:string[]; hiddenMatrices?:Map<number,T.Matrix4>; masked?:boolean };
const BASE = '/assets/tirana-streets/';
export const CITY_DETAIL_VISIBILITY = {
  battery: [{radius:180,count:18},{radius:320,count:4},{radius:480,count:2}],
  high: [{radius:300,count:54},{radius:600,count:12},{radius:900,count:6}]
} as const;

/** A city layer, not a second game or renderer. Every static coordinate is in
 * Tirana WORLD metres; the FPS adapter translates this group exactly once. */
export class FpsCity {
  readonly group = new T.Group();
  readonly landmarks = new NativeLandmarkLayer(resolveNativeLandmarks(WORLD).landmarks);
  readonly skanderbegBuilding: SkanderbegBuildingLayer;
  readonly referenceFacades = new ReferenceFacades();
  readonly agedHousing: AgedHousingLayer;
 readonly urbanRoads:UrbanRoadCells;
  private cells: Cell[] = [];
  private cellViewer = {x: Infinity, z: Infinity};
  private cellBattery?: boolean;
  private detailIndex = new VisibilityIndex<Cell>([]);
  private cellDirection = new T.Vector3();
  private lastCellDirection = new T.Vector3();
  private cellCameraPosition = new T.Vector3(Infinity,Infinity,Infinity);
  private cellProjectionWidth = 0;
  private cellProjectionHeight = 0;
  private cellFrustum = new T.Frustum();
  private cellProjection = new T.Matrix4();
  private cellBounds = new T.Sphere();
  readonly realisticFacades:RealisticFacadeLayer;
  private facadeVersion=-1;
  private facadeShells:{geometry:T.BufferGeometry;ranges:FacadeShellRange[];saved:Map<string,Float32Array>}[]=[];
  private facadeId:string|undefined;
  private batches = new Map<string, Batch>();
  private materials = new Map<string, T.MeshStandardMaterial>();
  private textures = new Set<T.Texture>();
  private box = new T.BoxGeometry(1, 1, 1);
  private dummy = new T.Object3D();
  private streets?: StreetVisuals;
  readonly landscape: LandscapeVisuals;
  private surfaceMaterials: EnvironmentMaterials;
  private disposed = false;
  private draco?: DRACOLoader;
  private fallbackPavements = new T.Group();
  private trees: { x: number; z: number }[] = [];
  readonly ready: Promise<void>;

  constructor(private loadAssets = true, private raceClearance?: (x:number,z:number,pad:number)=>boolean) {
    this.skanderbegBuilding = new SkanderbegBuildingLayer(loadAssets);
    this.agedHousing = new AgedHousingLayer(undefined, loadAssets, this.raceClearance);
    this.urbanRoads=new UrbanRoadCells(loadAssets);this.group.add(this.urbanRoads.group);
    this.group.add(this.agedHousing.group);
    this.group.name = 'Tirana mapped city';
    this.group.userData = { source: WORLD.source, attribution: WORLD.attribution,
      buildings: WORLD.buildings.length, roads: WORLD.roads.length, assetErrors: [] as string[] };
    this.surfaceMaterials = new EnvironmentMaterials(loadAssets);
    this.landscape = new LandscapeVisuals(loadAssets, this.raceClearance);
    this.group.add(this.landscape.group);
    const facadeExcluded=new Set([...resolveNativeLandmarks(WORLD).landmarks.map(l=>String(l.buildingId)),...ROCK_REPLACEMENT_IDS,...Object.keys(REFERENCE_BUILDINGS),...LANDMARK_REPLACED_IDS,...FUEL_CANOPY_IDS,...AGED_HOUSING_IDS]);
    this.realisticFacades=new RealisticFacadeLayer(WORLD,facadeExcluded,loadAssets,this.raceClearance);
    this.group.add(this.realisticFacades.group);
    this.surfaces();
    this.buildings();
    this.square();
    this.flush();
    this.detailIndex = new VisibilityIndex(this.cells.filter(cell=>cell.detail));
    this.group.add(this.landmarks.group, this.referenceFacades.group, this.skanderbegBuilding.group);
    this.ready = loadAssets ? Promise.all([this.loadFixtures(),this.realisticFacades.ready]).then(()=>{}) : Promise.resolve();
  }

  private material(color: number, glass = false) {
    const key = `${color}:${glass}`;
    if (!this.materials.has(key)) this.materials.set(key, new T.MeshStandardMaterial({
      color, roughness: glass ? .27 : .87, metalness: glass ? .45 : 0
    }));
    const material=this.materials.get(key)!;
    if(glass)material.userData.environmentWindow=true;
    return material;
  }
  private mesh(geometry: T.BufferGeometry, material: T.Material, parent: T.Object3D = this.group) {
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  private polygon(points: number[][], height: number, y: number, variant?:FacadeTextureVariant|null) {
    const shape = new T.Shape(points.map(p => new T.Vector2(p[0], -p[1])));
    const geo = height ? new T.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, steps: 1 }) : new T.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, y, 0);
    const pos = geo.getAttribute('position'), uv = geo.getAttribute('uv'), normal = geo.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      const [u, v] = facadeTextureUV(pos.getX(i), pos.getY(i), pos.getZ(i),
        normal.getX(i), normal.getY(i), normal.getZ(i), height ? (Math.abs(normal.getY(i)) > .5 ? 4 : 2.2) : 5, variant);
      uv.setXY(i, u, v);
    }
    return geo;
  }
  private strip(a: number[], b: number[], w: number, y: number) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const geo = new T.PlaneGeometry(w, Math.hypot(dx, dz) + .1);
    geo.rotateX(-Math.PI / 2); geo.rotateY(Math.atan2(dx, dz));
    geo.translate((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
    const p = geo.getAttribute('position'), uv = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 6, p.getZ(i) / 6);
    return geo;
  }
  private merge(parts: T.BufferGeometry[], material: T.Material, parent: T.Object3D = this.group) {
    if (!parts.length) return;
    const geo = mergeGeometries(parts, false);
    parts.forEach(g => g.dispose());
    if (geo) return this.mesh(geo, material, parent);
  }
  private instance(x: number, y: number, z: number, w: number, h: number, d: number,
    material: T.Material, yaw = 0, detail = true, bayCode = 0) {
    const cx = Math.floor(x / 100) * 100 + 50, cz = Math.floor(z / 100) * 100 + 50;
    const key = `${cx}:${cz}:${material.uuid}:${detail}`;
    if (!this.batches.has(key)) this.batches.set(key, { geometry: this.box, material, matrices: [], x: cx, z: cz,detail,facadeIds:[] });
    this.dummy.position.set(x, y, z); this.dummy.rotation.set(0, yaw, 0); this.dummy.scale.set(w, h, d);
    this.dummy.updateMatrix();
    const batch = this.batches.get(key)!;
    batch.matrices.push(this.dummy.matrix.clone());
    batch.facadeIds.push(this.facadeId||'');
    if(material.userData.upperGlass)(batch.bayCodes??=[]).push(bayCode);
  }
  private flush() {
    for (const [key, b] of this.batches) {
      // Keep each cell's instance codes off the shared box used for trim.
      const geometry = b.bayCodes ? b.geometry.clone() : b.geometry;
      if(b.bayCodes)geometry.setAttribute('cityBay',new T.InstancedBufferAttribute(new Uint8Array(b.bayCodes),1));
      const mesh = new T.InstancedMesh(geometry, b.material, b.matrices.length);
      b.matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.computeBoundingSphere();
      this.group.add(mesh);
      this.cells.push({ object: mesh, x: b.x, z: b.z, detail: b.detail,facadeIds:b.facadeIds,hiddenMatrices:b.facadeIds.some(Boolean)?new Map():undefined });
    }
    this.batches.clear();
  }
  private surfaces() {
    const areaMaterial=this.surfaceMaterials.create('concrete_pavement');
    const parkMaterial=this.surfaceMaterials.create('grass_path_2',0xb2bc9e,true);
    for (const [polygons,kind,material] of [[WORLD.areas,'plaza',areaMaterial],[WORLD.parks,'grass',parkMaterial]] as const) {
      for (const p of polygons) {
        const geometry=groundCoverGeometry(p,kind);
        if(geometry) this.mesh(geometry,material);
      }
    }
    const paint = this.material(0xe5e2d4), markings: T.BufferGeometry[] = [];
    for (const r of WORLD.roads) {
      if(r.neighbourhood || r.tunnel)continue;
      const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], length = Math.hypot(dx, dz);
      if (length < .05) continue;
      // UrbanRoadCells owns asphalt and clipped pedestrian surfaces.
      if (r.walk) continue;

      if (r.w >= 6) for (let d = 4; d < length - 4; d += 7) {
        const x = r.a[0] + dx * d / length, z = r.a[1] + dz * d / length;
        // Keep paint out of intersections and pedestrian crossing approaches.
        if (SIGNALS.some(s => Math.hypot(s.x - x, s.z - z) < 7)) continue;
        const a=[x,z],b=[x + dx * 2.5 / length, z + dz * 2.5 / length];
        if (r.bridge || !coversCrossing(a,b,.12,.1)) markings.push(this.strip(a,b,.12,.102));
      }
    }
    this.group.add(this.fallbackPavements);
    this.merge(markings, paint);
    // Small ornamental pools remain at their original datum. Landscape owns all waterways.
    for(const water of WORLD.water) if(Array.isArray(water)) this.mesh(this.polygon(water,0,.075),this.material(0x557a70));

  }
  private facadeMaterial(color: number) {
    const key = `facade:${color}`;
    if (!this.materials.has(key)) {
      // Reuse the bundled CC0 material already used by the glTF neighbourhood.
      // Keep trim/glass materials separate and retain mapped palette/footprints.
      const material = this.surfaceMaterials.create('plastered_wall_02', color, true);
      material.normalScale.set(.18, .18);
      material.vertexColors = true;
      installStreetPlinth(material);
      this.materials.set(key, material);
    }
    return this.materials.get(key)!;
  }
  private buildings() {
    const overlapsShop = this.agedHousing.overlapsShop;
    // Existing CC0 rough concrete for caps; plaster belongs on vertical walls.
    const roofMaterial = this.surfaceMaterials.create('rough_concrete', 0xb9b7af);
    const replaced = new Set(resolveNativeLandmarks(WORLD).landmarks.map(l => l.buildingId));
    const shells = new Map<string, { parts: T.BufferGeometry[]; ids:string[]; material: T.Material; x: number; z: number }>();
    const glass = installUpperGlass(this.material(0x355560, true)), dark = this.material(0x4e514b), shutters = this.material(0x64776a);
    for (const b of WORLD.buildings) {
      if(b.neighbourhood)continue; // Shared Blender/mapped-neighbourhood layer.
      if (replaced.has(String(b.id)) || ROCK_REPLACEMENT_IDS.has(String(b.id)) || REFERENCE_BUILDINGS[b.id] || LANDMARK_REPLACED_IDS.has(String(b.id)) || FUEL_CANOPY_IDS.has(String(b.id))) continue;
      this.facadeId=undefined;
      const p = buildingProfile(b), height = p.height ?? b.h;
      const cx = b.p.reduce((s, v) => s + v[0], 0) / b.p.length, cz = b.p.reduce((s, v) => s + v[1], 0) / b.p.length;
      const key = `${Math.floor(cx / 140)}:${Math.floor(cz / 140)}:${p.color}`;
      if (!shells.has(key)) shells.set(key, { parts: [], ids:[], material: this.facadeMaterial(p.color), x: cx, z: cz });
      const character = cityFacadeCharacter(b);
      const finish = facadeFinish(b,character);
      const shell = this.polygon(b.p, height, 0, facadeTextureVariant(b.id,character?.id));
      colorCentralFacade(shell, b, p.color);
      shells.get(key)!.parts.push(shell);
      shells.get(key)!.ids.push(String(b.id));
      if(AGED_HOUSING_IDS.has(String(b.id)))continue;
      this.facadeId=this.realisticFacades.eligibleIds.has(String(b.id))?String(b.id):undefined;
      const trim = this.material(p.trim);
      const centres = upperWindowCentres(b,p.floor,height-.8,p.floor);
      for (let i = 0; i < b.p.length; i++) {
        const a = b.p[i], c = b.p[(i + 1) % b.p.length], dx = c[0] - a[0], dz = c[1] - a[1], length = Math.hypot(dx, dz);
        if (length < 2.5) continue;
        const yaw = -Math.atan2(dz, dx), ux = dx / length, uz = dz / length;
        let nx = -uz, nz = ux;
        const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
        if (polygonContains(mx + nx * .3, mz + nz * .3, b.p)) { nx *= -1; nz *= -1; }
        this.instance(mx + nx * .05, height + .12, mz + nz * .05, length, .24, .35, trim, yaw, false);
        const ribbon = p.style === 'hotel' || p.style === 'tower';
        for (let row = 0; row < centres.length; row++) {
          const y = centres[row];
          if (ribbon) {
            this.instance(mx + nx * .1, y, mz + nz * .1, length - .6, 1.45, .14, glass, yaw);
            for (let d = 1.2; d < length; d += 2) this.instance(a[0] + ux * d + nx * .2, y, a[1] + uz * d + nz * .2, .09, 1.6, .14, trim, yaw);
            continue;
          }
          const bays = character ? windowBayDimensions(length, character) : null;
          const columns = bays ? bays.columns : Math.max(1, Math.floor(length / (p.style === 'bank' ? 4.2 : 3.4)));
          for (let j = 0; j < columns; j++) {
            const d = (j + .5) * length / columns, x = a[0] + ux * d, z = a[1] + uz * d;
            const w = bays ? bays.glassWidth : Math.min(p.window, length / columns - .7), h = p.style === 'bank' ? 2.7 : 1.55;
            if (y - h / 2 - .21 < 3.65 && overlapsShop(b.id,x,z,nx,nz,w+.6)) continue;
            this.instance(x + nx * .08, y, z + nz * .08, w + .25, h + .3, .17, trim, yaw);
            this.instance(x + nx * .18, y, z + nz * .18, w, h, .12, glass, yaw, true, paneCode(finish,j,row));
            this.instance(x + nx * .28, y - h / 2 - .15, z + nz * .28, w + .4, .12, .52, trim, yaw);
            if (p.style === 'residential' && j % 3 === 1 && y < 23) {
              // Open metal balcony rails and localized air conditioners.
              this.instance(x + nx * .55, y - .94, z + nz * .55, w + .6, .13, 1, trim, yaw);
              this.instance(x + nx, y - .45, z + nz, w + .6, .045, .045, dark, yaw);
              for (let k = -2; k <= 2; k++) this.instance(x + nx + ux * k * .3, y - .65, z + nz + uz * k * .3, .04, .52, .04, dark, yaw);
              if(allowsFacadeAirConditioner(b,y-.64,height>8&&length>9?3.2:0))
                this.instance(x + ux * 1.1 + nx * .35, y - .4, z + uz * 1.1 + nz * .35, .62, .48, .5, shutters, yaw);
            }
          }
        }
        // Shopfronts follow each mapped wall; they do not square off courtyards.
        if (height > 8 && length > 9 && p.style === 'residential' &&
            !overlapsShop(b.id,mx,mz,nx,nz,Math.min(7,length-1))) {
          this.instance(mx + nx * .15, 1.35, mz + nz * .15, Math.min(6, length - 2), 2.4, .15, glass, yaw);
          this.instance(mx + nx * .65, 2.8, mz + nz * .65, Math.min(7, length - 1), .17, 1.2, shutters, yaw);
        }
        if (p.style === 'culture' && nx < -.8 && length > 40) {
          for (let d = 2; d < length - 1; d += 5) {
            const x = a[0] + ux * d + nx * 1.2, z = a[1] + uz * d + nz * 1.2;
            this.instance(x, 6, z, .65, 12, .8, trim, yaw, false);
          }
          this.instance(mx + nx, 12.5, mz + nz, length, 1.1, 3, trim, yaw, false);
        }
      }
      if (p.style === 'residential' && height < 45) {
        this.instance(cx, height + .7, cz, 2.5, 1.4, 2, dark, 0);
      }
    }
    this.facadeId=undefined;
    for (const b of shells.values()) {
      let start=0;
      const ranges=b.parts.map((part,i)=>{const range={id:b.ids[i],start,count:part.getAttribute('position').count};start+=range.count;return range;}).filter(r=>this.realisticFacades.eligibleIds.has(r.id));
      const geometry = mergeGeometries(b.parts, false);
      if(geometry&&ranges.length){(geometry.getAttribute('position') as T.BufferAttribute).setUsage(T.DynamicDrawUsage);this.facadeShells.push({geometry,ranges,saved:new Map()});}
      b.parts.forEach(part => part.dispose());
      const mesh = geometry ? new T.Mesh(assignBuildingSurfaceGroups(geometry), [b.material, roofMaterial]) : undefined;
      if (mesh) { mesh.receiveShadow = true; this.group.add(mesh); }
      if (mesh) { mesh.castShadow = true; this.cells.push({ object: mesh, x: b.x, z: b.z, detail: false }); }
    }
  }
  private square() {
    // Architect's renovated pedestrian plaza. Reuse the mapped area outline;
    // do not overlay a road or invent a rectangular collision boundary.
    const plaza = WORLD.areas.filter(p => polygonContains(-35, -100, p));
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    const colors = ['#b9b4a7', '#d2cbb9', '#b7b9b0', '#c4b8a5', '#b1aca3', '#c8c7bd'];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      ctx.fillStyle = colors[(x * 7 + y * 11) % colors.length]; ctx.fillRect(x * 32, y * 32, 32, 32);
      ctx.strokeStyle = '#99978d'; ctx.lineWidth = .65; ctx.strokeRect(x * 32, y * 32, 32, 32);
    }
    const texture = new T.CanvasTexture(canvas); texture.wrapS = texture.wrapT = T.RepeatWrapping; texture.colorSpace = T.SRGBColorSpace;
    this.textures.add(texture);
    const material = new T.MeshStandardMaterial({ map: texture, roughness: .83 });
    for (const p of plaza) this.mesh(this.polygon(p, 0, .098), material);
    const iron = this.material(0x272e2a), stone = this.material(0xc3beb0);
    // Furniture on the north pedestrian edge, outside buildings and roads.
    for (let x = -100; x <= -30; x += 10) {
      const z = -225;
      if (onCarriageway(x, z, .7) || WORLD.buildings.some(b => polygonContains(x, z, b.p))) continue;
      this.instance(x, .5, z, .15, 1, .15, iron);
      if (x % 20 === 0) {
        this.instance(x, .42, z + 5, 3.2, .2, .8, stone);
        this.instance(x - 1, .2, z + 5, .4, .4, .65, stone);
        this.instance(x + 1, .2, z + 5, .4, .4, .65, stone);
        this.instance(x, 3.2, z - 3, .12, 6.4, .12, iron);
        for (let i = 0; i < 3; i++) this.instance(x + .35 * (i % 2 ? -1 : 1), 5 + i * .6, z - 3, .65, .12, .2, stone);
      }
    }
  }
  private async loadFixtures() {
    this.draco = new DRACOLoader().setDecoderPath(BASE + 'draco/').setWorkerLimit(1);
    const loader = new GLTFLoader().setDRACOLoader(this.draco);
    const results = await Promise.allSettled(['street-furniture', 'street-kit'].map(name => loader.loadAsync(BASE + name + '.glb')));
    if (this.disposed || results.some(r => r.status === 'rejected')) {
      for (const r of results) if (r.status === 'fulfilled') disposeObject(r.value.scene);
      if (!this.disposed) this.group.userData.assetErrors.push('street fixtures');
      return;
    }
    const [furniture, kit] = results.map(r => (r as PromiseFulfilledResult<Awaited<ReturnType<GLTFLoader['loadAsync']>>>).value);
    furniture.scene.add(kit.scene);
    this.streets = new StreetVisuals(furniture.scene, this.trees, this.raceClearance);
    this.group.add(this.streets.group);
    // Shared streamed pavements remain the sole surface owner.
  }
  setNightWindows() {
    for(const material of this.materials.values()){
      if(!(material instanceof T.MeshStandardMaterial)||!material.userData.environmentWindow)continue;
      applyWindowLighting(material);
      material.emissive.set('#ffe3b0');
      material.emissiveIntensity=1.15;
    }
  }
  update(camera: T.Vector3, time: number, battery: boolean, viewCamera?: T.PerspectiveCamera, lighting?: {hour:number;night:number;daylight:number}) {
    this.realisticFacades.update(camera,battery);
    if(viewCamera)viewCamera.getWorldDirection(this.cellDirection);
    const viewChanged=!!viewCamera&&(this.cellDirection.distanceToSquared(this.lastCellDirection)>.0025||
      viewCamera.position.distanceToSquared(this.cellCameraPosition)>16||viewCamera.projectionMatrix.elements[0]!==this.cellProjectionWidth||viewCamera.projectionMatrix.elements[5]!==this.cellProjectionHeight);
    if (this.facadeVersion!==this.realisticFacades.version || viewChanged || this.cellBattery !== battery || (camera.x-this.cellViewer.x)**2 + (camera.z-this.cellViewer.z)**2 > 16) {
      if(this.facadeVersion!==this.realisticFacades.version){
        for(const shell of this.facadeShells)updateFacadeShell(shell.geometry,shell.ranges,this.realisticFacades.activeIds,shell.saved);
        for(const cell of this.cells){
          if(!cell.facadeIds||!cell.hiddenMatrices)continue;
          const masked=cell.facadeIds.some(id=>id&&this.realisticFacades.activeIds.has(id));
          if(!masked&&!cell.masked)continue;
          const mesh=cell.object as T.InstancedMesh;
          updateFacadeFallback(mesh,cell.facadeIds,this.realisticFacades.activeIds,cell.hiddenMatrices);
          cell.masked=masked;
        }
      }
      this.facadeVersion=this.realisticFacades.version;
      this.cellViewer = {x: camera.x, z: camera.z}; this.cellBattery = battery;
      if(viewCamera){
        this.lastCellDirection.copy(this.cellDirection);this.cellCameraPosition.copy(viewCamera.position);
        this.cellProjectionWidth=viewCamera.projectionMatrix.elements[0];this.cellProjectionHeight=viewCamera.projectionMatrix.elements[5];
        viewCamera.updateMatrixWorld();this.group.updateWorldMatrix(true,false);
        this.cellProjection.multiplyMatrices(viewCamera.projectionMatrix,viewCamera.matrixWorldInverse);
        // Cells are authored in WORLD coordinates. Transform the frustum into
        // this layer once, including the FPS host's city-origin translation.
        this.cellProjection.multiply(this.group.matrixWorld);
        this.cellFrustum.setFromProjectionMatrix(this.cellProjection);
      }
      const bands=CITY_DETAIL_VISIBILITY[battery?'battery':'high'];
      const detailed=new Set(selectVisibilityBands(this.detailIndex.query(camera,bands[bands.length-1].radius,cell=>{
        if(!viewCamera)return true;
        const mesh=cell.object as T.InstancedMesh;
        this.cellBounds.copy(mesh.boundingSphere!).applyMatrix4(mesh.matrix);
        return this.cellFrustum.intersectsSphere(this.cellBounds);
      }),bands).map(candidate=>candidate.item));
      for (const cell of this.cells) {
        const d2 = (camera.x-cell.x)**2 + (camera.z-cell.z)**2;
        // Keep cheap, already-batched landmark masses as far as the streamed
        // city. Small ornaments and shadows retain their local budgets.
        const radius = battery ? CITY_RADIUS.battery : CITY_RADIUS.high;
        cell.object.visible = cell.detail ? detailed.has(cell) : d2 < radius * radius;
        if (cell.object instanceof T.Mesh) cell.object.castShadow = !battery && d2 < 95 * 95;
      }
      this.group.userData.visibleDetailCells=detailed.size;
      this.group.userData.detailRadius=bands[bands.length-1].radius;
    }
    this.streets?.update(camera, time, battery ? 'battery' : 'high');
    this.landscape?.update(camera, time, battery, lighting);
    this.landmarks.setBatteryMode(battery);
    this.skanderbegBuilding.update(camera,battery);
    this.referenceFacades.update(camera, battery, lighting?.night);
    this.agedHousing.update(time, camera, battery);this.urbanRoads.update(time,camera,battery);
  }
  dispose() {
    if(this.disposed)return;
    this.disposed = true;
    this.realisticFacades.dispose();
    this.surfaceMaterials.dispose();
    this.referenceFacades.dispose();
    this.agedHousing.dispose();this.urbanRoads.dispose();
    this.draco?.dispose();
    this.streets?.dispose(); this.landscape?.dispose(); this.landmarks.dispose();this.skanderbegBuilding.dispose();
    disposeObject(this.group);
    this.textures.forEach(t => t.dispose()); this.box.dispose();
    this.group.removeFromParent(); this.group.clear();
  }
}

export function disposeObject(group: T.Object3D) {
  const geometry = new Set<T.BufferGeometry>(), materials = new Set<T.Material>(), textures = new Set<T.Texture>();
  group.traverse(o => {
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points) {
      geometry.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
    }
  });
  for (const m of materials) for (const v of Object.values(m)) if (v instanceof T.Texture) textures.add(v);
  geometry.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); textures.forEach(t => t.dispose());
}

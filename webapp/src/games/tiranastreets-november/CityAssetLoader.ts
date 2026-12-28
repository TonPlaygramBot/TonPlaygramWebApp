import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js';
import {KTX2Loader} from 'three/examples/jsm/loaders/KTX2Loader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {cityAssetBytes,loadCityAssetBytes} from './cityAssetBytes.mjs';

/** Original glTF scenes share one bounded codec pool per streaming owner. */
export class CityAssetLoader extends GLTFLoader {
  private draco = new DRACOLoader().setDecoderPath('/vendor/three/examples/jsm/libs/draco/gltf/').setWorkerLimit(1);
  private basis = new KTX2Loader().setTranscoderPath('/vendor/three/examples/jsm/libs/basis/').setWorkerLimit(1);
  constructor(private readonly owner?:AbortSignal, private readonly queue:'normal'|'nearby'='normal') {
    super();
    this.setDRACOLoader(this.draco);
    this.setMeshoptDecoder(MeshoptDecoder);
  }
  configure(renderer: T.WebGLRenderer) {
    this.basis.detectSupport(renderer);
    this.setKTX2Loader(this.basis);
  }
  override async loadAsync(url:string,onProgress?:(event:ProgressEvent)=>void) {
    // Keep GLTFLoader's ordinary path for JSON models and callers that need
    // incremental progress. GLBs share only compressed bytes across owners.
    if(!/\.glb(?:[?#]|$)/i.test(url)||onProgress)return super.loadAsync(url,onProgress);
    const resolved=new URL(this.path+url,typeof window==='undefined'?'http://localhost/':window.location.href);
    const bytes=await loadCityAssetBytes(resolved.href,{
      signal:this.owner,priority:this.queue==='nearby'||resolved.pathname.endsWith('/city.glb')
    });
    // The owner can exit while a ready-cache promise is awaiting its turn.
    if(this.owner?.aborted)throw new DOMException('City scene closed','AbortError');
    try {
      return await this.parseAsync(bytes,this.resourcePath||new URL('.',resolved).href);
    } catch (error) {
      if (!this.owner?.aborted && error instanceof SyntaxError && resolved.pathname==='/assets/tirana-streets/city.glb') {
        cityAssetBytes.rejectParsedBytes(resolved.href,bytes);
      }
      throw error;
    }
  }
  dispose() { this.draco.dispose(); this.basis.dispose(); }
}

/** Improve oblique sampling without modifying authored glTF texture data.
 * The static city can opt into fewer taps on scalar PBR maps while keeping
 * facade colour and normal detail sharp; other streaming owners are unchanged. */
export function prepareCityAssetTextures(
  root: T.Object3D,
  maxAnisotropy = 1,
  { scalarMapLimit }: { scalarMapLimit?: number } = {},
) {
  const full = Math.max(1, Math.min(8, Number.isFinite(maxAnisotropy) ? maxAnisotropy : 1));
  const scalar = scalarMapLimit === undefined || !Number.isFinite(scalarMapLimit)
    ? full : Math.max(1, Math.min(full, scalarMapLimit));
  const bySource = new Map<T.Texture['source'], number>();
  const textures = new Set<T.Texture>();
  const materials = new Set<T.Material>();
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (materials.has(material)) continue;
      materials.add(material);
      for (const [slot, texture] of Object.entries(material)) {
        if (!(texture instanceof T.Texture)) continue;
        if (scalarMapLimit !== undefined && (
          texture.magFilter === T.NearestFilter ||
          (texture.minFilter !== T.NearestMipmapLinearFilter && texture.minFilter !== T.LinearMipmapLinearFilter) ||
          (!texture.generateMipmaps && texture.mipmaps.length < 2)
        )) continue;
        textures.add(texture);
        if (scalar === full) continue;
        const scalarSlot = slot === 'roughnessMap' || slot === 'metalnessMap' || slot === 'aoMap';
        // A texture or UV-transform clone shared with a visible-detail slot
        // takes the higher value to avoid a second GPU sampler/cache key.
        bySource.set(texture.source, Math.max(bySource.get(texture.source) ?? 1, scalarSlot ? scalar : full));
      }
    }
  });
  for (const texture of textures) {
    const anisotropy = bySource.get(texture.source) ?? full;
    if (texture.anisotropy === anisotropy) continue;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }
}

/** The city GLB stays attached for the lifetime of the scene. Borrow its
 * prepared samplers directly whenever they already match the shell UVs.
 * Only independent UV overrides belong to the replaceable facade palette.
 * Retain the prepared anisotropy: changing it on a roughness clone would
 * make WebGLTextures upload another copy of the same mip chain. */
export function applyCityShellMaps(
  material: T.MeshStandardMaterial,
  surface: T.MeshStandardMaterial,
  worldTextures: Set<T.Texture>,
) {
  for (const key of ['map', 'normalMap', 'roughnessMap'] as const) {
    const original = surface[key];
    if (!original) continue;
    if (original.wrapS === T.RepeatWrapping && original.wrapT === T.RepeatWrapping &&
        original.repeat.x === 1 && original.repeat.y === 1) {
      material[key] = original;
      continue;
    }
    const texture = original.clone();
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(1, 1);
    material[key] = texture;
    worldTextures.add(texture);
  }
  material.normalScale.set(0.45, 0.45);
  material.roughness = 0.85;
  material.needsUpdate = true;
}

import {Source, type WebGLRenderer, type MeshStandardMaterial, type SkinnedMesh} from 'three';
import {GLTFLoader, type GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js';
import {KTX2Loader} from 'three/examples/jsm/loaders/KTX2Loader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** One codec pool per visual owner. Decoders are copied from the locked Three
 * package by the existing prebuild, so models never depend on a third-party CDN. */
export class HumanModelLoader extends GLTFLoader {
  private draco=new DRACOLoader().setDecoderPath('/vendor/three/examples/jsm/libs/draco/gltf/').setWorkerLimit(2);
  private basis=new KTX2Loader().setTranscoderPath('/vendor/three/examples/jsm/libs/basis/').setWorkerLimit(2);
  constructor(){
    super();
    this.setDRACOLoader(this.draco);
    this.setMeshoptDecoder(MeshoptDecoder);
    this.register(() => ({name:'TPG_TuriBodyNormals', afterRoot:prepareTuriBodyNormals}));
  }
  configure(renderer:WebGLRenderer){this.basis.detectSupport(renderer);this.setKTX2Loader(this.basis);}
  dispose(){this.draco.dispose();this.basis.dispose();}
}

const BODY_ATLAS = 'Turi black uniform, bare hands and UÇK shirt';
const SIDE = 768;

/**
 * The shipped body atlas has black padding. A black normal texel decodes to
 * (-1,-1,-1), so bilinear filtering actually turns the light away from the
 * viewer at each UV split. Replace padding with neutral tangent normals
 * BEFORE generating mipmaps. Do not smooth UVs or bones across fingers.
 */
export function fillTuriNormalGutters({data, width, height}: ImageData) {
  const stride = width * 4;
  const neutral = (i: number) => {
    data[i] = data[i + 1] = 128;
    data[i + 2] = 255;
  };
  // This map's gutters have blue < 96 (decoded Z < -0.24). Also cover the
  // one-texel antialiased edge. Leave authored slopes away from gutters and
  // near-flat detail along their edges intact. Two passes keep the original
  // gutter mask available without a second copy or cascading blur.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * stride + x * 4;
      if (data[i + 2] < 96 || data[i + 2] >= 246) continue;
      const right = Math.min(width - 1, x + 1);
      const bottom = Math.min(height - 1, y + 1);
      outer: for (let row = Math.max(0, y - 1); row <= bottom; row++) {
        for (let col = Math.max(0, x - 1); col <= right; col++) {
          if (data[row * stride + col * 4 + 2] < 96) {
            neutral(i);
            break outer;
          }
        }
      }
    }
  }
  for (let i = 0; i < data.length; i += 4) if (data[i + 2] < 96) neutral(i);
}

/** Run once on a freshly decoded Turi template before skeleton/material cloning.
 * Its head has a different normal map with the same name and dimensions. */
export function prepareTuriBodyNormals({parser, scene}: GLTF) {
  if (typeof document === 'undefined' || parser.json.images?.[1]?.name !== BODY_ATLAS) return null;
  scene.traverse(node => {
    const mesh = node as SkinnedMesh;
    if (!mesh.isSkinnedMesh || Array.isArray(mesh.material)) return;
    const material = mesh.material as MeshStandardMaterial;
    if (material.name !== 'model' || material.map?.name !== BODY_ATLAS) return;
    const texture = material.normalMap;
    if (texture?.name !== 'texture_normal' || texture.userData.turiGuttersFilled) return;
    const image = texture.image as ImageBitmap | HTMLImageElement | null;
    if (image?.width !== SIDE || image.height !== SIDE) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIDE;
      const context = canvas.getContext('2d', {willReadFrequently: true});
      if (!context) return;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, SIDE, SIDE);
      fillTuriNormalGutters(pixels);
      context.putImageData(pixels, 0, 0);
      // Reuse the owned Texture (sampler, orientation, colour space and
      // disposal). An existing source or bitmap may be shared by the loader.
      texture.source = new Source(canvas);
      texture.needsUpdate = true;
      texture.userData.turiGuttersFilled = true;
    } catch {
      // An unreadable canvas must never prevent a match from starting.
    }
  });
  return null;
}

import {DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGFormat,
  type MeshStandardMaterial, type WebGLRenderer} from 'three';
import {MASK_RG, MASK_SIDE} from './asphaltMask.generated';
import {ASPHALT_WEAR_GLSL} from './asphaltWear.mjs';

type Program = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
const masks = new WeakMap<MeshStandardMaterial, DataTexture>();

// One mipmapped RG8 field per active asphalt material. The standard map
// flags already distinguish the first paint before the street scan arrives.
export function asphaltWearShader(material: MeshStandardMaterial, shader: Program, renderer: WebGLRenderer) {
  const caps = renderer?.capabilities;
  if (!material.roughnessMap || !caps?.isWebGL2 || caps.precision !== 'highp' || !(caps.maxTextures >= 16))
    return ASPHALT_WEAR_GLSL;
  let texture = masks.get(material);
  if (!texture) {
    const data = Uint8Array.from(atob(MASK_RG), c => c.charCodeAt(0));
    const field = new DataTexture(data, MASK_SIDE, MASK_SIDE, RGFormat);
    field.name = 'Tirana asphalt binder and aggregate';
    field.wrapS = field.wrapT = RepeatWrapping;
    field.magFilter = LinearFilter;
    field.minFilter = LinearMipmapLinearFilter;
    field.generateMipmaps = true;
    field.needsUpdate = true;
    material.addEventListener('dispose', function release() {
      material.removeEventListener('dispose', release);
      masks.delete(material);
      field.dispose();
    });
    masks.set(material, field);
    texture = field;
  }
  shader.uniforms.tiranaBinder = {value: texture};
  return '\n#define TIRANA_BINDER\nuniform sampler2D tiranaBinder;\nfloat tiranaRunoff=0.;\n' + ASPHALT_WEAR_GLSL;
}

import {ACESFilmicToneMapping, Color, Matrix3, Vector3, type ToneMapping} from 'three';

// r164 applies fog after tone mapping and output conversion for ordinary
// meshes. Match the sky's base horizon in linear display color; Three still
// does the final output-space conversion for the fog uniform.
const rrtInput = new Matrix3().set(
  .59719, .35458, .04823,
  .076, .90834, .01566,
  .0284, .13383, .83777
);
const odtOutput = new Matrix3().set(
  1.60475, -.53108, -.07367,
  -.10208, 1.10813, -.00605,
  -.00327, -.07276, 1.07602
);
const fit = (v: number) =>
  (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081);
const scratch = new Vector3();

export function matchAcesHorizonFog(target: Color, horizon: Color, toneMapping: ToneMapping, exposure: number) {
  if (toneMapping !== ACESFilmicToneMapping) return target.copy(horizon);
  scratch.set(horizon.r, horizon.g, horizon.b).multiplyScalar(exposure / .6).applyMatrix3(rrtInput);
  scratch.set(fit(scratch.x), fit(scratch.y), fit(scratch.z))
    .applyMatrix3(odtOutput).clampScalar(0, 1);
  return target.setRGB(scratch.x, scratch.y, scratch.z);
}

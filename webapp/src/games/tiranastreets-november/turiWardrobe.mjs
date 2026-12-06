// Palette variants of the original clothing only: no character, skeleton,
// face map or asset downloads are changed.
import {readRoyaleWeekly, WEEKLY_TURI_PALETTE} from './battle-royale/royaleWeekly.mjs';
export const TURI_OUTFITS = Object.freeze([
  ['original', 'Original', '#202227', '#1f2125', [0,0,0], [0,0,0]],
  ['navy', 'Midnight navy', '#33496b', '#262c37', [.035,.115,.26], [.025,.044,.075]],
  ['olive', 'Olive field', '#546045', '#403e35', [.13,.19,.065], [.09,.071,.037]],
  ['stone', 'Stone grey', '#6b6462', '#424b54', [.23,.185,.157], [.072,.103,.14]],
].map(([id,label,topSwatch,bottomSwatch,top,bottom]) =>
  Object.freeze({id,label,topSwatch,bottomSwatch,top:Object.freeze(top),bottom:Object.freeze(bottom)})));
export const TURI_OUTFIT_KEY = 'tonplaygram.tirana-streets.turi-outfit.v1';
export const TURI_WEEKLY_OUTFIT=Object.freeze({id:WEEKLY_TURI_PALETTE,label:'Ember terracotta',
  topSwatch:'#8d5645',bottomSwatch:'#373140',top:Object.freeze([.29,.12,.067]),bottom:Object.freeze([.073,.048,.088])});
const earnedChoices=Object.freeze([...TURI_OUTFITS,TURI_WEEKLY_OUTFIT]);
export function availableTuriOutfits(){
  return readRoyaleWeekly().unlocked?earnedChoices:TURI_OUTFITS;
}
const selected = new Map(earnedChoices.map(outfit => [outfit.id,outfit]));
let sessionOutfit;
export function normalizeTuriOutfit(value) {
  return typeof value === 'string' && selected.has(value)
    && (value !== WEEKLY_TURI_PALETTE || readRoyaleWeekly().unlocked) ? value : 'original';
}
export function selectedTuriOutfit() {
  if (sessionOutfit !== undefined) return normalizeTuriOutfit(sessionOutfit);
  try { return normalizeTuriOutfit(globalThis.localStorage?.getItem(TURI_OUTFIT_KEY)); }
  catch { return 'original'; }
}
export function selectTuriOutfit(value) {
  const id = normalizeTuriOutfit(value);
  sessionOutfit = id;
  try { globalThis.localStorage?.setItem(TURI_OUTFIT_KEY, id); } catch { /* this session still works */ }
  return id;
}

// The known Turi atlas uses a SkinnedMesh with a separate head/beard
// material. Inside its mixed body material, mask by the unposed geometry
// and sample colour to leave hands, the collar skin, boots and insignia alone.
const vertexVarying = 'varying vec3 vTuriWardrobeRest;';
const tintVaryings = vertexVarying + '\nuniform vec3 uTuriWardrobeTop;\nuniform vec3 uTuriWardrobeBottom;\nuniform float uTuriWardrobeBlend;';
const mapTint = `#include <map_fragment>
  if (uTuriWardrobeBlend > 0.0) {
    float height = vTuriWardrobeRest.y;
    float armWidth = abs(vTuriWardrobeRest.x);
    vec3 baked = diffuseColor.rgb;
    float peak = max(max(baked.r, baked.g), baked.b);
    float sole = smoothstep(0.154, 0.23, height);
    float head = 1.0 - smoothstep(1.37, 1.425, height);
    float hand = 1.0 - smoothstep(0.31, 0.37, armWidth) * (1.0 - smoothstep(0.96, 1.02, height));
    // Warm hues are skin, stitching, or heraldry, not the original cool cloth.
    float warm = max(baked.r - baked.b, 0.0) / max(peak, 0.01);
    float cloth = (1.0 - smoothstep(0.075, 0.18, warm)) * (1.0 - smoothstep(0.085, 0.17, peak));
    const float tintStrength = 0.55;
    vec3 tint = mix(uTuriWardrobeBottom, uTuriWardrobeTop, smoothstep(1.025, 1.095, height));
    diffuseColor.rgb += tint * sqrt(max(peak, 0.0)) * tintStrength * sole * head * hand * cloth * uTuriWardrobeBlend;
  }`;
const controllers = new WeakMap();
const noChange = Object.freeze({set: () => {}});
/** Install once on the owner-prepared template. Skeleton clones reuse its
 * material. Updating this controller never reloads the player or rebinds bones. */
export function prepareTuriWardrobe(root, initial = 'original') {
  const existing = controllers.get(root);
  if (existing) { existing.set(initial); return existing; }
  const cloth = new Set();
  let head = false;
  root.traverse(object => {
    if (!object.isSkinnedMesh) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (material?.name === 'Turi multi-view head') head = true;
      if (material?.name === 'model' && material?.isMeshStandardMaterial && material.map) cloth.add(material);
    }
  });
  if (!head || cloth.size !== 1) return noChange;
  const [material] = cloth;
  const before = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  const params = {top:{value:[0,0,0]},bottom:{value:[0,0,0]},blend:{value:0}};
  const controller = Object.freeze({set(value) {
    const outfit = selected.get(normalizeTuriOutfit(value));
    params.top.value = outfit.top; params.bottom.value = outfit.bottom;
    params.blend.value = outfit.id === 'original' ? 0 : 1;
  }});
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    if (!shader.vertexShader.includes('#include <begin_vertex>') ||
        !shader.fragmentShader.includes('#include <map_fragment>')) return;
    shader.uniforms.uTuriWardrobeTop = params.top;
    shader.uniforms.uTuriWardrobeBottom = params.bottom;
    shader.uniforms.uTuriWardrobeBlend = params.blend;
    shader.vertexShader = vertexVarying + '\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvTuriWardrobeRest = position;');
    shader.fragmentShader = tintVaryings + '\n' + shader.fragmentShader.replace('#include <map_fragment>', mapTint);
  };
  material.customProgramCacheKey = () => previousKey + '|turi-clothing-v1';
  material.needsUpdate = true;
  controllers.set(root,controller);
  controller.set(initial);
  return controller;
}

import {Mesh, MeshStandardMaterial, NormalBlending, type Object3D} from 'three';

const benzPanes = new Set([
  'Meshesmiutufrontglass1Mtl',
  'Meshesmiutulrrearglass1Mtl',
  'Meshesmiuturearglass1Mtl',
  'Meshesmiuturrrearglass1Mtl'
]);

// Run on ordinary Career templates after the wrapper sets its shadow flags.
// Keep the original two-sided draw order through curved and overlapping glass.
// Audi front glass shares its material with lamps and stays untouched.
export function prepareCareerGlazing(root: Object3D, assetId: string) {
  if (assetId !== 'benz' && assetId !== 'jaguar') return;
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const pane = node.material;
    if (!(pane instanceof MeshStandardMaterial) || pane.map || pane.alphaMap ||
        pane.metalnessMap || pane.roughnessMap) return;

    // The open front side windows use an invisible MASK. Three's shadow
    // material ignores constant opacity and otherwise seals both openings.
    if (assetId === 'benz' && pane.name === 'Meshesmiutulffrontglass1Mtl' &&
        pane.opacity === 0 && pane.alphaTest > 0) {
      node.castShadow = false;
      // The alpha test rejects every fragment of this untextured opening.
      // Hide just the leaf, never its material or a possible child.
      if (!node.children.length) node.visible = false;
      return;
    }

    if (assetId === 'benz' ? !benzPanes.has(pane.name) : pane.name !== 'Vitre') return;
    if (!pane.transparent || pane.alphaTest || pane.blending !== NormalBlending ||
        pane.opacity <= 0 || pane.opacity > .55) return;

    // Both exports use full metal reflectance. Use dielectric Fresnel with a
    // dark tint, preserving the authored alpha, gloss and live sky binding.
    pane.metalness = 0;
    if (assetId === 'benz') {
      pane.color.setRGB(.032, .054, .064);
    } else {
      pane.color.setRGB(.028, .061, .062);
    }
    pane.depthWrite = false;
    node.castShadow = false;
  });
}

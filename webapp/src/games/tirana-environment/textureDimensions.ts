// Three.js textures can hold arbitrary source data, including a missing
// image while a model is still loading. Check dimensions before using a map.
export function hasImageSize(image: unknown, width: number, height: number): boolean {
  return typeof image === 'object' && image !== null &&
    'width' in image && 'height' in image && image.width === width && image.height === height;
}

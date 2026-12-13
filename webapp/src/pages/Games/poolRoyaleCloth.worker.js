import { fillPoolCloth } from './poolRoyaleWeave.js';

self.onmessage = ({ data: { size, target, weave } }) => {
  const pixels = new Uint8ClampedArray(size * size * 4);
  fillPoolCloth(pixels, size, weave, target / size);
  self.postMessage(pixels, [pixels.buffer]);
};

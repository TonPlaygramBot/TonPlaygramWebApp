// Normalized to the clipped bay. Two adjacent half-posts form one pier,
// including across streamed cells that select different levels of detail.
export const POST_WIDTH=.055;
export const POST_TOP=.991;
export const postCenter=(side,width)=>side*(.5-width*.5);

// [x, y, z, width, height, depth]. Both meshes keep the load-bearing
// rails in place while fine pickets, trim and wirework change with LOD.
export const FENCE_RAILS={
  'metal-rail':[[0,.173,0,.92,.048,.37],[0,.706,-.133,.92,.035,.182]],
  'wire-mesh':[[0,.17,0,.92,.031,.42],[0,.896,0,.92,.034,.48]],
  'wood-rail':[[0,.248,-.121,.92,.079,.36],[0,.755,-.121,.92,.079,.36]]
};

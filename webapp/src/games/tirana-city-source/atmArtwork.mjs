// One generated atlas for both city renderers. The solid sample is isolated
// from the display artwork so the casing receives its authored vertex colour.
export const ATM_ATLAS_SIZE = 256;
export const ATM_HEADER_ROWS = Object.freeze([4, 65]);
export const ATM_SCREEN_ROWS = Object.freeze([73, 202]);
export const ATM_SOLID_UV = Object.freeze([0.5, 1 - 236 / ATM_ATLAS_SIZE]);

export function paintAtmArtwork(ctx) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ATM_ATLAS_SIZE, ATM_ATLAS_SIZE);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#183744';
  ctx.fillRect(0, 0, ATM_ATLAS_SIZE, 69);
  ctx.fillStyle = '#2d6371';
  ctx.fillRect(0, 61, ATM_ATLAS_SIZE, 4);
  ctx.font = 'bold 48px Arial';
  ctx.fillStyle = '#f1f9f8';
  ctx.fillText('ATM', 128, 49);

  ctx.fillStyle = '#102736';
  ctx.fillRect(0, 69, ATM_ATLAS_SIZE, 137);
  ctx.font = 'bold 24px Arial';
  ctx.fillStyle = '#e3ffff';
  ctx.fillText('Mirë se vini', 128, 130);
  ctx.fillStyle = '#246471';
  ctx.fillRect(12, 151, 109, 37);
  ctx.fillRect(135, 151, 109, 37);
  ctx.font = 'bold 17px Arial';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Shqip', 66, 176);
  ctx.fillText('English', 189, 176);
}

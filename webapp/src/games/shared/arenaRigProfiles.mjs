// Static import edges let Vite split each audited bind pose. Only the
// chosen player's manifest is fetched, independently of the GLB lease.
// Native Node needs the JSON attribute. In Vite dev the same URL is an
// ESM wrapper served as JavaScript. Requesting JSON there rejects the
// verified player before a single bone is bound.
const jsonType = import.meta.env?.DEV ? undefined : { type: 'json' };
const manifests = new Map([
  ['neutral-detail-athletic-v1', () => import('./humanRigProfiles/neutral-detail-athletic-ac27945a.rig.json', { with: jsonType })],
  ['neutral-detail-broadbuild-v1', () => import('./humanRigProfiles/neutral-detail-broadbuild-195a4aac.rig.json', { with: jsonType })],
  ['neutral-detail-burgundy-v1', () => import('./humanRigProfiles/neutral-detail-burgundy-f32b65af.rig.json', { with: jsonType })],
  ['neutral-detail-darkbob-v1', () => import('./humanRigProfiles/neutral-detail-darkbob-9d1cbd03.rig.json', { with: jsonType })],
  ['neutral-detail-elegantbob-v1', () => import('./humanRigProfiles/neutral-detail-elegantbob-d4c1dcc4.rig.json', { with: jsonType })],
  ['neutral-detail-elegantcurls-v1', () => import('./humanRigProfiles/neutral-detail-elegantcurls-562043dc.rig.json', { with: jsonType })],
  ['neutral-detail-female-v1', () => import('./humanRigProfiles/neutral-detail-female-7540d6ed.rig.json', { with: jsonType })],
  ['neutral-detail-formal-v1', () => import('./humanRigProfiles/neutral-detail-formal-fc24f345.rig.json', { with: jsonType })],
  ['neutral-detail-longhair-v1', () => import('./humanRigProfiles/neutral-detail-longhair-a58bdfed.rig.json', { with: jsonType })],
  ['neutral-detail-male-v1', () => import('./humanRigProfiles/neutral-detail-male-ab894360.rig.json', { with: jsonType })],
  ['neutral-detail-olderformal-v1', () => import('./humanRigProfiles/neutral-detail-olderformal-b23355e5.rig.json', { with: jsonType })],
  ['neutral-detail-olderjacket-v1', () => import('./humanRigProfiles/neutral-detail-olderjacket-a77337c2.rig.json', { with: jsonType })],
  ['neutral-detail-sportbob-v1', () => import('./humanRigProfiles/neutral-detail-sportbob-d65de101.rig.json', { with: jsonType })],
  ['neutral-detail-workwear-v1', () => import('./humanRigProfiles/neutral-detail-workwear-92faabb8.rig.json', { with: jsonType })],
  ['neutral-detail-workwearcurls-v1', () => import('./humanRigProfiles/neutral-detail-workwearcurls-fd463e76.rig.json', { with: jsonType })],
]);

export async function loadArenaRigProfile(profile) {
  const load = manifests.get(profile?.id);
  if (!load) throw Error('No calibrated arena rig');
  const { default: manifest } = await load();
  if (manifest.sha256 !== profile.sha256) throw Error('Mismatched arena rig');
  return manifest;
}

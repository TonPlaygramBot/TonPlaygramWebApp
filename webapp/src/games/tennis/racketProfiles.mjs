import { listArenaCharacters } from '../../config/arenaCivilianCharacters.mjs';

// These poses were measured on the decoded hands of these exact assets.
// A changed model must be fitted before it can use either court's contact data.
export const RACKET_SHA = Object.freeze({
  athletic: 'ac27945aef775747e676f5be47ccfac0c24298be88e58d91e1e8b6e692c445b6',
  broadbuild: '195a4aac10ec159a8ecda7bb7855ae86f27ebcdc5de087e32c80e084dcb2dcf4',
  burgundy: 'f32b65afe152669d72655431df4861cef26e04a700d070b95dd3589bfbb4993c',
  darkbob: '9d1cbd03c1cdc7449808ea38c2b1f644b512edb56808e05e3261949dcf163b87',
  elegantbob: 'd4c1dcc4bd907270296bc1749fc3ec8573f359d8dfddc526c08f79368c53171e',
  elegantcurls: '562043dc76b305f6688dec00b0c48b79f31e1352fa257027edd5f43f0426ed32',
  female: '7540d6edaeeaab70f3e263db8f7503d3c9a91a4001cf8782a0155567013d0a8a',
  formal: 'fc24f345595454ac7258ee0f1cc9263f04e2bef296f15f9136fc2a568a360a54',
  longhair: 'a58bdfedd131306588ddd6fcbd04207a801524f1734a9d2bd5dce0bc22821f18',
  male: 'ab894360132bf7eccfec4b2471242a8080cf91b14e0ec1bbcdbe542751061dc0',
  olderformal: 'b23355e520c730a7f4ac5e37f8d0aceee03f3fae6417591a0c1d3b39554d1e98',
  olderjacket: 'a77337c23fd81f05f64bccc66ff177cbf2693c891cf98797088da5d9660fcda7',
  sportbob: 'd65de101d4711a58eec86cf5a2a0db1baa2c4c4123b470c9102d74c32a102af6',
  workwear: '92faabb89fa77e255cc7913504d0771db3d2daf144569d3618dff7cca2b98198',
  workwearcurls: 'fd463e76dbd60e7e08c8e014886fa4785620537bcc3d082cd8ede7ffd1e03114'
});

export function racketProfiles(slug, poses) {
  const admitted = listArenaCharacters(slug, 'sport-local-player');
  return Object.entries(poses).flatMap(([key, pose]) => {
    const actor = admitted.find(c =>
      c.id === `neutral-detail-${key}-v1` && c.sha256 === RACKET_SHA[key]);
    if (!actor) return [];
    const { id, name, sha256, bytes, url } = actor;
    return [Object.freeze({ id, name, sha256, bytes, url, ...pose })];
  });
}

// Fixed adjustments measured against the actual handle. Distances are in
// metres, along is a fraction of hand length and joint deltas are radians.
export function gripFit(base, inward, along = 0, joints = {}) {
  const digits = { ...base.digits };
  for (const [digit, [mcp, pip = 0]] of Object.entries(joints)) {
    const [a, b, c, spread] = base.digits[digit];
    digits[digit] = Object.freeze([a + mcp, b + pip, c, spread]);
  }
  return Object.freeze({ ...base, inward, along: base.along + along, digits: Object.freeze(digits) });
}

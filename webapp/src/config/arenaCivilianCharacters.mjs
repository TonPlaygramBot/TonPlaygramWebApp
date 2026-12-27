import gamesCatalog from './gamesCatalog.js';
import { TURI_CHARACTER } from './playerCharacter.js';
import {
  NEUTRAL_DETAIL_PROFILES,
  verifyNeutralDetailBytes,
  verifyNeutralDetailRig
} from '../games/tiranastreets-november/street-career/neutralDetailRoster.mjs';

// A catalog is only an inventory. Each game host must separately establish
// contact, framing and animation compatibility with the exact runtime SHA.
const LABELS = Object.freeze({
  'neutral-detail-male-v1': 'Casual citizen',
  'neutral-detail-athletic-v1': 'Athletic white tee',
  'neutral-detail-formal-v1': 'Formal jacket',
  'neutral-detail-olderformal-v1': 'Classic dark suit',
  'neutral-detail-workwear-v1': 'Classic workwear',
  'neutral-detail-female-v1': 'Casual woman',
  'neutral-detail-darkbob-v1': 'Casual dark bob',
  'neutral-detail-elegantcurls-v1': 'Elegant curls',
  'neutral-detail-olderjacket-v1': 'Classic jacket',
  'neutral-detail-longhair-v1': 'Casual long hair',
  'neutral-detail-sportbob-v1': 'Sport bob',
  'neutral-detail-broadbuild-v1': 'Casual broad build',
  'neutral-detail-workwearcurls-v1': 'Workwear curls',
  'neutral-detail-burgundy-v1': 'Burgundy shirt',
  'neutral-detail-elegantbob-v1': 'Elegant bob'
});
export const ARENA_CIVILIAN_CHARACTERS = Object.freeze(
  NEUTRAL_DETAIL_PROFILES.map(p => Object.freeze({
    id: p.asset.id,
    label: LABELS[p.asset.id],
    name: LABELS[p.asset.id],
    url: p.asset.url,
    modelUrl: p.asset.url,
    modelUrls: Object.freeze([p.asset.url]),
    preserveMaterials: true,
    assetRole: 'civilian',
    sha256: p.receipt.sha256,
    bytes: p.receipt.bytes,
    triangles: p.receipt.triangles,
    draws: p.receipt.draws,
    joints: p.receipt.joints,
    decodedMipMiB: p.decodedMipMiB,
    licence: p.asset.licence,
    // Do not declare a new store price, seated adapter, or sports rig.
    // The exact bundle is a neutral walk presentation asset.
    animationSupport: 'neutral-walk-only'
  }))
);
const byId = new Map(ARENA_CIVILIAN_CHARACTERS.map(c => [c.id, c]));
const profileById = new Map(NEUTRAL_DETAIL_PROFILES.map(p => [p.asset.id, p]));
const slugs = new Set(gamesCatalog.map(game=>game.slug));
export const ARENA_CIVILIAN_LIMITS = Object.freeze({
  sources:1, actors:1, bytes:8500000, triangles:47000, draws:8, decodedMipMiB:34
});

const withinBudget = c => c.bytes <= ARENA_CIVILIAN_LIMITS.bytes &&
  c.triangles <= ARENA_CIVILIAN_LIMITS.triangles &&
  c.draws <= ARENA_CIVILIAN_LIMITS.draws &&
  c.decodedMipMiB <= ARENA_CIVILIAN_LIMITS.decodedMipMiB;

// A role is specific to a game adapter. Keep the two archived rink
// receipts private to the original adapter tests. The classic rink never
// requests a character. No generic player, online or inventory role exists.
const rinkReceipts = [
  Object.freeze({slug:'airhockey',role:'sport-local-opponent',id:'neutral-detail-athletic-v1',sha256:'ac27945aef775747e676f5be47ccfac0c24298be88e58d91e1e8b6e692c445b6'}),
  Object.freeze({slug:'airhockey',role:'sport-local-opponent',id:'neutral-detail-female-v1',sha256:'7540d6edaeeaab70f3e263db8f7503d3c9a91a4001cf8782a0155567013d0a8a'}),
];
const localRoles = new Map([
  ['tiranastreets','neutral-city-npc'],
  ['tennisroyal','sport-local-player'], ['tabletennisroyal','sport-local-player'],
  ['kartroyale','sport-local-opponent'],
  ['poolroyale','sport-local-opponent'], ['snookerroyale','sport-local-opponent'],
  ...['texasholdem','snake','fourinrowroyale','checkersbattleroyal','chessbattleroyal',
      'domino-royal','murlanroyale','ludobattleroyal','backgammon','oligarchs'].map(slug=>[slug,'board-local-opponent'])
]);
function admitted(slug,role,c){
  if(!slugs.has(slug) || !withinBudget(c) || byId.get(c.id)!==c) return false;
  if(slug==='airhockey') return rinkReceipts.some(a=>a.role===role&&a.id===c.id&&a.sha256===c.sha256);
  return localRoles.has(slug) && localRoles.get(slug)===role;
}
export function listArenaCharacters(slug, role){
  return ARENA_CIVILIAN_CHARACTERS.filter(c=>admitted(slug,role,c));
}
export function resolveArenaCharacter(slug,role,id,fallback=TURI_CHARACTER){
  const c=byId.get(id);
  return c && admitted(slug,role,c) ? c : fallback;
}

// Optional one-source scene reservation. Instantiate per scene lifetime,
// never from a persisted choice or global session. A failed/cancelled request
// consumes the budget and retains fallback. This doesn't itself mount or load.
export function createArenaCivilianReservation(slug,role){
  let selected=null,closed=false,ready=false,verifying=false,actor=null;
  return Object.freeze({
    request(id, {manualHigh=false, batterySaver=true, solo=false}={}){
      if(closed||selected||!manualHigh||batterySaver||!solo)return null;
      const c=byId.get(id);
      if(!c||!admitted(slug,role,c))return null;
      selected=c;
      return c;
    },
    async verifyBytes(bytes){
      if(closed||!selected||ready||verifying)return false;
      verifying=true;
      try {
        const valid=await verifyNeutralDetailBytes(bytes,profileById.get(selected.id));
        if(closed||!valid){closed=true;return false;}
        ready=true;
        return true;
      } catch {closed=true;return false;}
    },
    claim(model,actorId){
      if(closed||!ready||actor!==null||!selected||typeof actorId!=='string'||!actorId)return false;
      if(!verifyNeutralDetailRig(model,profileById.get(selected.id))){closed=true;return false;}
      actor=actorId;return true;
    },
    current(){return closed?null:selected;},
    close(){closed=true;ready=false;actor=null;}
  });
}

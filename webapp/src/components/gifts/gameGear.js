import { NFT_GIFTS } from '../../utils/nftGifts.js';

// Stable collectible IDs keep receipts, prices and ownership compatible.
// The order within each set determines its tool, never the purchase price.
export const GAME_SETS = {
  ludobattleroyal: [
    'Ludo',
    'die',
    'lucky_dice fireworks laugh_bomb rocket_blast dragon_burst cosmic_capsule',
    'Lucky Six|Victory Roll|Double Turn|Home Sprint|Dragon Die|Cosmic Roll'
  ],
  kartroyale: [
    'Racing',
    'wheel',
    'cherry_soda speed_racer turbo_kart comet_courier solar_flare victory_chalice',
    'Pit Stop|Speed Racer|Turbo Kart|Apex Turn|Solar Drift|Podium Cup'
  ],
  tiranastreets: [
    'Tirana 27',
    'skyline',
    'neon_controller pixel_headset arcade_token palace_key music_box phoenix_feather',
    'Neon Block|Night Radio|City Pass|Old Town Key|Street Beat|Skyline'
  ],
  texasholdem: [
    'Poker',
    'chip',
    'clover_charm royal_signet lucky_fox treasure_chest sovereign_seal',
    'Lucky Blind|Royal Flush|Fox Bluff|Full House|All In'
  ],
  domino: [
    'Domino',
    'tiles',
    'panda_hug pizza_slice golden_hour infinity_knot midnight_cat',
    'Double Six|Split Pair|Gold Spinner|Tile Chain|Night Draw'
  ],
  murlanroyale: [
    'Murlan',
    'cards',
    'magic_trick love_letter chocolate_love diamond_court eternal_rose',
    'Wild Card|Heart Ace|Heart Pair|Diamond King|Last Card'
  ],
  poolroyale: [
    'Pool',
    'eight',
    'galaxy_pearl eight_ball starlight_donut moon_drop pearl_shell',
    'Cue Pearl|Eight Ball|Corner Cut|Moon Break|Bank Shot'
  ],
  snookerroyale: [
    'Snooker',
    'rack',
    'sapphire_secret emerald_echo matcha_moment ruby_relic sapphire_throne',
    'Blue Spot|Green Spot|Long Pot|Red Break|Final Black'
  ],
  tennisroyal: [
    'Tennis',
    'ball',
    'champion_cup sunflower_smile peach_blossom honey_jar orchid_dream',
    'Match Point|Sun Serve|Topspin|Drop Shot|Court Ace'
  ],
  tabletennisroyal: [
    'Table tennis',
    'paddle',
    'berry_shortcake macaron_muse pistachio_cloud lily_light butterfly_kiss',
    'Fast Rally|Backspin|Crosscourt|Low Serve|Spin Loop'
  ],
  airhockey: [
    'Air hockey',
    'puck',
    'pearl_penguin aurora_whale coffee_boost orbital_probe saturn_silk bowling_ace',
    'Ice Puck|Aurora Goal|Power Play|Orbit Shot|Wall Bank|Hat Trick'
  ],
  snake: [
    'Snakes',
    'ladder',
    'tiny_frog candy_twist baby_chick cloud_bunny dragon_egg',
    'Ladder Leap|Coil Climb|First Step|Cloud Hop|Dragon Tile'
  ],
  chessbattleroyal: [
    'Chess',
    'knight',
    'grandmaster knights_oath velvet_owl royal_crown imperial_scepter enchanted_blade',
    'Grandmaster|Knight Fork|Night Check|Queen Move|Castling|Checkmate'
  ],
  checkersbattleroyal: [
    'Checkers',
    'crown',
    'velvet_coronet crystal_potion pocket_bear unicorn_wish celestial_guardian',
    'King Me|Crystal Jump|Guard Row|Double Jump|Crown Line'
  ],
  fourinrowroyale: [
    'Four in a Row',
    'four',
    'nova_star surprise_box poop perfume_poem crystal_cactus',
    'Star Line|Four Across|Block Move|Drop Four|Diagonal'
  ],
  shootingrange: [
    'Range',
    'target',
    'bullseye meteor_heart alien_visit bonsai_bloom fairy_lantern moon_wand',
    'Bullseye|Meteor Hit|Target Lock|Steady Aim|Glow Sight|Moon Shot'
  ]
};
export const TOOLS = {
  tap: ['Touch ring', 'See where each tap lands.'],
  drag: ['Drag trail', 'See the path of your last swipe.'],
  hold: ['Hold timer', 'See how long each press lasts.']
};
const profiles = new Map();
for (const [slug, [game, model, ids, titles]] of Object.entries(GAME_SETS)) {
  const names = titles.split('|');
  ids.split(' ').forEach((id, index) => {
    const tool = ['tap', 'drag', 'hold'][index % 3];
    profiles.set(id, {
      slug,
      variant: index,
      designs: names.length,
      game,
      model,
      title: names[index],
      tool,
      label: TOOLS[tool][0],
      hint: TOOLS[tool][1]
    });
  });
}
export const gearFor = (id) => profiles.get(id);
export function gameAt(path) {
  const route = /^\/games\/([^/]+)(?:\/(mp|career|tournament))?\/?$/.exec(path)?.[1];
  const key = route === 'domino-royal' ? 'domino' : route === 'pollroyale' ? 'poolroyale' : route;
  return Object.hasOwn(GAME_SETS, key) ? key : null;
}
export function giftsFor(slug) {
  return [...NFT_GIFTS].sort(
    (a, b) =>
      Number(gearFor(b.id)?.slug === slug) - Number(gearFor(a.id)?.slug === slug) || a.price - b.price
  );
}

export function recipients(players, senderIndex, direct) {
  const self = players.find((p, i) => (p?.index ?? i) === senderIndex);
  const sender = String(self?.accountId || self?.id || '').trim();
  const used = new Set();
  return (direct ? [direct] : players).flatMap((p, i) => {
    const index = p?.index ?? i;
    if (!p || (!direct && index === senderIndex)) return [];
    const id = String(p.accountId || p.id || '').trim();
    const practice = !!(
      p.isAI ||
      p.isAi ||
      p.isBot ||
      p.bot === true ||
      p.isComputer ||
      p.cpu === true ||
      (!direct && sender && id === sender) ||
      /(^|[-_])(ai|cpu|bot|guest|rival|opponent)([-_]|$)|^player-\d+$/i.test(id)
    );
    if (!practice && (!id || used.has(id))) return [];
    if (!practice) used.add(id);
    return [{ id, index, name: String(p.name || p.nickname || p.username || id || 'Player'), practice }];
  });
}

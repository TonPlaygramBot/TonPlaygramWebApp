import { royalePreviewCards } from './royalePreviewRelease.js';
import { ARENA_JACKPOT_ENABLED, ARENA_JACKPOT_PATH, ARENA_JACKPOT_SLUG } from './arenaJackpotRelease.js';

const gamesCatalog = [
  {
    name: 'Table Tennis Royal',
    route: '/games/tabletennisroyal/lobby',
    slug: 'tabletennisroyal',
    category: 'Sports',
    keywords: 'ping pong pingpong tenis tavoline',
    image: '/assets/icons/table-tennis-royal.svg',
    modes: ['Career drills', 'Return Lab'],
    description:
      'Human players, spin rallies, a career tour and TPG online matches.'
  },
  {
    name: 'Tennis Royal',
    route: '/games/tennisroyal/lobby',
    slug: 'tennisroyal',
    category: 'Sports',
    keywords: 'tenis fushe career',
    image: '/assets/icons/tennis-royal.svg',
    description: '3D tennis, arcade training drills and same-stake online matches.'
  },
  {
    name: 'Tirana Racing Streets',
    route: '/games/kartroyale/lobby',
    slug: 'kartroyale',
    category: 'City',
    keywords: 'karting go kart gara makina me gara',
    image: '/assets/kart-royale/cover.webp',
    badge: 'Beta',
    modes: ['VS AI', 'TPG Multiplayer', 'Local Career'],
    launchLabel: 'Enter Racing Lobby',
    description: 'Race friends or AI on city circuits.'
  },
  {
    name: 'Tirana 27',
    route: '/games/tiranastreets/lobby',
    slug: 'tiranastreets',
    category: 'City',
    keywords: 'tiranës rrugët qytet free protest',
    image: '/assets/tirana-city-game/tirana-27-cover.svg',
    badge: 'Beta',
    multiplayer: false,
    offlinePack: false,
    modes: ['Local 3D Free Roam', 'Revolucion'],
    launchLabel: 'Explore Tirana',
    description: 'Career, Battle Royale and Revolucion.'
  },
  {
    name: "Texas Hold'em",
    route: '/games/texasholdem/lobby',
    slug: 'texasholdem',
    category: 'Cards',
    keywords: 'letra texas hold em',
    image: '/assets/icons/Texas%20holdem%20poker%20game%20logo.png',
    description: 'High-stakes poker tables with quick matchmaking.'
  },
  {
    name: 'Domino Royal 3D',
    route: '/games/domino-royal/lobby',
    slug: 'domino-royal',
    category: 'Board',
    keywords: 'dominoes gurë',
    image: '/assets/icons/Domino%20battle%20Royal%20logo.png',
    description: 'Classic domino strategy with modern 3D flair.'
  },
  {
    name: 'Pool Royale',
    route: '/games/poolroyale/lobby',
    slug: 'poolroyale',
    category: 'Sports',
    keywords: 'bilardo billiards 8 ball 8ball',
    image: '/assets/icons/pool-royale.svg',
    description: 'Rack up and run the table in stylish arenas.'
  },
  {
    name: 'Snooker Royal',
    route: '/games/snookerroyale/lobby',
    slug: 'snookerroyale',
    category: 'Sports',
    keywords: 'bilardo billiards snuker',
    image: '/assets/icons/file_00000000123071f4a91766ac58320bce.png',
    description: 'Precision snooker battles with competitive stakes.'
  },
  {
    name: 'Air Hockey',
    route: '/games/airhockey/lobby',
    slug: 'airhockey',
    category: 'Sports',
    keywords: 'hokej',
    image: '/assets/icons/Air%20hockey%20game%20logo.png',
    description: 'Lightning puck duels with neon energy.'
  },
  {
    name: 'Snake & Ladder',
    route: '/games/snake/lobby',
    slug: 'snake',
    category: 'Board',
    keywords: 'snakes and ladders gjarpër shkallë gjarpërinjtë dhe shkallët',
    image: '/assets/icons/Snake%20and%20ladder%20game%20logo.png',
    description: 'Race to the top with quick dice rolls.'
  },
  {
    name: 'Murlan Royale',
    route: '/games/murlanroyale/lobby',
    slug: 'murlanroyale',
    category: 'Cards',
    keywords: 'murlani letra',
    image: '/assets/icons/Murlan%20Royal%20logo.png',
    description: 'Card-based tactics with a competitive twist.'
  },
  {
    name: 'Chess Battle Royal',
    route: '/games/chessbattleroyal/lobby',
    slug: 'chessbattleroyal',
    category: 'Board',
    keywords: 'shahu',
    image: '/assets/icons/Chess%20battle%20Royal%20logo.png',
    description: 'Strategic chess showdowns with royal flair.'
  },

  {
    name: 'Checkers Battle Royal',
    route: '/games/checkersbattleroyal/lobby',
    slug: 'checkersbattleroyal',
    category: 'Board',
    keywords: 'dama damë draughts',
    image: '/assets/icons/Checkersbattleroyallogo.png',
    description: 'Classic checkers duels with royal 3D presentation.'
  },

  {
    name: '4 in a Row',
    route: '/games/fourinrowroyale/lobby',
    slug: 'fourinrowroyale',
    category: 'Board',
    keywords: 'four in a row connect 4 katër në rresht',
    image: '/assets/icons/four-in-row-royale.svg',
    description:
      'Vertical 4 in a Row strategy on the shared Battle Royal 3D arena.'
  },

  {
    name: 'Ludo Battle Royal',
    route: '/games/ludobattleroyal/lobby',
    slug: 'ludobattleroyal',
    category: 'Board',
    keywords: 'ludo zare mos u nxeh',
    image: '/assets/icons/Ludo%20battle%20Royal%20game%20logo.png',
    description: 'Classic ludo chaos in a battle royale lobby.'
  }
]

if (ARENA_JACKPOT_ENABLED) {
  gamesCatalog.push({
    name: 'Arena Jackpot',
    route: ARENA_JACKPOT_PATH,
    slug: ARENA_JACKPOT_SLUG,
    category: 'Arcade',
    keywords: 'reels bowling kunja arkade free',
    image: '/assets/icons/arena-jackpot.svg',
    badge: 'Single Player',
    multiplayer: false,
    offlinePack: false,
    modes: ['Free arcade', 'Bowling bonus'],
    launchLabel: 'Play Arcade',
    description: 'Free arcade reels and a bowling challenge. Game points have no monetary value.'
  })
}

gamesCatalog.push(...royalePreviewCards())

export default gamesCatalog

export const inviteGamesCatalog = gamesCatalog.filter(
  (game) => game.multiplayer !== false && game.inviteFlow !== 'room-code'
)

export const catalogWithSlugs = gamesCatalog.map((game) => {
  if (game.slug) return game
  const [, , slug] = game.route.split('/')
  return { ...game, slug }
})

const gamesCatalog = [
  {
    name: 'Table Tennis Royal',
    route: '/games/tabletennisroyal/lobby',
    slug: 'tabletennisroyal',
    careerVenue: 'liqeni',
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
    careerVenue: 'liqeni',
    category: 'Sports',
    keywords: 'tenis fushe career',
    image: '/assets/icons/tennis-royal.svg',
    description: '3D tennis, arcade training drills and same-stake online matches.'
  },
  {
    name: 'Tirana Racing Streets',
    route: '/games/kartroyale/lobby',
    slug: 'kartroyale',
    careerVenue: 'racing',
    category: 'City',
    keywords: 'karting go kart gara makina me gara',
    image: '/assets/kart-royale/cover.webp',
    badge: 'Beta',
    modes: ['VS AI', 'TPG Multiplayer', 'Local Career'],
    launchLabel: 'Enter Racing Lobby',
    description: 'Race friends or AI on city circuits.'
  },
  {
    name: 'Tirana 27 – Snow Sled Racing',
    route: '/games/snow-sled/lobby',
    slug: 'snow-sled',
    careerVenue: 'racing',
    category: 'City',
    keywords: 'snow sled racing winter borë slitë gara tirana',
    image: '/assets/snow-sled/cover.png',
    badge: 'Beta',
    multiplayer: false,
    offlinePack: false,
    modes: ['VS AI', 'Time Trial'],
    launchLabel: 'Race the snowy streets',
    description: 'Free local 3D winter racing through Tirana. Three courses, elastic starts and manual recovery.'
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
    careerVenue: 'lounge',
    category: 'Cards',
    keywords: 'letra texas hold em',
    image: '/assets/icons/Texas%20holdem%20poker%20game%20logo.png',
    description: 'High-stakes poker tables with quick matchmaking.'
  },
  {
    name: 'Domino Royal 3D',
    route: '/games/domino-royal/lobby',
    slug: 'domino-royal',
    careerVenue: 'pazari',
    category: 'Board',
    keywords: 'dominoes gurë',
    image: '/assets/icons/Domino%20battle%20Royal%20logo.png',
    description: 'Classic domino strategy with modern 3D flair.'
  },
  {
    name: 'Pool Royale',
    route: '/games/poolroyale/lobby',
    slug: 'poolroyale',
    careerVenue: 'blloku',
    category: 'Sports',
    keywords: 'bilardo billiards 8 ball 8ball',
    image: '/assets/icons/pool-royale.svg',
    description: 'Rack up and run the table in stylish arenas.'
  },
  {
    name: 'Snooker Royal',
    route: '/games/snookerroyale/lobby',
    slug: 'snookerroyale',
    careerVenue: 'blloku',
    category: 'Sports',
    keywords: 'bilardo billiards snuker',
    image: '/assets/icons/file_00000000123071f4a91766ac58320bce.png',
    description: 'Precision snooker battles with competitive stakes.'
  },
  {
    name: 'Air Hockey',
    route: '/games/airhockey/lobby',
    slug: 'airhockey',
    careerVenue: 'blloku',
    category: 'Sports',
    keywords: 'hokej',
    image: '/assets/icons/Air%20hockey%20game%20logo.png',
    description: 'Lightning puck duels with neon energy.'
  },
  {
    name: 'Snake & Ladder',
    route: '/games/snake/lobby',
    slug: 'snake',
    careerVenue: 'piramida',
    category: 'Board',
    keywords: 'snakes and ladders gjarpër shkallë gjarpërinjtë dhe shkallët',
    image: '/assets/icons/Snake%20and%20ladder%20game%20logo.png',
    description: 'Race to the top with quick dice rolls.'
  },
  {
    name: 'Murlan Royale',
    route: '/games/murlanroyale/lobby',
    slug: 'murlanroyale',
    careerVenue: 'pazari',
    category: 'Cards',
    keywords: 'murlani letra',
    image: '/assets/icons/Murlan%20Royal%20logo.png',
    description: 'Card-based tactics with a competitive twist.'
  },
  {
    name: 'Chess Battle Royal',
    route: '/games/chessbattleroyal/lobby',
    slug: 'chessbattleroyal',
    careerVenue: 'pazari',
    category: 'Board',
    keywords: 'shahu',
    image: '/assets/icons/Chess%20battle%20Royal%20logo.png',
    description: 'Strategic chess showdowns with royal flair.'
  },

  {
    name: 'Checkers Battle Royal',
    route: '/games/checkersbattleroyal/lobby',
    slug: 'checkersbattleroyal',
    careerVenue: 'pazari',
    category: 'Board',
    keywords: 'dama damë draughts',
    image: '/assets/icons/Checkersbattleroyallogo.png',
    description: 'Classic checkers duels with royal 3D presentation.'
  },

  {
    name: '4 in a Row',
    route: '/games/fourinrowroyale/lobby',
    slug: 'fourinrowroyale',
    careerVenue: 'piramida',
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
    careerVenue: 'piramida',
    category: 'Board',
    keywords: 'ludo zare mos u nxeh',
    image: '/assets/icons/Ludo%20battle%20Royal%20game%20logo.png',
    description: 'Classic ludo chaos in a battle royale lobby.'
  },
  {
    name: 'OLIGARCHS – Shqipëri',
    slug: 'oligarchs',
    route: '/games/oligarchs/lobby',
    careerVenue: 'pazari',
    category: 'Board',
    inviteFlow: 'room-code',
    badge: 'Beta',
    keywords: 'oligarkët shqiperi prona tender ankand ekonomi oligark',
    image: '/assets/icons/game-covers/oligarchs.jpg',
    modes: ['Vs AI', 'Online', 'Private room'],
    description: 'Build your empire. Trade properties and compete for tenders over 12 rounds.'
  },
  {
    name: 'Backgammon Royal',
    slug: 'backgammon',
    route: '/games/backgammon/lobby',
    careerVenue: 'pazari',
    category: 'Board',
    inviteFlow: 'room-code',
    badge: 'Beta',
    keywords: 'tavëll tavlla tavell trik trak back gammon',
    image: '/assets/icons/game-covers/backgammon.jpg',
    modes: ['Vs AI', 'Online', 'Private room'],
    description: 'Roll the dice, hit blots and bring all 15 checkers home.'
  }
]

export default gamesCatalog

export const inviteGamesCatalog = gamesCatalog.filter(
  (game) => game.multiplayer !== false && game.inviteFlow !== 'room-code'
)

export const catalogWithSlugs = gamesCatalog.map((game) => {
  if (game.slug) return game
  const [, , slug] = game.route.split('/')
  return { ...game, slug }
})

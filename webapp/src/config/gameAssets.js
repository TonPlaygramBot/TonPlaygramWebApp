const GAME_ASSET_BASE_URL =
  (import.meta.env && import.meta.env.VITE_GAME_ASSET_BASE_URL) || '/assets/game-art';

const normalizeBase = (base) => base.replace(/\/+$/, '');

const withBase = (path) => {
  if (path.startsWith('/') || path.startsWith('http')) {
    return path;
  }
  return `${normalizeBase(GAME_ASSET_BASE_URL)}/${path.replace(/^\/+/, '')}`;
};

export const gameThumbnails = {

  tabletennisroyal: '/assets/icons/table-tennis-royal.svg',
  tiranastreets: '/assets/tirana-city-game/tirana-27-cover.svg',
  'snow-sled': '/assets/snow-sled/cover.png',
  kartroyale: '/assets/kart-royale/cover.webp',
  tennisroyal: '/assets/icons/tennis-royal.svg',
  texasholdem: '/assets/icons/game-covers/texasholdem.webp',
  'domino-royal': '/assets/icons/game-covers/domino-royal.webp',
  poolroyale: '/assets/icons/game-covers/poolroyale.webp',
  snookerroyale: '/assets/icons/game-covers/snookerroyale.webp',
  airhockey: '/assets/icons/game-covers/airhockey.webp',
  snake: '/assets/icons/game-covers/snake.webp',
  oligarchs: '/assets/icons/game-covers/oligarchs.jpg',
  backgammon: '/assets/icons/game-covers/backgammon.jpg',
  murlanroyale: '/assets/icons/game-covers/murlanroyale.webp',
  chessbattleroyal: '/assets/icons/game-covers/chessbattleroyal.webp',
  checkersbattleroyal: '/assets/icons/game-covers/checkersbattleroyal.webp',
  fourinrowroyale: '/assets/icons/four-in-row-royale.svg',

  ludobattleroyal: '/assets/icons/game-covers/ludobattleroyal.webp',
  shootingrange: '/assets/icons/shooting-range.svg',
};

const buildLobbyIconSet = (keys, icon) =>
  keys.reduce((acc, key) => {
    acc[key] = icon;
    return acc;
  }, {});

export const lobbyOptionIcons = {
  texasholdem: buildLobbyIconSet(
    [
      'mode-local',
      'mode-online',
      'opponents-1',
      'opponents-2',
      'opponents-3',
      'opponents-4',
      'opponents-5'
    ],
    '/assets/icons/texas-holdem.svg'
  ),
  'domino-royal': {
    'players-1': '/assets/icons/profile.svg',
    'players-2': '/assets/icons/profile.svg',
    'players-3': '/assets/icons/profile.svg',
    'players-4': '/assets/icons/profile.svg',
    'mode-local': 'lobby/pool-royale/mode-ai.webp',
    'mode-online': 'lobby/pool-royale/mode-online.webp'
  },
  poolroyale: {
    'type-regular': 'lobby/pool-royale/type-regular.webp',
    'type-tournament': 'lobby/pool-royale/type-tournament.webp',
    'mode-ai': 'lobby/pool-royale/mode-ai.webp',
    'mode-online': 'lobby/pool-royale/mode-online.webp',
    'variant-uk': '/assets/icons/8ballrack.png',
    'variant-american': '/assets/icons/American%20Billiards%20.png',
    'variant-9ball': '/assets/icons/9ballrack.png',
    'variant-albanian61': '/assets/icons/American%20Billiards%20.png',
    'ball-uk': '/assets/icons/8ballrack.png',
    'ball-american': '/assets/icons/American%20Billiards%20.png'
  },
  snookerroyale: {
    'type-regular': '/assets/icons/snooker-regular.svg',
    'type-tournament': '/assets/icons/snooker-tournament.svg',
    'mode-ai': '/assets/icons/snooker-royale.svg',
    'mode-online': '/assets/icons/snooker-royale.svg',
    'table-championship': '/assets/icons/snooker-royale.svg',
    'table-club': '/assets/icons/snooker-royale.svg',
    'table-practice': '/assets/icons/snooker-royale.svg'
  },
  airhockey: buildLobbyIconSet(
    [
      'type-regular',
      'type-training',
      'type-tournament',
      'mode-ai',
      'mode-online',
      'target-11',
      'target-21',
      'target-31'
    ],
    '/assets/icons/air-hockey.svg'
  ),
  snake: buildLobbyIconSet(
    [
      'board-quick',
      'board-mobile',
      'board-3d',
      'table-single',
      'table-2',
      'table-3',
      'table-4',
      'ai-1',
      'ai-2',
      'ai-3'
    ],
    '/assets/icons/snake_vector_no_bg.webp'
  ),
  murlanroyale: buildLobbyIconSet(
    [
      'mode-local',
      'mode-online',
      'type-single',
      'type-points',
      'points-11',
      'points-21',
      'points-31'
    ],
    '/assets/icons/murlan-royale.svg'
  ),
  chessbattleroyal: buildLobbyIconSet(
    ['mode-ai', 'mode-online', 'queue-instant', 'queue-mobile', 'queue-hdr'],
    '/assets/icons/chess-royale.svg'
  ),
  checkersbattleroyal: buildLobbyIconSet(
    ['mode-ai', 'mode-online', 'queue-instant', 'queue-mobile', 'queue-hdr'],
    '/assets/icons/chess-royale.svg'
  ),
  fourinrowroyale: buildLobbyIconSet(
    ['mode-ai', 'mode-online', 'size-9', 'size-13', 'size-16', 'size-19'],
    '/assets/icons/four-in-row-royale.svg'
  ),

  ludobattleroyal: buildLobbyIconSet(
    [
      'queue-instant',
      'queue-touch',
      'queue-hdr',
      'table-1',
      'table-2',
      'table-4',
      'ai-1',
      'ai-2',
      'ai-3'
    ],
    '/assets/icons/ludo-royale.svg'
  )
};

export const variantThumbnails = {
  poolroyale: {
    uk: '/assets/icons/8ballrack.png',
    american: '/assets/icons/American%20Billiards%20.png',
    '9ball': '/assets/icons/9ballrack.png',
    albanian61: '/assets/icons/American%20Billiards%20.png'
  }
};

export const getGameThumbnail = (key) =>
  (key && gameThumbnails[key] ? withBase(gameThumbnails[key]) : '');

export const getLobbyIcon = (gameKey, iconKey) =>
  (gameKey && iconKey && lobbyOptionIcons[gameKey]?.[iconKey]
    ? withBase(lobbyOptionIcons[gameKey][iconKey])
    : '');

export const getVariantThumbnail = (gameKey, variantKey) =>
  (gameKey && variantKey && variantThumbnails[gameKey]?.[variantKey]
    ? withBase(variantThumbnails[gameKey][variantKey])
    : '');

export const gameAssetBase = GAME_ASSET_BASE_URL;

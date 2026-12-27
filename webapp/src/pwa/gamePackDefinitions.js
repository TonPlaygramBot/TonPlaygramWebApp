import { CHESS_TOKEN_MODEL_PATH } from '../utils/chessTokenModelPath.js';
import gamesCatalog from '../config/gamesCatalog.js';
import { READY_PLAYER_ME_MODEL_URL, TURI_MODEL_URL } from '../config/playerCharacter.js';

// One catalog drives generation, the browser fallback and every Games card.
// Downloading web media does not authorize removing it from the native shell.
export const RUNTIME_MEDIA_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.svg', '.mp3', '.ogg', '.wav', '.m4a', '.mp4', '.webm', '.html', '.js', '.css', '.txt', '.woff', '.woff2']);
const heavyPacks = [
  {
    id: 'shared-tirana-vehicles',
    title: 'Shared Tirana Vehicle Fleet',
    description: 'Vehicle models used by Tirana Racing Streets.',
    hidden: true,
    cover: '/assets/kart-royale/cover.webp',
    route: null,
    gameSlugs: [],
    roots: ['assets/tirana-streets/vehicle-collection'],
    dependencies: []
  },
  {
    id: 'shared-tirana-city',
    title: 'Shared Tirana City',
    description: 'Tirana map, landmarks, street scenery and materials used by Tirana Racing Streets.',
    hidden: true,
    cover: '/assets/tirana-streets/map.svg',
    route: null,
    gameSlugs: [],
    roots: ['assets/tirana-streets', 'assets/tirana-detail-kit', 'assets/tirana-landmarks', 'assets/blackwater'],
    excludeRoots: ['assets/tirana-streets/vehicle-collection'],
    // Tirana 27's optional lawn finish is never used by Racing. The complete
    // Home download scans the build independently and still includes these.
    excludeFiles: [
      'assets/tirana-streets/materials/leafy-grass-diff.webp',
      'assets/tirana-streets/materials/leafy-grass-nor_gl.webp',
      'assets/tirana-streets/materials/leafy-grass-rough.webp',
      // Detailed solo citizen profiles are optional runtime loads, never Racing pack dependencies.
      'assets/tirana-streets/population/neutral-detail-male-ab894360.glb',
      'assets/tirana-streets/population/neutral-detail-athletic-ac27945a.glb',
      'assets/tirana-streets/population/neutral-detail-formal-fc24f345.glb',
      'assets/tirana-streets/population/neutral-detail-olderformal-b23355e5.glb',
      'assets/tirana-streets/population/neutral-detail-workwear-92faabb8.glb',
      'assets/tirana-streets/population/neutral-detail-female-7540d6ed.glb',
      'assets/tirana-streets/population/neutral-detail-darkbob-9d1cbd03.glb',
      'assets/tirana-streets/population/neutral-detail-elegantcurls-562043dc.glb',
      'assets/tirana-streets/population/neutral-detail-olderjacket-a77337c2.glb',
      'assets/tirana-streets/population/neutral-detail-longhair-a58bdfed.glb',
      'assets/tirana-streets/population/neutral-detail-sportbob-d65de101.glb',
      'assets/tirana-streets/population/neutral-detail-broadbuild-195a4aac.glb',
      'assets/tirana-streets/population/neutral-detail-workwearcurls-fd463e76.glb',
      'assets/tirana-streets/population/neutral-detail-burgundy-f32b65af.glb',
      'assets/tirana-streets/population/neutral-detail-elegantbob-d4c1dcc4.glb'
    ],
    dependencies: ['shared-tirana-vehicles', 'shared-table-games']
  },
  {
    id: 'racing-royal',
    title: 'Tirana Racing Streets',
    description: 'Tracks, vehicles, environments and racing presentation assets.',
    cover: '/assets/kart-royale/cover.webp',
    route: '/games/kartroyale/lobby',
    gameSlugs: ['kartroyale'],
    roots: ['assets/kart-royale'],
    dependencies: ['shared-tirana-vehicles', 'shared-tirana-city']
  },
  {
    id: 'pool-royale',
    title: 'Pool & Snooker Royale',
    description: 'Tables, arenas, materials, cues and offline game entry assets.',
    cover: '/assets/icons/pool-royale.svg',
    route: '/games/poolroyale/lobby',
    gameSlugs: ['poolroyale', 'snookerroyale'],
    roots: ['assets/pool-royale', 'models/pool-royale', 'assets/snooker-royal'],
    // The snooker GLB references native-resolution JPG/PNG maps beside it.
    runtimeMedia: true,
    files: [
      'pool-royale-bracket.html',
      'pool-royale-api.js',
      'snooker-royale-bracket.html',
      'snooker-royale-api.js',
      'lib/poolAi.js',
      'assets/snooker/cue.webp',
      'game-preloads/pool-royale-preload.txt',
      'game-preloads/snooker-royale-preload.txt',
      'power-slider.js',
      'power-slider.css'
    ],
    dependencies: []
  },
  {
    id: 'table-tennis-royal',
    title: 'Table Tennis & Tennis Royal',
    description: 'Athletes, arenas, rackets, tables and court assets.',
    cover: '/assets/icons/table-tennis-royal.svg',
    route: '/games/tabletennisroyal/lobby',
    gameSlugs: ['tabletennisroyal', 'tennisroyal'],
    roots: ['assets/table-tennis'],
    excludeFiles: [
      'assets/table-tennis/chess-human.glb',
      'assets/table-tennis/athlete-male.glb',
      'assets/table-tennis/athlete-female.glb'
    ],
    dependencies: []
  },

];

const chessTokenGameSlugs = new Set(['snake', 'ludobattleroyal']);

const gamesWithoutPlayerCharacters = new Set([
  'poolroyale', 'snookerroyale', 'airhockey', 'murlanroyale', 'domino-royal', 'texasholdem'
]);

const covered = new Set(heavyPacks.flatMap(pack => pack.gameSlugs || []));
const extraFiles = {
  oligarchs: [
    'assets/ludo/audio/step.wav',
    ...Array.from({ length: 8 }, (_, i) => 'assets/tirana-streets/population/citizen-' + i + '.glb')
  ],
  texasholdem: ['texas-holdem.js'],
  snake: [READY_PLAYER_ME_MODEL_URL.slice(1)],
  'domino-royal': ['domino-royal-game.js'],
  chessbattleroyal: ['chess-royale.html']
};
export const GAME_PACK_DEFINITIONS = Object.freeze([
  ...heavyPacks.map(pack => ({
    ...pack,
    // Turi is a shared player, so launching a table or sports game must never
    // require downloading the whole Tirana city pack.
    dependencies: pack.gameSlugs?.some(slug => !gamesWithoutPlayerCharacters.has(slug))
      ? [...(pack.dependencies || []), 'shared-player-character']
      : pack.dependencies,
    excludeFiles: pack.id === 'shared-tirana-city'
      ? [...(pack.excludeFiles || []), TURI_MODEL_URL.slice(1)]
      : pack.excludeFiles,
    runtimeMedia: true
  })),
  {
    id: 'shared-player-character', title: 'Turi player character', hidden: true,
    description: 'Turi’s original model and textures, shared by every game.',
    gameSlugs: [], roots: [],
    files: [TURI_MODEL_URL.slice(1), 'assets/tirana-streets/players/ATTRIBUTION.txt'],
    dependencies: [], runtimeMedia: true, keepInNative: true
  },
  {
    id: 'shared-table-games', title: 'Shared game characters and materials', hidden: true,
    description: 'Shared models, textures, audio and game libraries.', gameSlugs: [],
    roots: ['models/murlan', 'models/sketchfab', 'assets/sounds', 'lib', 'vendor'],
    files: ['assets/table-tennis/chess-human.glb', 'assets/table-tennis/athlete-male.glb',
      'assets/table-tennis/athlete-female.glb', 'assets/tirana-streets/living/human.glb'],
    dependencies: [], runtimeMedia: true, keepInNative: true
  },
  {
    id: 'shared-chess-tokens', title: 'A Beautiful Game chess tokens', hidden: true,
    description: 'The original textured chess pieces shared by Ludo and Snake & Ladder.',
    gameSlugs: [], roots: [], files: [CHESS_TOKEN_MODEL_PATH.slice(1)],
    dependencies: [], keepInNative: true
  },
  ...gamesCatalog.filter(game => game.offlinePack !== false && !covered.has(game.slug)).map(game => ({
    id: game.slug, title: game.name, description: 'Game files for faster loading on this device.',
    gameSlugs: [game.slug], route: game.route, cover: game.image,
    roots: [`assets/${game.slug}`, `models/${game.slug}`],
    files: [decodeURIComponent(game.image).replace(/^\//, ''), ...(extraFiles[game.slug] || [])],
    dependencies: [
      'shared-table-games',
      ...(!gamesWithoutPlayerCharacters.has(game.slug) ? ['shared-player-character'] : []),
      ...(chessTokenGameSlugs.has(game.slug) ? ['shared-chess-tokens'] : [])
    ],
    runtimeMedia: true, keepInNative: true
  }))
]);

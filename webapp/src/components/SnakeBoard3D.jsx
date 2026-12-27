import { batchSnakeParts, batchSnakeTreads } from '../games/snake/boardBatches.js';
import { findSnakePhysicalLayout } from '../../../lib/snakePhysicalLayoutCatalog.mjs';
import { physicalSnakeRoutePoints } from '../games/snake/physicalRouteData.mjs';
import { snakeTreadLink } from '../utils/snakeTreadLink.mjs';
import { bindDiceBoardGestures, zoomDiceBoard, recenterDiceBoardYaw } from '../utils/diceBoardGestures.mjs';
import { acquireBoardSurfaceFinish, releaseBoardSurfaceFinish } from '../utils/boardSurfaceFinish.js';
import { colorChessTokenMaterial, loadChessBattleRoyalTokenPieces } from '../utils/ludoChessPieces.ts';
import { resolveLudoDiceCameraTarget, LUDO_CAMERA_PRESENTATION } from '../utils/ludoCameraPresentation';
import { ludoParkedWeaponLength } from '../utils/ludoParkedWeaponScale.js';
import { applyLudoSeatedHumanPose, alignLudoHumanFeet, inferChairSupportsArmrest } from '../utils/ludoSeatedPose.js';
import { SEATED_PLAYER_VIEW, resolveSeatedPlayerEyePosition, updateSeatedPlayerLook } from '../utils/seatedPlayerView';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createLudoDiceContact, createLudoDiceFlight, createLudoDiceHand, createLudoDiceThrow,
  LUDO_DICE_PRESENTATION_MS, LUDO_DICE_FLIGHT_MS, LUDO_DICE_TIMING, updateLudoDiceThrow
} from '../utils/ludoDiceMotion';
import { createSnakeHumanInteraction } from '../utils/snakeHumanInteraction';
import { createSnakeDetailedOpponentLoader, discardSnakeDetailedModel, fitSnakeDetailedOpponent, prepareSnakeSeat, snakeOpponentPlan } from '../games/snake/detailedOpponent.mjs';
import { TURI_CHARACTER, READY_PLAYER_ME_MODEL_URL } from '../config/playerCharacter.js';
import { HUMAN_CHARACTER_OPTIONS } from '../config/ludoBattleOptions.js';
import { createRestoredSeatedHumanActor, loadSeatedHumanTemplate } from '../pages/Games/shared/seatedHumanActors.js';
import { parkSnakeWeapons, snakeParkingBounds } from '../utils/snakeWeaponParking';
import { prepareSnakeFirearm, snakeWeaponProfile } from '../utils/snakeWeaponGrip';
import { FIREARM_CAPTURE_ANIMATION_IDS } from '../utils/ludoFirearmPresentation';
import { createSnakeCameraDirector } from '../utils/snakeCameraDirector';
import { createSnakeDiceVisibility } from '../utils/snakeDiceVisibility';
import { createSnakeFrameClock } from '../utils/snakeRenderTiming';
import { createSnakeDicePass, SNAKE_DICE_PASS_MS } from '../utils/snakeDicePass';
import { paintSnakeBadge, snakeGuideColors, snakeSquareGuides } from '../utils/snakeBoardGuide';
import { sampleSnakePawn } from '../utils/snakePawnMotion';
import { SNAKE_DICE_READ_MS } from '../utils/snakeDiceInteraction';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SNAKE_CAPTURE_WEAPON_OPTIONS, SNAKE_SHARED_CAPTURE_WEAPON_OPTIONS } from '../config/snakeWeaponCatalog.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { arenaChairStyle, buildArenaChair } from '../games/shared/arenaFurniture.js';
import { installTonPlayGramArena } from '../games/shared/tonPlayGramArena.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  createExactUkrainianFallbackDrone,
  isExactUkrainianDroneObject,
  loadExactUkrainianDroneModel,
  normalizeExactUkrainianDroneObject
} from '../utils/ukrainianDroneModel.js';

import {
  createMurlanStyleTable,
  applyTableMaterials,
  TABLE_SHAPE_OPTIONS
} from '../utils/murlanTable.js';
import { ARENA_CAMERA_DEFAULTS } from '../utils/arenaCameraConfig.js';
import {
  TABLE_WOOD_OPTIONS,
  TABLE_CLOTH_OPTIONS,
  TABLE_BASE_OPTIONS,
  DEFAULT_TABLE_CUSTOMIZATION
} from '../utils/tableCustomizationOptions.js';
import { applyRendererSRGB, applySRGBColorSpace } from '../utils/colorSpace.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(v, 0, 1);
const smootherstep01 = (v) => {
  const t = clamp01(v);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

const DRACO_DECODER_PATH = '/vendor/three/examples/jsm/libs/draco/gltf/';
const BASIS_TRANSCODER_PATH = '/vendor/three/examples/jsm/libs/basis/';

const BASE_ARENA_SCALE = 0.85;
const LUDO_ARENA_SHRINK_FACTOR = 0.374;
const ARENA_SCALE = 0.72 * LUDO_ARENA_SHRINK_FACTOR;
const ARENA_SCALE_RATIO = ARENA_SCALE / BASE_ARENA_SCALE;
const MODEL_SCALE = 0.75 * ARENA_SCALE;
const TABLE_SIDE_SHRINK_FACTOR = 0.92;
const TABLE_RADIUS = 4.2 * MODEL_SCALE * TABLE_SIDE_SHRINK_FACTOR;
const TABLE_VISUAL_SCALE = 0.9;
const TABLE_MODEL_TARGET_DIAMETER = TABLE_RADIUS * 2 * TABLE_VISUAL_SCALE;
const TABLE_TOP_THICKNESS_SCALE = 0.58;

// Keep the imported Ludo rigs at their authored size. The arena, furniture
// and floor share one scale anchored to the adult avatar's standing height.
const STOOL_SCALE = 1.5 * 1.3 * 0.66;
const BACK_HEIGHT = 0.68 * MODEL_SCALE * STOOL_SCALE;
const SEATED_HUMAN_TARGET_HEIGHT = BACK_HEIGHT * 2.42;
const SEATED_HUMAN_VISUAL_SCALE_MULTIPLIER = 4.2;
const UNITS_PER_METRE = SEATED_HUMAN_TARGET_HEIGHT * SEATED_HUMAN_VISUAL_SCALE_MULTIPLIER / 1.78;
const FLOOR_Y = 0;
const TABLE_HEIGHT = FLOOR_Y + 0.76 * UNITS_PER_METRE;
const SEAT_WIDTH = 0.56 * UNITS_PER_METRE;
const SEAT_DEPTH = 0.54 * UNITS_PER_METRE;
const SEAT_HEIGHT = 0.46 * UNITS_PER_METRE;
const CHAIR_BACK_HEIGHT = 0.48 * UNITS_PER_METRE;
const CHAIR_BASE_HEIGHT = FLOOR_Y + SEAT_HEIGHT;
const SEATED_HUMAN_SEAT_Z_OFFSET = -0.065 * UNITS_PER_METRE;
const SEATING_TABLE_RADIUS = TABLE_RADIUS;
const AI_CHAIR_RADIUS = TABLE_MODEL_TARGET_DIAMETER / 2 + SEAT_DEPTH / 2 + 0.055 * UNITS_PER_METRE;
const SELF_BOTTOM_CHAIR_EXTRA_PUSHBACK = -0.01 * UNITS_PER_METRE;

const DEFAULT_PLAYER_COUNT = 4;
const DEFAULT_CHAIR_OPTION = Object.freeze({
  id: 'crimsonVelvet',
  primary: '#8b1538',
  accent: '#5c0f26',
  highlight: '#d35a7a',
  legColor: '#1f1f1f'
});
const DEFAULT_STOOL_THEME = Object.freeze({ legColor: '#1f1f1f' });

const WEAPON_ANCHOR_X = SEAT_WIDTH * 0.47;
const WEAPON_ANCHOR_Z = -SEAT_DEPTH * 0.2;
const DEFAULT_SEATED_OPPONENT = {
  ...HUMAN_CHARACTER_OPTIONS[0],
  modelUrls: [READY_PLAYER_ME_MODEL_URL],
  preserveMaterials: true
};
const POLYHAVEN_TEXTURE_CACHE = new Map();
const SNAKE_TOKEN_PROTOTYPE_CACHE = { promise: null, pieces: null };
const SNAKE_CAPTURE_VEHICLE_MODEL_CACHE = new Map();
const SNAKE_CAPTURE_VEHICLE_TEXTURE_MATERIAL_CACHE = new Map();
const SNAKE_CAPTURE_WEAPON_MODEL_CACHE = new Map();
const SNAKE_CAPTURE_POLYHAVEN_TEXTURE_SETS = new Map();
const SNAKE_CAPTURE_VEHICLE_MODEL_HOSTS = [
  'https://cdn.jsdelivr.net/gh/srcejon/sdrangel-3d-models@main',
  'https://raw.githubusercontent.com/srcejon/sdrangel-3d-models/main',
  'https://cdn.statically.io/gh/srcejon/sdrangel-3d-models/main'
];
const SNAKE_CAPTURE_VEHICLE_MODEL_FILES = Object.freeze({
  drone: ['drone.glb'],
  ukrainianDrone: ['drone.glb'],
  helicopter: ['helicopter.glb'],
  fighter: ['f15.glb'],
  supportTruck: ['fire_truck.glb'],
  // Javelin's rig already uses its procedural missile and skips model loading.
  javelin: []
});
const SNAKE_CAPTURE_POLYHAVEN_TEXTURE_ASSETS = Object.freeze({
  drone: 'rusty_metal_sheet',
  ukrainianDrone: 'rusty_metal_sheet',
  fighter: 'green_metal_rust',
  helicopter: 'green_metal_rust',
  missile: 'green_metal_rust',
  javelin: 'green_metal_rust',
  supportTruck: 'green_metal_rust'
});


const PYRAMID_LEVELS = [8, 5, 3];
const TARGET_PLAYABLE_TILES = 50;
const LEVEL_TILE_COUNTS = (() => {
  let used = 0;
  return PYRAMID_LEVELS.map((size) => {
    if (used >= TARGET_PLAYABLE_TILES) return 0;
    const ringCount = size <= 1 ? 1 : size * 4 - 4;
    const allowed = Math.min(ringCount, TARGET_PLAYABLE_TILES - used);
    used += allowed;
    return allowed;
  });
})();
const BASE_LEVEL_TILES = PYRAMID_LEVELS[0];
const TOTAL_BOARD_TILES = LEVEL_TILE_COUNTS.reduce((sum, count) => sum + count, 0);
const RAW_BOARD_SIZE = 1.125;
// A ~64 cm square leaves a clear lane for each die and reserve piece.
const BOARD_PRESENTATION_SCALE = 0.565;
const BOARD_SCALE = 3.22 * ARENA_SCALE * BOARD_PRESENTATION_SCALE;
const BOARD_FOOTPRINT_SCALE = BOARD_SCALE;
const BOARD_DISPLAY_SIZE = RAW_BOARD_SIZE * BOARD_FOOTPRINT_SCALE;
const BOARD_RADIUS = BOARD_DISPLAY_SIZE / 2;
const PRECISE_BOARD_SCALE = RAW_BOARD_SIZE / 10.2;
const BASE_DEPTH = 0.57 * PRECISE_BOARD_SCALE;
const BOARD_FOOT_RISE = BASE_DEPTH * BOARD_SCALE;
const BOARD_FOCUS_RISE = BOARD_FOOT_RISE + 1.2 * PRECISE_BOARD_SCALE * BOARD_SCALE;

const TILE_GAP = 0.015;
const TILE_SIZE = RAW_BOARD_SIZE / BASE_LEVEL_TILES;
const PYRAMID_HEIGHT_MULTIPLIER = 0.92; // portrait calibration: shorter, lower pyramid tiers
const MAX_DICE = 1;
// Dice live under the board root. Compensate locally so their world size,
// pips, grip bounds and landing layout stay unchanged as the board changes size.
const DICE_SIZE = 0.054 / BOARD_PRESENTATION_SCALE;
const DICE_CORNER_RADIUS = DICE_SIZE * 0.18;
const DICE_PIP_RADIUS = DICE_SIZE * 0.093;
const DICE_PIP_DEPTH = DICE_SIZE * 0.018;
const DICE_PIP_RIM_INNER = DICE_PIP_RADIUS * 0.78;
const DICE_PIP_RIM_OUTER = DICE_PIP_RADIUS * 1.08;
const DICE_PIP_RIM_OFFSET = DICE_SIZE * 0.0048;
const DICE_PIP_SPREAD = DICE_SIZE * 0.3;
const DICE_FACE_INSET = DICE_SIZE * 0.064;
const DICE_SETTLE_DURATION = 160;
const DICE_BOUNCE_HEIGHT = 0.07;
const DICE_THROW_LANDING_MARGIN = TILE_SIZE * 1.8;
const DICE_RETREAT_EXTRA = DICE_SIZE * 0.95;
const BOARD_BASE_EXTRA = RAW_BOARD_SIZE * (0.36 / 3.4);
const BOARD_BASE_HEIGHT = RAW_BOARD_SIZE * (0.24 / 3.4);
const WORLD_UP = new THREE.Vector3(0, 1, 0);

const SEATED_CAMERA_HEIGHT_LIFT = 0.18;
const CAMERA_FOV = SEATED_PLAYER_VIEW.fov;
const CAMERA_NEAR = ARENA_CAMERA_DEFAULTS.near;
const CAMERA_FAR = ARENA_CAMERA_DEFAULTS.far;
const CAMERA_TARGET_LIFT = 0.028 * MODEL_SCALE;
// Portrait framing calibration: aim the camera at the physical board surface center,
// not above the table, so the Snake board center projects to the exact phone center.
const CAMERA_LOOK_TARGET_FORWARD_BIAS = -0.02 * 3.22 * ARENA_SCALE;
const CAMERA_BASE_RADIUS = Math.max(SEATING_TABLE_RADIUS, BOARD_RADIUS);
const CAM = {
  fov: CAMERA_FOV,
  near: CAMERA_NEAR,
  far: CAMERA_FAR,
  minR: CAMERA_BASE_RADIUS * ARENA_CAMERA_DEFAULTS.minRadiusFactor * 0.82,
  maxR: CAMERA_BASE_RADIUS * ARENA_CAMERA_DEFAULTS.maxRadiusFactor * 1.32,
  phiMin: ARENA_CAMERA_DEFAULTS.phiMin,
  phiMax: 1.14
};

const TILE_COLOR_A = new THREE.Color(0xe7e2d3);
const TILE_COLOR_B = new THREE.Color(0x776a5a);
const SPIRAL_REFERENCE_COLORS = Object.freeze([
  new THREE.Color('#f6c744'),
  new THREE.Color('#3751d8'),
  new THREE.Color('#4ade80'),
  new THREE.Color('#ef4444')
]);
const DEFAULT_HIGHLIGHT_COLORS = Object.freeze({
  normal: new THREE.Color(0xf59e0b),
  snake: new THREE.Color(0xdc2626),
  ladder: new THREE.Color(0x22c55e)
});

const PYRAMID_CONCRETE_LIGHT = new THREE.Color('#f8fafc');
const PYRAMID_CONCRETE_SHADOW = new THREE.Color('#64748b');
const PYRAMID_CONCRETE_ACCENT = new THREE.Color('#38bdf8');
const PYRAMID_CONCRETE_BASE = new THREE.Color('#0f172a');
const PYRAMID_WALL_LIGHT = new THREE.Color('#cbd5e1');
const PYRAMID_WALL_DARK = new THREE.Color('#1e293b');
const PYRAMID_WALL_ACCENT = new THREE.Color('#22d3ee');

const PYRAMID_PLATFORM_THICKNESS = TILE_SIZE * 0.48 * PYRAMID_HEIGHT_MULTIPLIER;
const PYRAMID_LEVEL_GAP = TILE_SIZE * 0.12 * PYRAMID_HEIGHT_MULTIPLIER;



function getSeatAngle(seatIndex, activePlayerCount = DEFAULT_PLAYER_COUNT) {
  // Keep seat zero at the bottom and face the opponent in two-player games.
  return Math.PI / 2 - seatIndex * 2 * Math.PI / Math.max(1, activePlayerCount);
}

function getSeatRadius(baseChairRadius, seatIndex = 0) {
  return baseChairRadius + (seatIndex === 0 ? SELF_BOTTOM_CHAIR_EXTRA_PUSHBACK : 0);
}

const BOARD_TILE_HEIGHT = TILE_SIZE * 0.14 * PYRAMID_HEIGHT_MULTIPLIER;
const TILE_SIDE_COLOR = new THREE.Color('#334155');
const TILE_BOTTOM_COLOR = new THREE.Color('#0f172a');
const TILE_SIDE_EMISSIVE_SCALE = 0.32;
const TILE_BOTTOM_EMISSIVE_SCALE = 0.14;
const SPIRAL_PATH_COLOR = new THREE.Color('#0f172a');
const SPIRAL_PATH_EMISSIVE = new THREE.Color('#38bdf8');
const MILESTONE_RING_COLOR = new THREE.Color('#f8fafc');

const BENTONITE_EXTRA_SHRINK = [0.85, 0.92];
const TILE_100_SUPPORT_RADIUS = TILE_SIZE * 0.58;
const TILE_100_SUPPORT_HEIGHT_EXTRA = TILE_SIZE * 0.25;

const TOKEN_RADIUS = TILE_SIZE * 0.18;
const TOKEN_HEIGHT = TILE_SIZE * 0.78;
const CHESS_TOKEN_HEIGHT_SCALE = 1;
const TOKEN_ACCENT_TARGET = new THREE.Color('#f8fafc');
const TILE_LABEL_OFFSET = TILE_SIZE * 0.0012;

const TILE_EDGE_INSET = TILE_SIZE * 0.22;
const GROUND_FLOOR_OUTWARD_SCALE = 1.08;
const BASE_PLATFORM_EXTRA_MULTIPLIER = 1.72;
const FIRST_LEVEL_PLATFORM_EXTRA = TILE_SIZE * 0.9;
const TOKEN_MULTI_OCCUPANT_RADIUS = TILE_SIZE * 0.245;
const DICE_PLAYER_EXTRA_OFFSET = TILE_SIZE * 1.8;
const TOP_TILE_EXTRA_LEVELS = 1;
// Slightly enlarge parked/capture weapon displays while per-model overrides keep AK47/FPS guns smaller.
const WEAPON_DISPLAY_SIZE_MULTIPLIER = 1.72;

const PAVEMENT_EXTRA_SCALE = 1.18;
const PAVEMENT_THICKNESS = TILE_SIZE * 0.4;
const SHOW_PAVEMENT_LAYER = false;
const UPPER_FLOOR_SIDE_SCALE = 0.96;
const LEVEL_ONE_TILE_VERTICAL_OFFSET = -0.06;
const LEVEL_TWO_TILE_VERTICAL_OFFSET = -0.1;
const RAIL_HEIGHT = TILE_SIZE * 0.6;
const RAIL_GAP_WIDTH = TILE_SIZE * 1.4;
const RAIL_RADIUS = TILE_SIZE * 0.03;
const RAIL_WALKWAY_DEPTH = TILE_SIZE * 0.85;
const LEVEL_START_INDICES = LEVEL_TILE_COUNTS.reduce((starts, count, index) => {
  if (index === 0) {
    starts.push(1);
  } else {
    starts.push(starts[index - 1] + LEVEL_TILE_COUNTS[index - 1]);
  }
  return starts;
}, []);
const STAIR_CONNECTIONS = LEVEL_START_INDICES.slice(0, -1).map((start, index) => ({
  from: start + LEVEL_TILE_COUNTS[index] - 1,
  to: LEVEL_START_INDICES[index + 1]
}));
const COIN_SPIN_SPEED = Math.PI / 7;
const TEXTURE_REPEAT_SCALE = 0.85;
const CAMERA_TOPDOWN_MIN_POLAR = THREE.MathUtils.degToRad(2);
const CAMERA_TOPDOWN_MAX_POLAR = THREE.MathUtils.degToRad(18);
const CAMERA_TOPDOWN_RADIUS_FACTOR = 2.56;
const CAMERA_TOPDOWN_MIN_RADIUS_FACTOR = 1.2;
const CAMERA_TOPDOWN_MAX_RADIUS_FACTOR = 4.7;
const CAMERA_EXTRA_LIFT = 0.2;
const PORTRAIT_INITIAL_CAMERA_DISTANCE_FACTOR = 0.62;
const LANDSCAPE_INITIAL_CAMERA_DISTANCE_FACTOR = 0.68;
const PORTRAIT_CAMERA_TUNING = Object.freeze({
  backOffset: 1.18,
  forwardOffset: 0.96,
  heightOffset: 1.1,
  targetLift: 0.03 * MODEL_SCALE
});
const LANDSCAPE_CAMERA_TUNING = Object.freeze({
  backOffset: 1.26,
  forwardOffset: 0.98,
  heightOffset: 0.9,
  targetLift: 0.08 * MODEL_SCALE
});
const SHOW_BOARD_RAILS = false;
const COIN_RAISE = TILE_SIZE * 0.24;
const COIN_LOCAL_LIFT = TILE_SIZE * 0.05;
const AVATAR_ANCHOR_HEIGHT = CHAIR_BACK_HEIGHT * 0.85;

const TEMP_SEAT_VECTOR = new THREE.Vector3();
const TEMP_NDC_VECTOR = new THREE.Vector3();
const DICE_CENTER_VECTOR = new THREE.Vector3();





const DEFAULT_COLORS = ['#f97316', '#22d3ee', '#22c55e', '#a855f7'];

const toThreeColor = (value, fallback) => {
  if (value instanceof THREE.Color) return value.clone();
  try {
    if (typeof value === 'string' || typeof value === 'number') {
      return new THREE.Color(value);
    }
  } catch {}
  if (fallback instanceof THREE.Color) return fallback.clone();
  try {
    return new THREE.Color(fallback ?? '#ffffff');
  } catch {
    return new THREE.Color('#ffffff');
  }
};

const createHighlightColors = (boardTheme = {}) => ({
  normal: toThreeColor(boardTheme.highlightNormal, DEFAULT_HIGHLIGHT_COLORS.normal),
  snake: toThreeColor(boardTheme.highlightSnake, DEFAULT_HIGHLIGHT_COLORS.snake),
  ladder: toThreeColor(boardTheme.highlightLadder, DEFAULT_HIGHLIGHT_COLORS.ladder)
});

const LADDER_BASE_LIFT = TILE_SIZE * 0.12;
const LADDER_ARCH_BASE = TILE_SIZE * 0.44;
const LADDER_ARCH_SCALE = TILE_SIZE * 0.016;
const LADDER_SWAY_BASE = TILE_SIZE * 0.2;
const LADDER_SWAY_SCALE = TILE_SIZE * 0.009;
const LADDER_INNER_LIFT_RATIO = 0.78;
const LADDER_OUTER_LIFT_RATIO = 0.78;
const LADDER_CLEARANCE = TILE_SIZE * 0.12;
const SNAKE_BASE_LIFT = TILE_SIZE * 0.16;
const SNAKE_ARCH_BASE = TILE_SIZE * 0.42;
const SNAKE_ARCH_SCALE = TILE_SIZE * 0.01;
const SNAKE_LATERAL_BASE = TILE_SIZE * 0.24;
const SNAKE_LATERAL_SCALE = TILE_SIZE * 0.0064;
const SNAKE_CURVE_CLEARANCE = TILE_SIZE * 0.16;
const SNAKE_NECK_LIFT_RATIO = 0.34;
const SNAKE_TAIL_LIFT_RATIO = 0.28;
const CAPTURE_MISSILE_FLIGHT_MS = 620;
const CAPTURE_EXPLOSION_MS = 560;
const CAPTURE_TOKEN_ADVANCE_MS = 420;
const CAPTURE_CENTER_STAGE_LIFT = TOKEN_HEIGHT * 7.6;
const CAPTURE_RETURN_MS = 620;
const CAPTURE_VERTICAL_STRIKE_LIFT = TOKEN_HEIGHT * 8.8;
const CAPTURE_MULTI_SHOT_COUNT = 2;
// Keep Snake & Ladder capture tuning aligned with Ludo Battle Royale flight behaviour,
// while staying isolated in this file so changes here never alter other games.
const LUDO_CAPTURE_ATTACK_TUNING_BY_WEAPON = Object.freeze({
  fighter: Object.freeze({ speed: 0.92, height: 0.92, inward: 0.94, takeoff: 0.22, landing: 0.26 }),
  helicopter: Object.freeze({ speed: 0.94, height: 0.92, inward: 0.94, takeoff: 0.22, landing: 0.26 }),
  drone: Object.freeze({ speed: 0.86, height: 0.92, inward: 0.94, takeoff: 0.22, landing: 0.26 }),
  ukrainianDrone: Object.freeze({ speed: 0.94, height: 0.92, inward: 0.94, takeoff: 0.22, landing: 0.26 }),
  // Pawn javelin and support-truck rockets intentionally match drone speed/altitude profile.
  javelin: Object.freeze({ speed: 0.86, height: 0.92, inward: 0.94, takeoff: 0.22, landing: 0.26 }),
  supportTruck: Object.freeze({ speed: 0.86, height: 0.92, inward: 0.94, takeoff: 0.22, landing: 0.26 })
});
const SNAKE_CAPTURE_WEAPON_KIND_MAP = Object.freeze({
  missileJavelin: 'javelin',
  droneAttack: 'drone',
  ukrainianDroneAttack: 'ukrainianDrone',
  ukrainiandroneattack: 'ukrainianDrone',
  fighterJetAttack: 'fighter',
  helicopterAttack: 'helicopter',
  supportTruckAttack: 'supportTruck',
  supporttruckattack: 'supportTruck',
  truck: 'supportTruck',
  fpsGunAttack: 'supportTruck',
  glockSidearmAttack: 'supportTruck',
  assaultRifleAttack: 'supportTruck',
  uziSprayAttack: 'supportTruck',
  ak47VolleyAttack: 'supportTruck',
  krsvBurstAttack: 'supportTruck',
  smithSidearmAttack: 'supportTruck',
  mosinMarksmanAttack: 'supportTruck',
  sigsauerTacticalAttack: 'supportTruck',
  grenadeBlastAttack: 'supportTruck',
  shotgunBlastAttack: 'supportTruck',
  sniperShotAttack: 'supportTruck',
  smgBurstAttack: 'supportTruck',
  compactCarbineAttack: 'supportTruck',
  marksmanDmrAttack: 'supportTruck',
  polyShotgun01Attack: 'polyShotgun01Attack',
  polyAssaultRifle01Attack: 'polyAssaultRifle01Attack',
  polyPistol01Attack: 'polyPistol01Attack',
  polyRevolver01Attack: 'polyRevolver01Attack',
  polySawedOff01Attack: 'polySawedOff01Attack',
  polyRevolver02Attack: 'polyRevolver02Attack',
  polyShotgun02Attack: 'polyShotgun02Attack',
  polyShotgun03Attack: 'polyShotgun03Attack',
  polySmg01Attack: 'polySmg01Attack',
  'poly-shotgun-01': 'polyShotgun01Attack',
  'poly-assault-rifle-01': 'polyAssaultRifle01Attack',
  'poly-pistol-01': 'polyPistol01Attack',
  'poly-revolver-01': 'polyRevolver01Attack',
  'poly-sawed-off-01': 'polySawedOff01Attack',
  'poly-revolver-02': 'polyRevolver02Attack',
  'poly-shotgun-02': 'polyShotgun02Attack',
  'poly-shotgun-03': 'polyShotgun03Attack',
  'poly-smg-01': 'polySmg01Attack',
  'poly-robot-large-gun-01': 'polyRobotLargeGunAttack',
  'poly-robot-flying-gun-01': 'polyRobotFlyingGunAttack',
  'poly-bazooka-01': 'polyBazooka01Attack',
  'poly-grenade-launcher-01': 'polyGrenadeLauncher01Attack',
  'poly-dynamite-bomb-01': 'polyDynamiteBomb01Attack',
  'poly-molotov-01': 'polyMolotov01Attack',
  'poly-gas-tank-01': 'polyGasTank01Attack',
  'poly-hand-grenade-01': 'polyHandGrenade01Attack',
  'poly-tank-01': 'polyTank01Attack',
  'slot-10-ak47-gltf': 'ak47VolleyAttack',
  'slot-11-krsv-gltf': 'krsvBurstAttack',
  'slot-12-smith-gltf': 'smithSidearmAttack',
  'slot-13-mosin-gltf': 'mosinMarksmanAttack',
  'slot-14-uzi-gltf': 'uziSprayAttack',
  'slot-15-sigsauer-gltf': 'sigsauerTacticalAttack',
  'slot-16-awp-glb': 'sniperShotAttack',
  'slot-17-mrtk-gun-glb': 'glockSidearmAttack',
  'slot-18-fps-gun-gltf': 'shotgunBlastAttack'
});
const SNAKE_CAPTURE_WEAPON_SFX_ID_MAP = Object.freeze({
  missileJavelin: 'missileJavelin',
  droneAttack: 'droneAttack',
  ukrainianDroneAttack: 'ukrainianDroneAttack',
  ukrainiandroneattack: 'ukrainianDroneAttack',
  fighterJetAttack: 'fighterJetAttack',
  helicopterAttack: 'helicopterAttack',
  supportTruckAttack: 'missileJavelin',
  supporttruckattack: 'missileJavelin',
  truck: 'missileJavelin',
  fpsGunAttack: 'fpsGunAttack',
  glockSidearmAttack: 'glockSidearmAttack',
  assaultRifleAttack: 'assaultRifleAttack',
  uziSprayAttack: 'uziSprayAttack',
  ak47VolleyAttack: 'ak47VolleyAttack',
  krsvBurstAttack: 'krsvBurstAttack',
  smithSidearmAttack: 'smithSidearmAttack',
  mosinMarksmanAttack: 'mosinMarksmanAttack',
  sigsauerTacticalAttack: 'sigsauerTacticalAttack',
  grenadeBlastAttack: 'grenadeBlastAttack',
  shotgunBlastAttack: 'shotgunBlastAttack',
  sniperShotAttack: 'sniperShotAttack',
  smgBurstAttack: 'smgBurstAttack',
  compactCarbineAttack: 'compactCarbineAttack',
  marksmanDmrAttack: 'marksmanDmrAttack',
  polyShotgun01Attack: 'shotgunBlastAttack',
  polyAssaultRifle01Attack: 'assaultRifleAttack',
  polyPistol01Attack: 'glockSidearmAttack',
  polyRevolver01Attack: 'smithSidearmAttack',
  polySawedOff01Attack: 'shotgunBlastAttack',
  polyRevolver02Attack: 'smithSidearmAttack',
  polyShotgun02Attack: 'shotgunBlastAttack',
  polyShotgun03Attack: 'shotgunBlastAttack',
  polySmg01Attack: 'smgBurstAttack',
  'poly-shotgun-01': 'shotgunBlastAttack',
  'poly-assault-rifle-01': 'assaultRifleAttack',
  'poly-pistol-01': 'glockSidearmAttack',
  'poly-revolver-01': 'smithSidearmAttack',
  'poly-sawed-off-01': 'shotgunBlastAttack',
  'poly-revolver-02': 'smithSidearmAttack',
  'poly-shotgun-02': 'shotgunBlastAttack',
  'poly-shotgun-03': 'shotgunBlastAttack',
  'poly-smg-01': 'smgBurstAttack',
  'poly-robot-large-gun-01': 'assaultRifleAttack',
  'poly-robot-flying-gun-01': 'smgBurstAttack',
  'poly-bazooka-01': 'polyBazooka01Attack',
  'poly-grenade-launcher-01': 'polyGrenadeLauncher01Attack',
  'poly-dynamite-bomb-01': 'polyDynamiteBomb01Attack',
  'poly-molotov-01': 'polyMolotov01Attack',
  'poly-gas-tank-01': 'polyGasTank01Attack',
  'poly-hand-grenade-01': 'polyHandGrenade01Attack',
  'poly-tank-01': 'polyTank01Attack',
  'slot-10-ak47-gltf': 'ak47VolleyAttack',
  'slot-11-krsv-gltf': 'krsvBurstAttack',
  'slot-12-smith-gltf': 'smithSidearmAttack',
  'slot-13-mosin-gltf': 'mosinMarksmanAttack',
  'slot-14-uzi-gltf': 'uziSprayAttack',
  'slot-15-sigsauer-gltf': 'sigsauerTacticalAttack',
  'slot-16-awp-glb': 'sniperShotAttack',
  'slot-17-mrtk-gun-glb': 'glockSidearmAttack',
  'slot-18-fps-gun-gltf': 'shotgunBlastAttack'
});
const resolveSnakeCaptureWeaponSfxId = (weaponType) => SNAKE_CAPTURE_WEAPON_SFX_ID_MAP[weaponType] || weaponType || 'missileJavelin';
export function resolveSnakeFirearmAnimationId(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (FIREARM_CAPTURE_ANIMATION_IDS.has(raw)) return raw;
  const mapped = SNAKE_CAPTURE_WEAPON_KIND_MAP[raw];
  return FIREARM_CAPTURE_ANIMATION_IDS.has(mapped) ? mapped : null;
}
function findCaptureSeatWeapon(board, playerIndex, players) {
  const seatIndex = players[playerIndex]?.seatIndex ?? playerIndex;
  return board.weaponDisplayGroup?.userData?.byPlayer?.get(`seat-${seatIndex}`) ?? null;
}

const WEAPON_TABLE_PARKING_ROTATION_BY_POSE = Object.freeze({
  // Portrait screen: top/bottom player weapons lie flat left-to-right on the tabletop.
  horizontal: Object.freeze({ yaw: 0, preferAxis: 'x' }),
  // Portrait screen: left/right player weapons lie flat top-to-bottom on the tabletop.
  vertical: Object.freeze({ yaw: Math.PI * 0.5, preferAxis: 'z' })
});
const FIREARM_CATALOG_PARKED_ROTATION_BY_ID = Object.freeze({
  'slot-10-ak47-gltf': WEAPON_TABLE_PARKING_ROTATION_BY_POSE.horizontal,
  'slot-18-fps-gun-gltf': WEAPON_TABLE_PARKING_ROTATION_BY_POSE.horizontal
});
const WEAPON_FLAT_TABLE_CORRECTION_CANDIDATES = Object.freeze([
  Object.freeze({ x: 0, z: 0 }),
  Object.freeze({ x: Math.PI * 0.5, z: 0 }),
  Object.freeze({ x: -Math.PI * 0.5, z: 0 }),
  Object.freeze({ x: 0, z: Math.PI * 0.5 }),
  Object.freeze({ x: 0, z: -Math.PI * 0.5 }),
  Object.freeze({ x: Math.PI, z: 0 }),
  Object.freeze({ x: 0, z: Math.PI })
]);

function measureWeaponFlatnessScore(object, preferAxis = 'x') {
  object.updateMatrixWorld(true);
  const box = snakeParkingBounds(object);
  if (!Number.isFinite(box.min.y) || !Number.isFinite(box.max.y)) return Number.POSITIVE_INFINITY;
  const size = box.getSize(new THREE.Vector3());
  const footprint = Math.max(size.x, size.z, 1e-6);
  const heightPenalty = size.y / footprint;
  const preferredLength = preferAxis === 'z' ? size.z : size.x;
  const crossLength = preferAxis === 'z' ? size.x : size.z;
  const alignmentPenalty = Math.max(0, crossLength - preferredLength) / footprint;
  return heightPenalty * 10 + alignmentPenalty;
}

function applyFlatTableWeaponParkingPose(object, parkingPose = 'horizontal') {
  if (!object?.isObject3D) return;
  const pose = WEAPON_TABLE_PARKING_ROTATION_BY_POSE[parkingPose] || WEAPON_TABLE_PARKING_ROTATION_BY_POSE.horizontal;
  const yaw = Number.isFinite(pose.yaw) ? pose.yaw : 0;
  const preferAxis = pose.preferAxis || 'x';
  const originalPosition = object.position.clone();
  // Measure in model space even when an async asset replaces an attached rig.
  const probe = object.clone(true);
  let best = WEAPON_FLAT_TABLE_CORRECTION_CANDIDATES[0];
  let bestScore = Number.POSITIVE_INFINITY;

  WEAPON_FLAT_TABLE_CORRECTION_CANDIDATES.forEach((candidate) => {
    probe.rotation.set(candidate.x, yaw, candidate.z);
    const score = measureWeaponFlatnessScore(probe, preferAxis);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  });

  object.position.copy(originalPosition);
  object.rotation.set(best.x, yaw, best.z);
  probe.rotation.copy(object.rotation);
  const box = snakeParkingBounds(probe);
  if (Number.isFinite(box.min.y)) {
    object.position.y += -box.min.y;
    object.updateMatrixWorld(true);
  }
}

function normalizeSnakeCaptureWeaponKind(weaponType = 'fighter') {
  return SNAKE_CAPTURE_WEAPON_KIND_MAP[weaponType] || weaponType || 'fighter';
}

function pullPointTowardCenter(point, amount = TILE_EDGE_INSET) {
  if (!point) return point;
  const planar = new THREE.Vector3(point.x, 0, point.z);
  const distance = planar.length();
  if (distance < 1e-6) {
    return point;
  }
  const pull = Math.min(amount, distance * 0.45);
  planar.normalize().multiplyScalar(pull);
  point.addScaledVector(planar, -1);
  return point;
}

function adjustHexColor(hex, amount) {
  const base = new THREE.Color(hex);
  const target = amount >= 0 ? new THREE.Color(0xffffff) : new THREE.Color(0x000000);
  base.lerp(target, Math.min(Math.abs(amount), 1));
  return `#${base.getHexString()}`;
}

function buildPerimeterSequence(size) {
  if (size <= 1) {
    return [{ row: 0, col: 0 }];
  }
  const sequence = [];
  for (let col = 0; col < size; col += 1) {
    sequence.push({ row: 0, col });
  }
  for (let row = 1; row < size; row += 1) {
    sequence.push({ row, col: size - 1 });
  }
  for (let col = size - 2; col >= 0; col -= 1) {
    sequence.push({ row: size - 1, col });
  }
  for (let row = size - 2; row >= 1; row -= 1) {
    sequence.push({ row, col: 0 });
  }
  return sequence;
}

function rotateSequenceToClosestPoint(sequence, scorePoint) {
  if (!Array.isArray(sequence) || sequence.length <= 1 || typeof scorePoint !== 'function') {
    return sequence;
  }
  let bestIndex = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  sequence.forEach((cell, idx) => {
    const score = scorePoint(cell, idx);
    if (score < bestScore) {
      bestScore = score;
      bestIndex = idx;
    }
  });
  if (bestIndex === 0) return sequence;
  return sequence.slice(bestIndex).concat(sequence.slice(0, bestIndex));
}

function buildSpiralGrid(size) {
  const cells = [];
  let left = 0;
  let right = size - 1;
  let top = 0;
  let bottom = size - 1;
  while (left <= right && top <= bottom) {
    for (let col = left; col <= right; col += 1) cells.push({ row: bottom, col });
    bottom -= 1;
    for (let row = bottom; row >= top; row -= 1) cells.push({ row, col: right });
    right -= 1;
    if (top <= bottom) {
      for (let col = right; col >= left; col -= 1) cells.push({ row: top, col });
      top += 1;
    }
    if (left <= right) {
      for (let row = top; row <= bottom; row += 1) cells.push({ row, col: left });
      left += 1;
    }
  }
  return cells;
}

function createPreciseSnakeTiles(scale = 1, physicalApex = false) {
  const center = 3;
  const spiral = buildSpiralGrid(7).slice(0, 48);
  const startColor = new THREE.Color('#22c55e');
  const midColorA = new THREE.Color('#84cc16');
  const midColorB = new THREE.Color('#facc15');
  const midColorC = new THREE.Color('#fb923c');
  const endColor = new THREE.Color('#ef4444');
  const gradientStops = [
    { at: 0, color: startColor },
    { at: 0.32, color: midColorA },
    { at: 0.58, color: midColorB },
    { at: 0.78, color: midColorC },
    { at: 1, color: endColor }
  ];
  const getGradientHex = (ratio) => {
    const t = clamp01(ratio);
    let left = gradientStops[0];
    let right = gradientStops[gradientStops.length - 1];
    for (let i = 0; i < gradientStops.length - 1; i += 1) {
      const a = gradientStops[i];
      const b = gradientStops[i + 1];
      if (t >= a.at && t <= b.at) {
        left = a;
        right = b;
        break;
      }
    }
    const span = Math.max(1e-6, right.at - left.at);
    const localT = clamp01((t - left.at) / span);
    return `#${left.color.clone().lerp(right.color, localT).getHexString()}`;
  };
  const outwardSpread = 1.56; // nudge tiles a bit farther from center
  const totalTiles = 50;
  const preciseTiles = spiral.map((cell, index) => {
    let level = 0;
    let localIndex = index;
    let baseTop = 0.07;
    let riseStep = 0.012;
    let size = 1.08; // make each tile slightly larger for readability
    if (index >= 24 && index < 40) {
      level = 1;
      localIndex = index - 24;
      baseTop = 0.88 + LEVEL_ONE_TILE_VERTICAL_OFFSET;
      riseStep = 0.022;
    } else if (index >= 40) {
      level = 2;
      localIndex = index - 40;
      baseTop = 1.66 + LEVEL_TWO_TILE_VERTICAL_OFFSET;
      riseStep = 0.048;
      size = 1.04;
    }
    const dx = cell.col - center;
    const dz = cell.row - center;
    return {
      id: index + 1,
      x: dx * outwardSpread * scale,
      z: dz * outwardSpread * scale,
      y: (baseTop + 0.26 / 2 + localIndex * riseStep) * scale,
      size: size * scale,
      color: getGradientHex(index / (totalTiles - 1))
    };
  });
  preciseTiles.push({
    id: 49,
    ...(physicalApex ? { width: 0.061 } : {}),
    x: -outwardSpread * 0.54 * scale,
    z: 0,
    y: (2.46 + LEVEL_TWO_TILE_VERTICAL_OFFSET) * scale,
    size: 1.03 * scale,
    color: getGradientHex(48 / (totalTiles - 1))
  });
  preciseTiles.push({
    id: 50,
    x: outwardSpread * 0.34 * scale,
    z: 0,
    y: (2.9 + LEVEL_TWO_TILE_VERTICAL_OFFSET) * scale,
    size: 1.18 * scale,
    color: getGradientHex(1)
  });
  return preciseTiles;
}

function getTileLevelById(tileId) {
  if (tileId >= 41) return 2;
  if (tileId >= 25) return 1;
  return 0;
}

function addPavementLayer(parent, size, thickness, bottomY, meshes, material = null) {
  const pavementMaterial =
    material ||
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6b7280'),
      roughness: 0.88,
      metalness: 0.35,
      envMapIntensity: 0.6
    });
  const pavement = new THREE.Mesh(new THREE.BoxGeometry(size, thickness, size), pavementMaterial);
  pavement.position.y = bottomY - thickness / 2;
  pavement.receiveShadow = true;
  parent.add(pavement);
  if (meshes) meshes.push(pavement);
  return pavement;
}

function buildPolyhavenTextureUrls(assetId) {
  const safe = String(assetId || '').trim();
  if (!safe) return null;
  const base = `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/${safe}/${safe}`;
  return {
    map: `${base}_diff_2k.jpg`,
    roughnessMap: `${base}_rough_2k.jpg`,
    normalMap: `${base}_nor_gl_2k.jpg`
  };
}

async function loadPolyhavenTextureSet(assetId, renderer) {
  if (!assetId) return null;
  if (POLYHAVEN_TEXTURE_CACHE.has(assetId)) {
    return POLYHAVEN_TEXTURE_CACHE.get(assetId);
  }
  const urls = buildPolyhavenTextureUrls(assetId);
  if (!urls) return null;
  const loader = new THREE.TextureLoader();
  const [map, roughnessMap, normalMap] = await Promise.all([
    loader.loadAsync(urls.map),
    loader.loadAsync(urls.roughnessMap),
    loader.loadAsync(urls.normalMap)
  ]);
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
  }
  const textureSet = {
    map,
    roughnessMap,
    normalMap,
    anisotropy: renderer?.capabilities?.getMaxAnisotropy?.() ?? 6
  };
  POLYHAVEN_TEXTURE_CACHE.set(assetId, textureSet);
  return textureSet;
}


async function loadSnakeDirectTextureSet(key, urls, renderer) {
  if (!key || !urls?.color) return null;
  const cacheKey = `snake-domino-cloth:${key}`;
  if (POLYHAVEN_TEXTURE_CACHE.has(cacheKey)) return POLYHAVEN_TEXTURE_CACHE.get(cacheKey);
  const loader = new THREE.TextureLoader();
  const [map, roughnessMap, normalMap] = await Promise.all([
    loader.loadAsync(urls.color),
    urls.roughness ? loader.loadAsync(urls.roughness) : Promise.resolve(null),
    urls.normal ? loader.loadAsync(urls.normal) : Promise.resolve(null)
  ]);
  if (map) applySRGBColorSpace(map);
  const textureSet = {
    map,
    roughnessMap,
    normalMap,
    anisotropy: renderer?.capabilities?.getMaxAnisotropy?.() ?? 6
  };
  POLYHAVEN_TEXTURE_CACHE.set(cacheKey, textureSet);
  return textureSet;
}

function applyTextureSetToMaterial(material, textureSet, repeat = 1) {
  if (!material || !textureSet) return;
  const repeatX = typeof repeat === 'number' ? repeat : (repeat?.x ?? 1);
  const repeatY = typeof repeat === 'number' ? repeat : (repeat?.y ?? repeatX);
  const { map, roughnessMap, normalMap, anisotropy } = textureSet;
  if (map) {
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(repeatX, repeatY);
    map.anisotropy = anisotropy ?? 6;
  }
  if (roughnessMap) {
    roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.repeat.set(repeatX, repeatY);
    roughnessMap.anisotropy = anisotropy ?? 6;
  }
  if (normalMap) {
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(repeatX, repeatY);
    normalMap.anisotropy = anisotropy ?? 6;
  }
  material.map = map || null;
  material.roughnessMap = roughnessMap || null;
  material.normalMap = normalMap || null;
  material.needsUpdate = true;
}

function createCaptureVehicleTexture(kind = 'fighter') {
  if (SNAKE_CAPTURE_VEHICLE_TEXTURE_MATERIAL_CACHE.has(kind)) {
    return SNAKE_CAPTURE_VEHICLE_TEXTURE_MATERIAL_CACHE.get(kind);
  }
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(canvas);
    SNAKE_CAPTURE_VEHICLE_TEXTURE_MATERIAL_CACHE.set(kind, fallback);
    return fallback;
  }
  const palettes = {
    fighter: ['#555f66', '#7f8c94', '#353d43', '#9caab2'],
    helicopter: ['#5f6871', '#848f99', '#343c42', '#a5b1ba'],
    drone: ['#8f98a1', '#c4ccd4', '#66707a', '#dce3ea'],
    javelin: ['#8f98a1', '#c4ccd4', '#66707a', '#dce3ea'],
    supportTruck: ['#8f98a1', '#c4ccd4', '#66707a', '#dce3ea'],
    generic: ['#55606a', '#74818b', '#313940', '#99a6af']
  };
  const tone = palettes[kind] ?? palettes.generic;
  ctx.fillStyle = tone[0];
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i += 1) {
    const w = 24 + ((i * 11) % 70);
    const h = 10 + ((i * 7) % 36);
    const x = (i * 37) % 256;
    const y = (i * 53) % 256;
    ctx.fillStyle = tone[(i % (tone.length - 1)) + 1];
    ctx.globalAlpha = 0.42 + ((i % 4) * 0.12);
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.4, 2.4);
  texture.anisotropy = 4;
  SNAKE_CAPTURE_VEHICLE_TEXTURE_MATERIAL_CACHE.set(kind, texture);
  return texture;
}

function createCaptureVehicleMaterial(kind = 'fighter') {
  const textureSet = SNAKE_CAPTURE_POLYHAVEN_TEXTURE_SETS.get(kind) || null;
  return new THREE.MeshStandardMaterial({
    map: textureSet?.map || createCaptureVehicleTexture(kind),
    normalMap: textureSet?.normalMap || null,
    roughnessMap: textureSet?.roughnessMap || null,
    roughness: 0.58,
    metalness: 0.2
  });
}

async function primeCaptureVehicleTextureSets(renderer = null) {
  const maxAnisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 6;
  const entries = Object.entries(SNAKE_CAPTURE_POLYHAVEN_TEXTURE_ASSETS);
  await Promise.all(
    entries.map(async ([kind, assetId]) => {
      if (!assetId || SNAKE_CAPTURE_POLYHAVEN_TEXTURE_SETS.has(kind)) return;
      const set = await loadPolyhavenTextureSet(assetId, renderer);
      if (!set) return;
      if (set.map) set.map.anisotropy = maxAnisotropy;
      if (set.roughnessMap) set.roughnessMap.anisotropy = maxAnisotropy;
      if (set.normalMap) set.normalMap.anisotropy = maxAnisotropy;
      SNAKE_CAPTURE_POLYHAVEN_TEXTURE_SETS.set(kind, set);
    })
  );
}

function applyCaptureTextureToOpaqueMeshes(root, kind = 'fighter') {
  if (!root) return;
  root.traverse((obj) => {
    if (!obj?.isMesh) return;
    const mat = obj.material;
    if (!mat || Array.isArray(mat) || mat.transparent || mat.opacity < 1) return;
    obj.material = createCaptureVehicleMaterial(kind);
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
}

function applyCaptureVehicleLook(root, kind = 'fighter') {
  applyCaptureTextureToOpaqueMeshes(root, kind);
  root?.traverse((node) => {
    if (!node?.isMesh) return;
    const name = `${node.name || ''}`.toLowerCase();
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    materials.forEach((mat) => {
      if (!mat?.color) return;
      if (/window|cockpit|glass|canopy|windshield/.test(name)) {
        mat.color.setHex(0x06080c);
        if ('metalness' in mat) mat.metalness = 0.52;
        if ('roughness' in mat) mat.roughness = 0.18;
        if ('transparent' in mat) mat.transparent = true;
        if ('opacity' in mat) mat.opacity = 0.94;
      } else if (/rotor|propell|blade|fan/.test(name)) {
        mat.color.set('#d4af37');
        if ('metalness' in mat) mat.metalness = 0.9;
        if ('roughness' in mat) mat.roughness = 0.2;
      }
      mat.needsUpdate = true;
    });
  });
}

function collectRotorNodes(root, kind = 'fighter') {
  const all = [];
  if (!root) return { all, topRotor: null, tailRotor: null };
  root.traverse((node) => {
    if (!node?.isObject3D) return;
    const name = `${node.name || ''}`.toLowerCase();
    if (/rotor|propell|blade|fan/.test(name)) all.push(node);
  });
  if (kind !== 'helicopter') {
    return { all, topRotor: all[0] || null, tailRotor: null };
  }
  let topRotor = null;
  let tailRotor = null;
  all.forEach((node) => {
    const pos = new THREE.Vector3();
    node.getWorldPosition(pos);
    if (!topRotor || pos.y > topRotor.y) topRotor = { node, y: pos.y };
    if (!tailRotor || Math.abs(pos.x) > Math.abs(tailRotor.x)) tailRotor = { node, x: pos.x };
  });
  return { all, topRotor: topRotor?.node || null, tailRotor: tailRotor?.node || null };
}

function spinCaptureRotors(rig, dtSeconds = 0) {
  if (!rig || dtSeconds <= 0) return;
  const speed = 32;
  if (rig.topRotor) rig.topRotor.rotateOnAxis(new THREE.Vector3(0, 1, 0), dtSeconds * speed);
  if (rig.tailRotor) rig.tailRotor.rotateOnAxis(new THREE.Vector3(1, 0, 0), dtSeconds * speed);
  const excluded = new Set([rig.topRotor, rig.tailRotor]);
  rig.rotorNodes?.forEach((node) => {
    if (!node || excluded.has(node)) return;
    node.rotation.y += dtSeconds * speed;
  });
}

const SNAKE_CHESS_TOKEN_KEYS = {
  pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k'
};

async function loadChessPiecePrototypes(renderer = null) {
  if (SNAKE_TOKEN_PROTOTYPE_CACHE.pieces) return SNAKE_TOKEN_PROTOTYPE_CACHE.pieces;
  if (!SNAKE_TOKEN_PROTOTYPE_CACHE.promise) {
    SNAKE_TOKEN_PROTOTYPE_CACHE.promise = loadChessBattleRoyalTokenPieces(createConfiguredGLTFLoader(renderer))
      .then((pieces) => {
        if (!pieces) return null;
        return Object.fromEntries(Object.entries(SNAKE_CHESS_TOKEN_KEYS).map(([name, key]) => {
          const piece = pieces[key];
          prepareLoadedModel(piece);
          return [name, piece];
        }));
      })
      .finally(() => { SNAKE_TOKEN_PROTOTYPE_CACHE.promise = null; });
  }
  const pieces = await SNAKE_TOKEN_PROTOTYPE_CACHE.promise;
  if (pieces) SNAKE_TOKEN_PROTOTYPE_CACHE.pieces = pieces;
  return pieces;
}

function scaleChessPieceToToken(piece, targetHeight) {
  if (!piece) return;
  piece.position.set(0, 0, 0);
  const box = new THREE.Box3().setFromObject(piece);
  const size = box.getSize(new THREE.Vector3());
  if (!size.y) return;
  const scale = targetHeight / size.y;
  piece.scale.setScalar(scale);
  piece.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(piece);
  const center = scaledBox.getCenter(new THREE.Vector3());
  piece.position.x -= center.x;
  piece.position.z -= center.z;
  piece.position.y -= scaledBox.min.y;
}

// The physical-layout bank was validated with the largest procedural pawn
// radius. Verify the actual loaded mesh vertices at the same game scale before
// admitting any authored piece set to that renderer.
const collectorPawnFitCache = new WeakMap();
function collectorPawnFits(prototype) {
  if (!prototype) return true; // Existing procedural fallback is validated.
  if (collectorPawnFitCache.has(prototype)) return collectorPawnFitCache.get(prototype);
  const piece = prototype.clone(true);
  scaleChessPieceToToken(piece, TOKEN_HEIGHT * CHESS_TOKEN_HEIGHT_SCALE);
  piece.updateMatrixWorld(true);
  const vertex = new THREE.Vector3();
  let valid = true;
  let count = 0;
  const maxRadius = TOKEN_RADIUS * 1.65 + 1e-6;
  piece.traverse(object => {
    if (!valid || !object.isMesh) return;
    const positions = object.geometry?.attributes?.position;
    if (!positions || object.isSkinnedMesh || object.morphTargetInfluences?.some(value => value !== 0)) {
      valid = false;
      return;
    }
    for (let index = 0; index < positions.count; index++) {
      vertex.fromBufferAttribute(positions,index).applyMatrix4(object.matrixWorld);
      count++;
      if (!Number.isFinite(vertex.lengthSq()) || Math.hypot(vertex.x,vertex.z) > maxRadius ||
          vertex.y < -1e-6 || vertex.y > TOKEN_HEIGHT + 1e-6) { valid = false; break; }
    }
  });
  valid = valid && count > 0;
  collectorPawnFitCache.set(prototype, valid);
  return valid;
}

function makeHeadMaterial(preset) {
  if (!preset) return null;
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(preset.color ?? '#ffffff'),
    metalness: clamp01(preset.metalness ?? 0),
    roughness: clamp01(preset.roughness ?? 0.1),
    transparent: (preset.transmission ?? 0) > 0,
    transmission: clamp01(preset.transmission ?? 0),
    ior: preset.ior ?? 1.5,
    thickness: preset.thickness ?? 0.4,
    clearcoat: 0.5,
    clearcoatRoughness: 0.06
  });
}

function collectHeadMeshes(piece) {
  const targets = [];
  if (!piece) return targets;
  const pbox = new THREE.Box3().setFromObject(piece);
  const height = pbox.max.y - pbox.min.y;
  const cutoff = pbox.max.y - height * 0.22;
  piece.traverse((node) => {
    if (!node?.isMesh) return;
    const mbox = new THREE.Box3().setFromObject(node);
    const size = new THREE.Vector3();
    mbox.getSize(size);
    const nearTop = mbox.max.y >= cutoff;
    const notFullBody = size.y <= height * 0.45;
    const name = node.name?.toLowerCase?.() ?? '';
    const nameHint = /(head|top|cap|finial|ball)/.test(name);
    if ((nearTop && notFullBody) || nameHint) {
      targets.push(node);
    }
  });
  return targets;
}

function applyHeadPresetToMeshes(meshes, preset) {
  if (!meshes || !preset) return;
  const list = Array.isArray(meshes) ? meshes : [meshes];
  const baseMaterial = makeHeadMaterial(preset);
  if (!baseMaterial) return;
  list.forEach((mesh) => {
    const heads = collectHeadMeshes(mesh);
    heads.forEach((head) => {
      const mats = Array.isArray(head.material) ? head.material : [head.material];
      mats.forEach((mat) => {
        if (!mat) return;
        if (mat.color?.set) {
          mat.color.set(baseMaterial.color);
        }
        if ('metalness' in mat) mat.metalness = clamp01(baseMaterial.metalness ?? 0);
        if ('roughness' in mat) mat.roughness = clamp01(baseMaterial.roughness ?? 0.1);
        mat.transparent = baseMaterial.transparent;
        mat.transmission = clamp01(baseMaterial.transmission ?? 0);
        mat.ior = baseMaterial.ior ?? 1.5;
        mat.thickness = baseMaterial.thickness ?? 0.4;
        if ('clearcoat' in mat) mat.clearcoat = 0.5;
        if ('clearcoatRoughness' in mat) mat.clearcoatRoughness = 0.06;
        mat.needsUpdate = true;
      });
      head.castShadow = true;
      head.receiveShadow = true;
    });
  });
}

function addChromeRailings(
  parent,
  {
    halfSize,
    topY,
    railHeight,
    gapWidth,
    gapCenter = 0,
    entrySide = 'front',
    addNet = false
  },
  meshes,
  theme = {}
) {
  const created = [];
  const material = new THREE.MeshPhysicalMaterial({
    color: toThreeColor(theme.metal, 0xf3f4f6),
    metalness: 1,
    roughness: 0.18,
    clearcoat: 0.35,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.1
  });
  const walkwayDepth = Math.min(halfSize, RAIL_WALKWAY_DEPTH);
  const lowerY = topY + TILE_SIZE * 0.05;
  const upperY = lowerY + railHeight;

  const entryAxis = entrySide === 'front' || entrySide === 'back' ? 'x' : 'z';
  const axisMin = -halfSize;
  const axisMax = halfSize;
  const gapHalf = Math.min(halfSize * 0.92, gapWidth / 2);
  let entryCenter = clamp(gapCenter, axisMin, axisMax);
  let entryMin = entryCenter - gapHalf;
  let entryMax = entryCenter + gapHalf;
  if (entryMin < axisMin) {
    const shift = axisMin - entryMin;
    entryMin += shift;
    entryMax += shift;
  }
  if (entryMax > axisMax) {
    const shift = entryMax - axisMax;
    entryMin -= shift;
    entryMax -= shift;
  }
  const minGap = TILE_SIZE * 0.35;
  if (entryMax - entryMin < minGap) {
    const center = (entryMin + entryMax) / 2;
    entryMin = clamp(center - minGap / 2, axisMin, axisMax);
    entryMax = clamp(center + minGap / 2, axisMin, axisMax);
  }

  const addMesh = (mesh) => {
    if (!mesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    created.push(mesh);
    if (meshes) meshes.push(mesh);
  };

  const addRail = (start, end, height) => {
    const direction = end.clone().sub(start);
    const length = direction.length();
    if (length < 1e-4) return null;
    const geom = new THREE.CylinderGeometry(RAIL_RADIUS, RAIL_RADIUS, length, 16);
    const rail = new THREE.Mesh(geom, material.clone());
    const center = start.clone().addScaledVector(direction, 0.5);
    rail.position.copy(center);
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    rail.position.y = height;
    return rail;
  };

  const addRailPair = (start, end) => {
    const baseStart = start.clone();
    baseStart.y = lowerY;
    const baseEnd = end.clone();
    baseEnd.y = lowerY;
    const highStart = start.clone();
    highStart.y = upperY;
    const highEnd = end.clone();
    highEnd.y = upperY;
    addMesh(addRail(baseStart, baseEnd, lowerY));
    addMesh(addRail(highStart, highEnd, upperY));
  };

  const postCache = new Set();

  const addPost = (x, z) => {
    const key = `${x.toFixed(4)}:${z.toFixed(4)}`;
    if (postCache.has(key)) return;
    postCache.add(key);
    const height = upperY - topY;
    if (height <= 0) return;
    const geom = new THREE.CylinderGeometry(RAIL_RADIUS * 1.25, RAIL_RADIUS * 1.25, height, 16);
    const post = new THREE.Mesh(geom, material.clone());
    post.position.set(x, topY + height / 2, z);
    addMesh(post);
  };

  const frontZ = halfSize;
  const backZ = -halfSize;
  const leftX = -halfSize;
  const rightX = halfSize;

  const addNetPanel = (side, startCoord, endCoord) => {
    if (!addNet) return;
    const length = Math.abs(endCoord - startCoord);
    const height = Math.max(0, upperY - topY);
    if (length < 1e-4 || height < 1e-4) return;
    const net = new THREE.Mesh(
      new THREE.PlaneGeometry(length, height),
      createRailNetMaterial(theme)
    );
    net.castShadow = false;
    net.receiveShadow = false;
    net.position.y = topY + height / 2;
    switch (side) {
      case 'front':
        net.position.x = (startCoord + endCoord) / 2;
        net.position.z = frontZ - RAIL_RADIUS * 0.3;
        net.rotation.y = Math.PI;
        break;
      case 'back':
        net.position.x = (startCoord + endCoord) / 2;
        net.position.z = backZ + RAIL_RADIUS * 0.3;
        break;
      case 'left':
        net.position.x = leftX + RAIL_RADIUS * 0.3;
        net.position.z = (startCoord + endCoord) / 2;
        net.rotation.y = Math.PI / 2;
        break;
      case 'right':
        net.position.x = rightX - RAIL_RADIUS * 0.3;
        net.position.z = (startCoord + endCoord) / 2;
        net.rotation.y = -Math.PI / 2;
        break;
      default:
        break;
    }
    addMesh(net);
  };

  const axisToVector = (side, coord) => {
    switch (side) {
      case 'front':
        return new THREE.Vector3(coord, 0, frontZ);
      case 'back':
        return new THREE.Vector3(coord, 0, backZ);
      case 'left':
        return new THREE.Vector3(leftX, 0, coord);
      case 'right':
        return new THREE.Vector3(rightX, 0, coord);
      default:
        return new THREE.Vector3(coord, 0, 0);
    }
  };

  const buildSegments = (side) => {
    const axis = side === 'front' || side === 'back' ? 'x' : 'z';
    const min = -halfSize;
    const max = halfSize;
    if (side !== entrySide) {
      return [[min, max]];
    }
    if (axis !== entryAxis) {
      return [[min, max]];
    }
    const segments = [];
    if (entryMin > min) segments.push([min, entryMin]);
    if (entryMax < max) segments.push([entryMax, max]);
    return segments;
  };

  const addSide = (side) => {
    buildSegments(side).forEach(([startCoord, endCoord]) => {
      const minCoord = Math.min(startCoord, endCoord);
      const maxCoord = Math.max(startCoord, endCoord);
      if (maxCoord - minCoord < 1e-4) return;
      const start = axisToVector(side, minCoord);
      const end = axisToVector(side, maxCoord);
      addRailPair(start, end);
      addNetPanel(side, minCoord, maxCoord);
      addPost(start.x, start.z);
      addPost(end.x, end.z);
    });
  };

  addSide('front');
  addSide('back');
  addSide('left');
  addSide('right');

  const walkwayReach = Math.max(0, walkwayDepth);
  if (walkwayReach > 0 && entrySide) {
    const directionMap = {
      front: new THREE.Vector3(0, 0, -1),
      back: new THREE.Vector3(0, 0, 1),
      left: new THREE.Vector3(1, 0, 0),
      right: new THREE.Vector3(-1, 0, 0)
    };
    const dir = directionMap[entrySide]?.clone();
    if (dir && dir.lengthSq() > 1e-6) {
      dir.normalize();
      const entryCoords = [entryMin, entryMax];
      entryCoords.forEach((coord) => {
        const start = axisToVector(entrySide, coord);
        const end = start.clone().addScaledVector(dir, walkwayReach);
        addRailPair(start, end);
        addPost(end.x, end.z);
      });
    }
  }

  return created;
}

function getRailingEntryConfig(levelIndex, indexToPosition) {
  if (levelIndex <= 0) {
    return { side: 'front', axis: 'x', center: null };
  }
  const stairInfo = STAIR_CONNECTIONS[levelIndex - 1];
  if (!stairInfo) {
    return { side: 'front', axis: 'x', center: null };
  }
  const fromPos = indexToPosition.get(stairInfo.from);
  const toPos = indexToPosition.get(stairInfo.to);
  if (!fromPos || !toPos) {
    return { side: 'front', axis: 'x', center: null };
  }
  const dx = fromPos.x - toPos.x;
  const dz = fromPos.z - toPos.z;
  if (Math.abs(dx) >= Math.abs(dz)) {
    return {
      side: dx >= 0 ? 'right' : 'left',
      axis: 'z',
      center: toPos.z
    };
  }
  return {
    side: dz >= 0 ? 'front' : 'back',
    axis: 'x',
    center: toPos.x
  };
}

function createChairClothTexture(chairOption, renderer) {
  const primary = chairOption?.primary ?? '#0f6a2f';
  const accent = chairOption?.accent ?? adjustHexColor(primary, -0.28);
  const highlight = chairOption?.highlight ?? adjustHexColor(primary, 0.22);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const shadow = adjustHexColor(accent, -0.22);
  const seam = adjustHexColor(accent, -0.35);

  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, adjustHexColor(primary, 0.2));
  gradient.addColorStop(0.5, primary);
  gradient.addColorStop(1, accent);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const repeat = 6;
  const spacing = canvas.width / repeat;
  const halfSpacing = spacing / 2;
  const lineWidth = Math.max(1.6, spacing * 0.06);

  ctx.strokeStyle = seam;
  ctx.lineWidth = lineWidth;
  ctx.globalAlpha = 0.9;
  for (let offset = -canvas.height; offset <= canvas.width + canvas.height; offset += spacing) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset - canvas.height, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + canvas.height, canvas.height);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = adjustHexColor(highlight, 0.18);
  ctx.lineWidth = lineWidth * 0.55;
  ctx.globalAlpha = 0.55;
  for (let offset = -canvas.height; offset <= canvas.width + canvas.height; offset += spacing) {
    ctx.beginPath();
    ctx.moveTo(offset + halfSpacing, 0);
    ctx.lineTo(offset + halfSpacing - canvas.height, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(offset + halfSpacing, 0);
    ctx.lineTo(offset + halfSpacing + canvas.height, canvas.height);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
  texture.repeat.set(2.5, 2.5);
  texture.needsUpdate = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createChairFabricMaterial(chairOption, renderer) {
  const clothTexture = createChairClothTexture(chairOption, renderer);
  const material = new THREE.MeshPhysicalMaterial({
    map: clothTexture,
    color: new THREE.Color('#ffffff'),
    roughness: 0.72,
    metalness: 0.08,
    clearcoat: 0.24,
    clearcoatRoughness: 0.38,
    sheen: 0.35,
    sheenColor: new THREE.Color('#ffffff'),
    sheenRoughness: 0.6
  });
  material.userData = {
    ...(material.userData || {}),
    chairId: chairOption?.id ?? 'default',
    clothTexture
  };
  return material;
}

function disposeChairMaterial(material) {
  if (!material) return;
  const texture = material.userData?.clothTexture;
  texture?.dispose?.();
  if (material.map && material.map !== texture) {
    material.map.dispose?.();
  }
  material.dispose();
}

let sharedKtx2Loader = null;

function createConfiguredGLTFLoader(renderer = null) {
  const loader = new GLTFLoader();
  loader.setCrossOrigin('anonymous');
  const draco = new DRACOLoader();
  draco.setDecoderPath(DRACO_DECODER_PATH);
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);

  if (!sharedKtx2Loader) {
    sharedKtx2Loader = new KTX2Loader();
    sharedKtx2Loader.setTranscoderPath(BASIS_TRANSCODER_PATH);
  }
  if (renderer) {
    try {
      sharedKtx2Loader.detectSupport(renderer);
    } catch (error) {
      console.warn('KTX2 detection failed', error);
    }
  }
  loader.setKTX2Loader(sharedKtx2Loader);
  return loader;
}


const GUNIFY_SPECULAR_GLOSSINESS_EXTENSION = 'KHR_materials_pbrSpecularGlossiness';
const isGltfAssetUrl = (url) => /\.gltf(?:[?#].*)?$/i.test(String(url || ''));

function cloneGltfJsonValue(value) {
  if (value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

function patchGunifySpecularGlossinessMaterials(gltfJson) {
  if (!gltfJson?.materials?.length) return gltfJson;
  let patchedAny = false;
  const patched = {
    ...gltfJson,
    materials: gltfJson.materials.map((material) => {
      const specGloss = material?.extensions?.[GUNIFY_SPECULAR_GLOSSINESS_EXTENSION];
      if (!specGloss) return material;
      patchedAny = true;
      const metallicRoughness = {
        ...(material.pbrMetallicRoughness || {}),
        metallicFactor: 0,
        roughnessFactor: Math.max(0.08, Math.min(1, 1 - (specGloss.glossinessFactor ?? 0.82)))
      };
      if (specGloss.diffuseFactor) metallicRoughness.baseColorFactor = cloneGltfJsonValue(specGloss.diffuseFactor);
      if (specGloss.diffuseTexture) metallicRoughness.baseColorTexture = cloneGltfJsonValue(specGloss.diffuseTexture);
      return {
        ...material,
        pbrMetallicRoughness: metallicRoughness,
        extensions: Object.fromEntries(
          Object.entries(material.extensions || {}).filter(
            ([extensionName]) => extensionName !== GUNIFY_SPECULAR_GLOSSINESS_EXTENSION
          )
        )
      };
    })
  };
  if (patchedAny && Array.isArray(patched.extensionsUsed)) {
    patched.extensionsUsed = patched.extensionsUsed.filter(
      (extensionName) => extensionName !== GUNIFY_SPECULAR_GLOSSINESS_EXTENSION
    );
  }
  return patched;
}

async function loadGunifyOriginalGltf(loader, candidateUrl) {
  const response = await fetch(candidateUrl, { mode: 'cors' });
  if (!response.ok) throw new Error(`Gunify GLTF fetch failed: ${response.status}`);
  const gltfJson = patchGunifySpecularGlossinessMaterials(await response.json());
  const basePath = new URL('.', new URL(candidateUrl, globalThis.location?.href || import.meta.url)).href;
  loader.setPath?.(basePath);
  loader.setResourcePath?.(basePath);
  return loader.parseAsync(JSON.stringify(gltfJson), basePath);
}

function applyGunifyWeaponTexturePolicy(material) {
  if (!material) return;
  ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'specularMap'].forEach((textureKey) => {
    const texture = material[textureKey];
    if (!texture) return;
    if (textureKey === 'map' || textureKey === 'emissiveMap') applySRGBColorSpace(texture);
    texture.flipY = false;
    texture.anisotropy = Math.max(texture.anisotropy || 1, 8);
    texture.needsUpdate = true;
  });
  if (typeof material.roughness === 'number') material.roughness = Math.min(0.9, Math.max(0.34, material.roughness));
  if (typeof material.metalness === 'number') material.metalness = Math.min(1, Math.max(0.18, material.metalness));
  material.needsUpdate = true;
}

function applyCaptureWeaponTexturePolicy(root, texturePolicy = 'preserveSource') {
  if (!root) return;
  root.traverse((node) => {
    if (!node?.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    materials.forEach((material) => {
      if (!material) return;
      if (texturePolicy === 'gunifyPbr') {
        applyGunifyWeaponTexturePolicy(material);
      } else {
        material.userData = { ...(material.userData || {}), sourceTexturePolicy: texturePolicy };
        material.needsUpdate = true;
      }
    });
  });
}

function applyOriginalTextureMapping(root) {
  if (!root) return;
  root.traverse((node) => {
    if (!node?.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    node.frustumCulled = false;
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    materials.forEach((material) => {
      if (material?.map) {
        applySRGBColorSpace(material.map);
        material.map.needsUpdate = true;
      }
      if (material?.emissiveMap) {
        applySRGBColorSpace(material.emissiveMap);
        material.emissiveMap.needsUpdate = true;
      }
      material.needsUpdate = true;
    });
  });
}

function normalizeMaterialTextures(material, maxAnisotropy = 8, { preserveGltfTextureMapping = false } = {}) {
  if (!material) return;
  const maps = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap'];
  maps.forEach((key) => {
    const tex = material[key];
    if (!tex) return;
    applySRGBColorSpace(tex);
    if (!preserveGltfTextureMapping) {
      tex.flipY = false;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    tex.anisotropy = Math.max(tex.anisotropy || 1, maxAnisotropy);
    tex.needsUpdate = true;
  });
}



function prepareLoadedModel(model) {
  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if (mat?.map) applySRGBColorSpace(mat.map);
        if (mat?.emissiveMap) applySRGBColorSpace(mat.emissiveMap);
      });
    }
  });
}

function fitFurniture(model, width, height, depth, floorY) {
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (!(Math.min(size.x, size.y, size.z) > 0)) throw new Error('Empty furniture model');
  model.scale.multiply(new THREE.Vector3(width / size.x, height / size.y, depth / size.z));
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.add(new THREE.Vector3(-center.x, floorY - box.min.y, -center.z));
}

function extractChairMaterials(model) {
  const upholstery = new Set();
  const metal = new Set();
  model.traverse((obj) => {
    if (obj.isMesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if (!mat) return;
        if (mat.map) applySRGBColorSpace(mat.map);
        if (mat.emissiveMap) applySRGBColorSpace(mat.emissiveMap);
        const bucket = (mat.metalness ?? 0) > 0.35 ? metal : upholstery;
        bucket.add(mat);
      });
    }
  });
  const upholsteryArr = Array.from(upholstery);
  const metalArr = Array.from(metal);
  return {
    seat: upholsteryArr[0] ?? metalArr[0] ?? null,
    leg: metalArr[0] ?? upholsteryArr[0] ?? null,
    upholstery: upholsteryArr,
    metal: metalArr
  };
}

function buildPolyhavenModelUrls(assetId) {
  if (!assetId) return [];
  const id = assetId.trim();
  const lower = id.toLowerCase();
  return [
    `https://dl.polyhaven.org/file/ph-assets/Models/gltf/2k/${id}/${id}_2k.gltf`,
    `https://dl.polyhaven.org/file/ph-assets/Models/gltf/2k/${lower}/${lower}_2k.gltf`,
    `https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/${id}/${id}_1k.gltf`,
    `https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/${lower}/${lower}_1k.gltf`,
    `https://dl.polyhaven.org/file/ph-assets/Models/glb/${id}.glb`,
    `https://dl.polyhaven.org/file/ph-assets/Models/glb/${lower}.glb`
  ];
}

async function loadPolyhavenModel(assetId, renderer = null) {
  if (!assetId) throw new Error('Missing Poly Haven asset id');
  const loader = createConfiguredGLTFLoader(renderer);
  const urls = buildPolyhavenModelUrls(assetId);
  let gltf = null;
  let lastError = null;
  for (const url of urls) {
    try {
      gltf = await loader.loadAsync(url);
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!gltf) {
    throw lastError || new Error(`Failed to load model for ${assetId}`);
  }
  const root = gltf.scene || gltf.scenes?.[0] || gltf;
  prepareLoadedModel(root);
  return root;
}

function fitTableModelToArena(model) {
  // Keep both axes wide enough for the rotating board on narrow imports.
  const diameter = TABLE_MODEL_TARGET_DIAMETER;
  fitFurniture(model, diameter, TABLE_HEIGHT - FLOOR_Y, diameter, FLOOR_Y);
  return { surfaceY: TABLE_HEIGHT, radius: diameter / 2 };
}

function applyChairThemeMaterials(three, theme) {
  const mats = three?.chairMaterials;
  if (!mats) return;
  const seatColor = theme?.seatColor ?? DEFAULT_CHAIR_OPTION.primary;
  const legColor = theme?.legColor ?? DEFAULT_CHAIR_OPTION.legColor ?? DEFAULT_STOOL_THEME.legColor;
  if (mats.seat?.color) {
    mats.seat.color.set(seatColor);
    mats.seat.needsUpdate = true;
  }
  if (mats.leg?.color) {
    mats.leg.color.set(legColor);
    mats.leg.needsUpdate = true;
  }
  (mats.upholstery ?? []).forEach((mat) => {
    if (mat?.color) {
      mat.color.set(seatColor);
      mat.needsUpdate = true;
    }
  });
  (mats.metal ?? []).forEach((mat) => {
    if (mat?.color) {
      mat.color.set(legColor);
      mat.needsUpdate = true;
    }
  });
}

function disposeFurniture(template) {
  const resources = new Set();
  template?.traverse(node => {
    if (!node.isMesh) return;
    resources.add(node.geometry);
    for (const material of [node.material].flat()) {
      for (const property of Object.values(material)) {
        if (property?.isTexture) resources.add(property);
      }
      resources.add(material);
    }
  });
  resources.forEach(resource => resource?.dispose());
}

function createProceduralChair(theme) {
  return buildArenaChair({
    style: arenaChairStyle(theme.id), width: SEAT_WIDTH, depth: SEAT_DEPTH,
    floorY: -SEAT_HEIGHT, seatY: 0, backHeight: CHAIR_BACK_HEIGHT,
    seatColor: theme.seatColor, legColor: theme.legColor
  });
}

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

function remapTakeoffLandingProgress(progress, takeoff = 0.2, landing = 0.24) {
  const clamped = clamp01(progress);
  const safeTakeoff = clamp01(takeoff);
  const safeLanding = clamp01(landing);
  const core = Math.max(0.01, 1 - safeTakeoff - safeLanding);
  const shifted = clamp01((clamped - safeTakeoff) / core);
  return shifted;
}

function removeAnimationsByType(list, type) {
  if (!Array.isArray(list) || !type) return;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i]?.type === type) { list[i].dispose?.(); list.splice(i, 1); }
  }
}

function getDiceOrientationQuaternion(val) {
  const orientations = {
    1: new THREE.Euler(0, 0, 0),
    2: new THREE.Euler(-Math.PI / 2, 0, 0),
    3: new THREE.Euler(0, 0, Math.PI / 2),
    4: new THREE.Euler(0, 0, -Math.PI / 2),
    5: new THREE.Euler(Math.PI / 2, 0, 0),
    6: new THREE.Euler(Math.PI, 0, 0)
  };
  const euler = orientations[val] || orientations[1];
  return new THREE.Quaternion().setFromEuler(euler);
}

function setDiceOrientation(dice, val, quaternion) {
  const q = quaternion ?? getDiceOrientationQuaternion(val);
  dice.setRotationFromQuaternion(q);
  return q;
}

// Smaller dice on multi-piece boards can use a lighter mesh with the same pip layout.
function makeDice(theme = {}, { compact = false } = {}) {
  const dice = new THREE.Group();

  const bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: toThreeColor(theme.body, '#ffffff'),
    metalness: Number.isFinite(theme.bodyMetalness) ? theme.bodyMetalness : 0.25,
    roughness: Number.isFinite(theme.bodyRoughness) ? theme.bodyRoughness : 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
    reflectivity: 0.75,
    envMapIntensity: 1.4
  });

  const pipMaterial = new THREE.MeshPhysicalMaterial({
    color: toThreeColor(theme.pip, '#0a0a0a'),
    roughness: Number.isFinite(theme.pipRoughness) ? theme.pipRoughness : 0.05,
    metalness: Number.isFinite(theme.pipMetalness) ? theme.pipMetalness : 0.6,
    clearcoat: 0.9,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.1,
    emissive: toThreeColor(theme.pipEmissive, '#0f172a'),
    emissiveIntensity: 0.35
  });

  const rimMaterial = new THREE.MeshPhysicalMaterial({
    color: toThreeColor(theme.rim, '#ffd700'),
    emissive: toThreeColor(theme.rimEmissive, '#3a2a00'),
    emissiveIntensity: 0.55,
    metalness: 1,
    roughness: 0.18,
    reflectivity: 1,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });

  const body = new THREE.Mesh(
    new RoundedBoxGeometry(DICE_SIZE, DICE_SIZE, DICE_SIZE, compact ? 3 : 6, DICE_CORNER_RADIUS),
    bodyMaterial
  );
  body.castShadow = true;
  body.receiveShadow = true;
  dice.add(body);

  const pipGeo = new THREE.SphereGeometry(
    DICE_PIP_RADIUS,
    compact ? 12 : 36,
    compact ? 8 : 24,
    0,
    Math.PI * 2,
    0,
    Math.PI
  );
  pipGeo.rotateX(Math.PI);
  pipGeo.computeVertexNormals();
  const pipRimGeo = new THREE.RingGeometry(DICE_PIP_RIM_INNER, DICE_PIP_RIM_OUTER, compact ? 16 : 64);
  const half = DICE_SIZE / 2;
  const faceDepth = half - DICE_FACE_INSET * 0.6;
  const spread = DICE_PIP_SPREAD;

  const faces = [
    { normal: new THREE.Vector3(0, 1, 0), points: [[0, 0]] },
    {
      normal: new THREE.Vector3(0, 0, 1),
      points: [
        [-spread, -spread],
        [spread, spread]
      ]
    },
    {
      normal: new THREE.Vector3(1, 0, 0),
      points: [
        [-spread, -spread],
        [0, 0],
        [spread, spread]
      ]
    },
    {
      normal: new THREE.Vector3(-1, 0, 0),
      points: [
        [-spread, -spread],
        [-spread, spread],
        [spread, -spread],
        [spread, spread]
      ]
    },
    {
      normal: new THREE.Vector3(0, 0, -1),
      points: [
        [-spread, -spread],
        [-spread, spread],
        [0, 0],
        [spread, -spread],
        [spread, spread]
      ]
    },
    {
      normal: new THREE.Vector3(0, -1, 0),
      points: [
        [-spread, -spread],
        [-spread, 0],
        [-spread, spread],
        [spread, -spread],
        [spread, 0],
        [spread, spread]
      ]
    }
  ];

  const count = faces.reduce((sum, face) => sum + face.points.length, 0);
  const pips = new THREE.InstancedMesh(pipGeo, pipMaterial, count);
  pips.castShadow = pips.receiveShadow = true;
  const rims = new THREE.InstancedMesh(pipRimGeo, rimMaterial, count);
  rims.receiveShadow = true;
  rims.renderOrder = 6;
  const pose = new THREE.Object3D();
  let index = 0;
  faces.forEach(({ normal, points }) => {
    const n = normal.clone().normalize();
    const helper = Math.abs(n.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const xAxis = new THREE.Vector3().crossVectors(helper, n).normalize();
    const yAxis = new THREE.Vector3().crossVectors(n, xAxis).normalize();

    points.forEach(([gx, gy]) => {
      const base = new THREE.Vector3()
        .addScaledVector(xAxis, gx)
        .addScaledVector(yAxis, gy)
        .addScaledVector(n, faceDepth - DICE_PIP_DEPTH * 0.5);

      pose.position.copy(base).addScaledVector(n, DICE_PIP_DEPTH);
      pose.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      pose.updateMatrix();
      pips.setMatrixAt(index, pose.matrix);

      pose.position.copy(base).addScaledVector(n, DICE_PIP_RIM_OFFSET);
      pose.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      pose.updateMatrix();
      rims.setMatrixAt(index++, pose.matrix);
    });
  });
  dice.add(pips, rims);

  dice.userData.materials = {
    body: bodyMaterial,
    pip: pipMaterial,
    rim: rimMaterial
  };

  dice.userData.setValue = (val, { immediate = true } = {}) => {
    dice.userData.currentValue = val;
    const target = getDiceOrientationQuaternion(val);
    dice.userData.targetQuaternion = target.clone();
    if (immediate) {
      dice.userData.appliedQuaternion = setDiceOrientation(dice, val, target);
    }
  };
  dice.userData.gripHalfExtent = DICE_SIZE * 0.5;
  dice.userData.currentValue = 1;
  dice.userData.setValue(1, { immediate: true });
  return dice;
}

export function computeDiceThrowLayout(board, seatIndex, count) {
  const result = { basePositions: [], startPositions: [], travelVectors: [], bouncePoints: [], retreatVectors: [], edgeNormals: [] };
  const anchor = board?.seatAnchors?.[seatIndex];
  if (!board?.root || !anchor) return result;
  board.root.updateWorldMatrix(true, true);
  const center = board.root.getWorldPosition(new THREE.Vector3());
  const seat = anchor.getWorldPosition(new THREE.Vector3());
  const outward = seat.clone().sub(center).setY(0).normalize();
  const lateral = new THREE.Vector3(-outward.z, 0, outward.x);
  const tableRadius = board.tableInfo?.radius ?? TABLE_RADIUS;
  // Roll inward from the pickup point in front of this seat. Allow more
  // room near a corner (the two diagonal seats in a three-player game).
  const worldScale = board.root.getWorldScale(new THREE.Vector3());
  const edgeRadius = board.tableInfo?.getOuterRadius?.(outward) ?? tableRadius;
  const dieMargin = DICE_SIZE * Math.max(worldScale.x, worldScale.z) * 0.5 + 0.008;
  const radius = Math.min(SEATING_TABLE_RADIUS * 0.83, tableRadius - 0.14, edgeRadius - dieMargin);
  const boardEdge = BOARD_RADIUS * 1.16 / Math.max(Math.abs(outward.x), Math.abs(outward.z), 0.7);
  const run = Math.max(0, Math.min(0.09, radius - boardEdge - dieMargin * 2));
  const surfaceY = board.tableInfo?.surfaceY ?? TABLE_HEIGHT;
  for (let i = 0; i < count; i++) {
    const offset = (i - (count - 1) / 2) * DICE_SIZE * worldScale.x * 1.35;
    const radial = Math.sqrt(Math.max(0, radius * radius - offset * offset));
    const world = center.clone().addScaledVector(outward, radial).addScaledVector(lateral, offset);
    world.y = surfaceY + DICE_SIZE * worldScale.y * 0.5 + 0.002;
    const base = board.root.worldToLocal(world.clone());
    const landing = board.root.worldToLocal(world.addScaledVector(outward, -run));
    result.basePositions.push(base); result.startPositions.push(base.clone());
    result.bouncePoints.push(landing); result.travelVectors.push(landing.clone().sub(base));
    result.retreatVectors.push(new THREE.Vector3()); result.edgeNormals.push(outward.clone());
  }
  return result;
}

function attachSnakeSeatActor(model, chair, seatIndex = 0) {
  const restored = createRestoredSeatedHumanActor(model, chair, {
    seatHeight: 0, seatedZOffset: SEATED_HUMAN_SEAT_Z_OFFSET
  });
  if (!restored) return null;
  const { actor, rig } = restored;
  actor.rotation.set(0, 0, 0);
  applyLudoSeatedHumanPose(rig, 'idle', 1, 0, {}, { idleBreathAmp: 0 }, chair.userData.supportsArmrest !== false);
  // Foot bones are above the soles by a different amount on each rig.
  // Measure the posed mesh once on attachment, never in the frame loop.
  chair.updateWorldMatrix(true, true);
  alignLudoHumanFeet(actor, rig, FLOOR_Y);
  const soles = new THREE.Box3().setFromObject(actor, true).min.y;
  const hips = chair.worldToLocal(rig.hips.getWorldPosition(new THREE.Vector3()));
  if (Number.isFinite(soles)) actor.position.y += FLOOR_Y - soles;
  actor.position.z += SEATED_HUMAN_SEAT_Z_OFFSET - hips.z;
  // Update skinned meshes' inverse bind matrices before the first render.
  actor.updateMatrixWorld(true);
  // Turi already has a lap pose. Bring the opponents' hands inside the
  // chair width before capturing the rest pose used after a die throw.
  const interaction = createSnakeHumanInteraction(actor, { relaxArms: seatIndex !== 0 });
  const rest = [...rig.saved.keys()].map(bone => [bone, bone.position.clone(), bone.quaternion.clone()]);
  return {
    actor, rig, headScale: rig.head?.scale.clone(),
    interaction,
    diceHand: createLudoDiceHand(rig),
    reset() {
      rest.forEach(([bone, position, rotation]) => {
        bone.position.copy(position);
        bone.quaternion.copy(rotation);
      });
      actor.updateWorldMatrix(true, true);
    }
  };
}

// Frame all four reserve slots and the die at phone widths. On wide displays
// use the short side, so switching cameras never leaves a tiny board.
export function getSnakeOverheadDistance(aspect) {
  if (!(aspect > 0)) return CAMERA_BASE_RADIUS * CAMERA_TOPDOWN_RADIUS_FACTOR;
  const lane = TABLE_MODEL_TARGET_DIAMETER / 2 - 0.08 * UNITS_PER_METRE;
  const halfFov = THREE.MathUtils.degToRad(CAMERA_FOV / 2);
  return clamp(
    lane / (Math.tan(halfFov) * Math.min(aspect, 1)) + BOARD_FOCUS_RISE,
    CAMERA_BASE_RADIUS * CAMERA_TOPDOWN_MIN_RADIUS_FACTOR,
    CAMERA_BASE_RADIUS * CAMERA_TOPDOWN_MAX_RADIUS_FACTOR
  );
}

function fitSnakeSeatedView(head, _board, target, _aspect, eye) {
  // Ludo locks the viewpoint to the local player's eye and uses a fixed lens.
  // Do not widen the lens to fit Snake's board: that changes every asset's scale.
  // A failed resolution leaves the fallback untouched. Never accumulate lift
  // across repeated resets while a player model is loading or has no head.
  if (resolveSeatedPlayerEyePosition(head, target, eye)) {
    eye.y += SEATED_CAMERA_HEIGHT_LIFT;
  }
  return SEATED_PLAYER_VIEW.fov;
}

function createDiceRollAnimation(diceArray, { basePositions, values = [], rollId, actor, visibility, startedAt = performance.now() }) {
  const releaseAt = startedAt + LUDO_DICE_TIMING.release;
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const contact = actor && createLudoDiceContact(actor.diceHand, diceArray[0], DICE_SIZE);
  const handThrow = contact && createLudoDiceThrow(contact, diceArray[0], basePositions[0]);
  let handDone = !handThrow;
  let flights;
  let landed = false;
  let targetValues = values;
  const applyFaces = () => {
    if (targetValues.length) {
      diceArray.forEach((die, index) => die.userData.setValue?.(targetValues[index] ?? targetValues[0]));
    }
  };
  const dispose = () => {
    if (!handDone) actor.reset();
    visibility.dispose();
  };
  return {
    type: 'diceRoll',
    rollId,
    dispose,
    setTargetValues(next = []) {
      if (!next.length) return;
      targetValues = next;
      if (landed) applyFaces();
    },
    update(now) {
      if (!handDone) {
        actor.reset();
        handDone = updateLudoDiceThrow(handThrow, now - startedAt).done;
        if (handDone) actor.reset();
      }
      if (!landed && now >= releaseAt) {
        // Capture the exact hand release transform before any die starts to spin.
        flights ??= diceArray.map((die, index) => createLudoDiceFlight(die, basePositions[index], {
          startedAt: releaseAt, bounceHeight: DICE_BOUNCE_HEIGHT, reducedMotion
        }));
        landed = flights.map(flight => flight.update(now)).every(Boolean);
        // Ease out of the tumble onto the resolved face. Rolling onto a
        // corner raises the die so the lower edges cannot cut through felt.
        const faceBlend = THREE.MathUtils.smoothstep(now - releaseAt, LUDO_DICE_FLIGHT_MS - 290, LUDO_DICE_FLIGHT_MS);
        diceArray.forEach((die, index) => {
          const value = targetValues[index] ?? targetValues[0];
          if (value && faceBlend > 0) die.quaternion.slerp(getDiceOrientationQuaternion(value), faceBlend);
          const { x, y, z, w } = die.quaternion;
          const height = Math.abs(2 * (x*y + z*w)) + Math.abs(1 - 2 * (x*x + z*z)) + Math.abs(2 * (y*z - x*w));
          die.position.y = Math.max(die.position.y, basePositions[index].y + (height - 1) * DICE_SIZE * .5);
        });
        if (landed) applyFaces();
      }
      visibility.update(now);
      const done = now - startedAt >= LUDO_DICE_PRESENTATION_MS + SNAKE_DICE_READ_MS;
      if (done) dispose();
      return done;
    }
  };
}

function createDiceSettleAnimation(diceArray, { basePositions, baseY, startStates = [] }) {
  // Pool Royale break dice does one real roll, then resolves directly to the result face.
  // Keep Snake & Ladder identical: the start phase performs the roll; this phase only
  // calibrates the final server/local value without a second distracting roll.
  const start = performance.now();
  const startPositions = diceArray.map((die, index) => startStates[index]?.position?.clone?.() ?? die.position.clone());
  const startQuaternions = diceArray.map((die, index) => startStates[index]?.quaternion?.clone?.() ?? die.quaternion.clone());
  const targetPositions = basePositions.map((base) =>
    base ? new THREE.Vector3(base.x, baseY, base.z) : null
  );
  const targetQuaternions = diceArray.map((die) => {
    if (die.userData?.targetQuaternion) return die.userData.targetQuaternion.clone();
    const fallback = getDiceOrientationQuaternion(die.userData?.currentValue ?? 1);
    die.userData.targetQuaternion = fallback.clone();
    return fallback;
  });

  return {
    type: 'diceSettle',
    update: (now) => {
      const t = Math.min((now - start) / Math.max(1, DICE_SETTLE_DURATION), 1);
      const eased = easeOutCubic(t);
      diceArray.forEach((die, index) => {
        const startPos = startPositions[index] ?? die.position;
        const targetPos = targetPositions[index];
        if (targetPos) {
          die.position.copy(startPos.clone().lerp(targetPos, eased));
          die.position.y = THREE.MathUtils.lerp(startPos.y, targetPos.y, eased);
        }
        const targetQuat = targetQuaternions[index];
        const startQuat = startQuaternions[index];
        if (targetQuat && startQuat) {
          die.quaternion.copy(startQuat).slerp(targetQuat, eased);
        }
      });
      if (t >= 1) {
        diceArray.forEach((die, index) => {
          const targetPos = targetPositions[index];
          const targetQuat = targetQuaternions[index];
          if (targetPos) die.position.copy(targetPos);
          if (targetQuat) {
            die.setRotationFromQuaternion(targetQuat);
            die.userData.appliedQuaternion = targetQuat.clone();
          }
        });
        return true;
      }
      return false;
    }
  };
}


function drawTileLabel(canvas, number, kind) {
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const text = String(number);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const radius = size * 0.44;
  const ring = ctx.createLinearGradient(size * 0.18, size * 0.18, size * 0.82, size * 0.82);
  ring.addColorStop(0, 'rgba(255,255,255,0.92)');
  ring.addColorStop(1, 'rgba(56,189,248,0.72)');
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10,26,44,0.79)';
  ctx.fill();
  ctx.lineWidth = size * 0.035;
  ctx.strokeStyle = ring;
  ctx.stroke();

  ctx.font = `800 ${size * 0.54}px 'Inter', 'Segoe UI', sans-serif`;
  ctx.lineWidth = size * 0.075;
  ctx.strokeStyle = 'rgba(2,6,23,0.9)';
  ctx.strokeText(text, size / 2, size / 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, size / 2, size / 2);
  paintSnakeBadge(ctx, size, kind);
}

function createTileLabel(number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  drawTileLabel(canvas, number, 'tile');
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const planeSize = TILE_SIZE * 0.68;
  const geometry = new THREE.PlaneGeometry(planeSize, planeSize);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 10;
  mesh.rotation.x = -Math.PI / 2;
  mesh.userData = { texture, geometry, number, kind: 'tile' };
  return mesh;
}

export function updateSnakeBoardLabels(labelGroup, guides) {
  for (const { userData } of labelGroup.children) {
    const { number, texture } = userData;
    const kind = guides.get(number)?.kind ?? 'tile';
    if (kind === userData.kind) continue;
    drawTileLabel(texture.image, number, kind);
    texture.needsUpdate = true;
    userData.kind = kind;
  }
}

function createTileMaterialSet(baseColor, palette = {}, normalMap = null) {
  const topBlend = Number.isFinite(palette.topBlend) ? palette.topBlend : 0.08;
  const topColor = palette.topColor
    ? toThreeColor(palette.topColor, baseColor)
    : baseColor.clone().lerp(new THREE.Color(0xffffff), topBlend);
  const sideBase = toThreeColor(palette.side, TILE_SIDE_COLOR);
  const bottomBase = toThreeColor(palette.bottom, TILE_BOTTOM_COLOR);
  const sideColor = sideBase.clone().lerp(topColor.clone(), Number.isFinite(palette.sideBlend) ? palette.sideBlend : 0.35);
  const bottomColor = bottomBase
    .clone()
    .lerp(topColor.clone(), Number.isFinite(palette.bottomBlend) ? palette.bottomBlend : 0.2);

  const topMaterial = new THREE.MeshPhysicalMaterial({
    color: topColor,
    roughness: Number.isFinite(palette.topRoughness) ? palette.topRoughness : 0.39,
    metalness: Number.isFinite(palette.topMetalness) ? palette.topMetalness : 0.08,
    clearcoat: Number.isFinite(palette.topClearcoat) ? palette.topClearcoat : 0.42,
    clearcoatRoughness: Number.isFinite(palette.topClearcoatRoughness) ? palette.topClearcoatRoughness : 0.28,
    normalMap,
    normalScale: new THREE.Vector2(0.68, 0.68),
    emissive: toThreeColor(palette.topEmissive, 0x101321),
    emissiveIntensity: Number.isFinite(palette.topEmissiveIntensity) ? palette.topEmissiveIntensity : 0.28,
    envMapIntensity: Number.isFinite(palette.topEnvMapIntensity) ? palette.topEnvMapIntensity : 0.82
  });
  topMaterial.shadowSide = THREE.DoubleSide;

  const sideMaterial = new THREE.MeshStandardMaterial({
    color: sideColor,
    roughness: Number.isFinite(palette.sideRoughness) ? palette.sideRoughness : 0.68,
    metalness: Number.isFinite(palette.sideMetalness) ? palette.sideMetalness : 0.04,
    normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    emissive: toThreeColor(palette.sideEmissive, 0x080c18),
    emissiveIntensity: Number.isFinite(palette.sideEmissiveIntensity) ? palette.sideEmissiveIntensity : 0.14,
    envMapIntensity: Number.isFinite(palette.sideEnvMapIntensity) ? palette.sideEnvMapIntensity : 0.32
  });
  sideMaterial.shadowSide = THREE.FrontSide;

  const bottomMaterial = new THREE.MeshStandardMaterial({
    color: bottomColor,
    roughness: Number.isFinite(palette.bottomRoughness) ? palette.bottomRoughness : 0.7,
    metalness: Number.isFinite(palette.bottomMetalness) ? palette.bottomMetalness : 0.08,
    emissive: toThreeColor(palette.bottomEmissive, 0x05070e),
    emissiveIntensity: Number.isFinite(palette.bottomEmissiveIntensity) ? palette.bottomEmissiveIntensity : 0.1,
    envMapIntensity: Number.isFinite(palette.bottomEnvMapIntensity) ? palette.bottomEnvMapIntensity : 0.24
  });

  return {
    materials: [sideMaterial, sideMaterial, topMaterial, bottomMaterial, sideMaterial, sideMaterial],
    topMaterial,
    sideMaterial,
    bottomMaterial
  };
}

function resetTileAppearance(tile) {
  const { topMaterial, sideMaterial, bottomMaterial, baseColor } = tile.userData ?? {};
  if (topMaterial && baseColor) {
    topMaterial.color.copy(baseColor);
    topMaterial.emissive?.setRGB(0, 0, 0);
  }
  if (sideMaterial) {
    sideMaterial.emissive?.setRGB(0, 0, 0);
  }
  if (bottomMaterial) {
    bottomMaterial.emissive?.setRGB(0, 0, 0);
  }
  if (!topMaterial && tile.material?.color && baseColor) {
    tile.material.color.copy(baseColor);
    tile.material.emissive?.setRGB(0, 0, 0);
  }
}

function applyTileHighlight(tile, color, intensity = 1) {
  const { topMaterial, sideMaterial, bottomMaterial } = tile.userData ?? {};
  if (topMaterial?.emissive) {
    topMaterial.emissive.copy(color).multiplyScalar(intensity);
  }
  if (sideMaterial?.emissive) {
    sideMaterial.emissive
      .copy(color)
      .multiplyScalar(intensity * TILE_SIDE_EMISSIVE_SCALE);
  }
  if (bottomMaterial?.emissive) {
    bottomMaterial.emissive
      .copy(color)
      .multiplyScalar(intensity * TILE_BOTTOM_EMISSIVE_SCALE);
  }
  if (!topMaterial && tile.material?.emissive) {
    tile.material.emissive.copy(color).multiplyScalar(intensity);
  }
}

function makeRailTexture(theme = {}) {
  const woodLight = theme.woodLight ?? '#b08968';
  const woodDark = theme.woodDark ?? '#8b5e34';
  const highlight = theme.woodHighlight ?? 'rgba(255,255,255,0.06)';
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = woodLight;
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = woodDark;
  for (let i = 0; i < 16; i++) {
    ctx.fillRect(0, i * 4 + (i % 2 ? 1 : 0), 128, 2);
  }
  ctx.fillStyle = highlight;
  for (let i = 0; i < 12; i++) {
    ctx.fillRect(0, i * 6, 128, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let railNetTextureCache = { key: null, texture: null };

function getRailNetTexture(theme = {}) {
  const key = JSON.stringify({
    netPrimary: theme.netPrimary,
    netSecondary: theme.netSecondary,
    netOpacity: theme.netOpacity,
    netColor: theme.netColor
  });
  if (railNetTextureCache.texture && railNetTextureCache.key === key) {
    return railNetTextureCache.texture;
  }
  railNetTextureCache.texture?.dispose?.();
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.strokeStyle = theme.netPrimary ?? 'rgba(148, 163, 184, 0.7)';
  ctx.lineWidth = 2;
  const spacing = 16;
  for (let i = 0; i <= c.width; i += spacing) {
    ctx.beginPath();
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, c.height);
    ctx.stroke();
  }
  for (let j = 0; j <= c.height; j += spacing) {
    ctx.beginPath();
    ctx.moveTo(0, j + 0.5);
    ctx.lineTo(c.width, j + 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = theme.netSecondary ?? 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= c.width; i += spacing / 2) {
    ctx.beginPath();
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, c.height);
    ctx.stroke();
  }
  for (let j = 0; j <= c.height; j += spacing / 2) {
    ctx.beginPath();
    ctx.moveTo(0, j + 0.5);
    ctx.lineTo(c.width, j + 0.5);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  railNetTextureCache = { key, texture: tex };
  return tex;
}

function createRailNetMaterial(theme = {}) {
  return new THREE.MeshStandardMaterial({
    map: getRailNetTexture(theme),
    color: toThreeColor(theme.netColor, 0xf8fafc),
    roughness: 0.68,
    metalness: 0.18,
    transparent: true,
    opacity: Number.isFinite(theme.netOpacity) ? theme.netOpacity : 0.58,
    side: THREE.DoubleSide,
    depthWrite: false
  });
}

function makeSnakeTexture(theme = {}) {
  const base = theme.base ?? '#0f5132';
  const diamondColor = theme.diamond ?? '#198754';
  const stroke = theme.stroke ?? 'rgba(255,255,255,0.08)';
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = diamondColor;
  const diamond = (cx, cy, w, h) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - h);
    ctx.lineTo(cx + w, cy);
    ctx.lineTo(cx, cy + h);
    ctx.lineTo(cx - w, cy);
    ctx.closePath();
    ctx.fill();
  };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 32; x++) {
      const cx = x * 8 + ((y % 2) * 4);
      const cy = y * 8 + 4;
      diamond(cx, cy, 6, 4);
    }
  }
  ctx.strokeStyle = stroke;
  for (let y = 0; y <= 128; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(256, y + 0.5);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRoundedBoxGeometry(w, h, d, r, seg = 4) {
  const geo = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  const irx = hw - r;
  const iry = hh - r;
  const irz = hd - r;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const cx = THREE.MathUtils.clamp(v.x, -irx, irx);
    const cy = THREE.MathUtils.clamp(v.y, -iry, iry);
    const cz = THREE.MathUtils.clamp(v.z, -irz, irz);
    const delta = new THREE.Vector3(v.x - cx, v.y - cy, v.z - cz);
    const l = delta.length();
    if (l > 0) {
      delta.normalize().multiplyScalar(r);
      v.set(cx + delta.x, cy + delta.y, cz + delta.z);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function parseJumpMap(data = {}) {
  const entries = [];
  Object.entries(data).forEach(([start, value]) => {
    const s = Number(start);
    if (!Number.isFinite(s)) return;
    if (typeof value === 'number') {
      entries.push([s, value]);
    } else if (value && typeof value === 'object') {
      const end = Number(value.end ?? value.target ?? value.to ?? value);
      if (Number.isFinite(end)) entries.push([s, end]);
    }
  });
  return entries;
}

function createJumpLaneResolver(entries = []) {
  const laneByStart = new Map();
  const laneRanges = [];
  const normalized = [...entries]
    .map(([start, end]) => ({
      start,
      end,
      min: Math.min(start, end),
      max: Math.max(start, end),
      span: Math.abs(end - start)
    }))
    .sort((a, b) => b.span - a.span || a.start - b.start);

  normalized.forEach((entry) => {
    let chosenLane = -1;
    for (let laneIndex = 0; laneIndex < laneRanges.length; laneIndex += 1) {
      const overlaps = laneRanges[laneIndex].some(
        (range) => !(entry.max < range.min - 1 || entry.min > range.max + 1)
      );
      if (!overlaps) {
        chosenLane = laneIndex;
        break;
      }
    }
    if (chosenLane < 0) {
      chosenLane = laneRanges.length;
      laneRanges.push([]);
    }
    laneRanges[chosenLane].push({ min: entry.min, max: entry.max });
    const lane = Math.min(chosenLane, 4);
    const direction = chosenLane % 2 === 0 ? 1 : -1;
    laneByStart.set(entry.start, { lane, direction });
  });
  return (start) => laneByStart.get(start) ?? { lane: 0, direction: 1 };
}

function buildArena(
  scene,
  renderer,
  host,
  cameraRef,
  disposeHandlers,
  appearanceOptions = {},
  playerCount = DEFAULT_PLAYER_COUNT,
  readout,
  focusObject,
  opponentAppearance = null
) {
  const arenaTheme = appearanceOptions.arena ?? {};
  const tableTheme = appearanceOptions.tableTheme || {};
  const stoolTheme = appearanceOptions.stoolTheme || DEFAULT_STOOL_THEME;
  const tableFinish = appearanceOptions.tableFinish || null;
  let disposed = false;

  scene.background = toThreeColor(arenaTheme.background, '#030712');

  const venue = installTonPlayGramArena(scene, renderer, {
    game: 'Snake & Ladder',
    readout,
    focusObject,
    radius: (AI_CHAIR_RADIUS + SEAT_DEPTH / 2) * 1.7,
    unitsPerMetre: UNITS_PER_METRE,
    tableSize: [TABLE_MODEL_TARGET_DIAMETER, TABLE_MODEL_TARGET_DIAMETER],
    floorY: FLOOR_Y
  });

  const arenaGroup = new THREE.Group();
  scene.add(arenaGroup);
  // Keep the four existing atmosphere choices as real table lighting.
  const lighting = arenaTheme.lights || {};
  const key = new THREE.DirectionalLight(lighting.spot ?? '#ffffff', 1.45);
  key.position.set(2, 5, 2.5);
  const rim = new THREE.DirectionalLight(lighting.rim ?? '#f8fafc', (lighting.rimIntensity ?? 1.25) * .48);
  rim.position.set(-2, 1.5, -3);
  arenaGroup.add(new THREE.HemisphereLight(0xecf3ff, 0x41495a, lighting.ambient ?? .92), key, rim);

  const woodOption = TABLE_WOOD_OPTIONS[DEFAULT_TABLE_CUSTOMIZATION.tableWood] ?? TABLE_WOOD_OPTIONS[0];
  const clothOption = TABLE_CLOTH_OPTIONS[DEFAULT_TABLE_CUSTOMIZATION.tableCloth] ?? TABLE_CLOTH_OPTIONS[0];
  const baseOption = TABLE_BASE_OPTIONS[DEFAULT_TABLE_CUSTOMIZATION.tableBase] ?? TABLE_BASE_OPTIONS[0];
  const shapeOption = TABLE_SHAPE_OPTIONS[0];
  const resolvedWoodOption = tableFinish?.grainId
    ? {
        id: tableFinish.id,
        label: tableFinish.label,
        presetId: tableFinish.presetId,
        grainId: tableFinish.grainId
      }
    : woodOption;
  const chairOption = DEFAULT_CHAIR_OPTION;

  const tableRoot = new THREE.Group();
  arenaGroup.add(tableRoot);

  let tableInfo = createMurlanStyleTable({
    arena: arenaGroup,
    renderer,
    tableRadius: TABLE_RADIUS * TABLE_VISUAL_SCALE,
    tableHeight: TABLE_HEIGHT,
    woodOption: resolvedWoodOption,
    clothOption,
    baseOption,
    includeBase: true,
    floorY: FLOOR_Y,
    flushPlayingSurface: true,
    topThicknessScale: TABLE_TOP_THICKNESS_SCALE,
    shapeOption,
    rotationY: 0
  });
  tableInfo = { ...tableInfo, radius: tableInfo.radius ?? TABLE_RADIUS, themeId: tableTheme?.id };
  applyTableMaterials(tableInfo.materials, { woodOption: resolvedWoodOption, clothOption, baseOption }, renderer);

  let activeTableGroup = tableInfo.group;
  tableRoot.add(activeTableGroup);
  const isPortrait = host.clientHeight > host.clientWidth;
  const cameraTuning = isPortrait ? PORTRAIT_CAMERA_TUNING : LANDSCAPE_CAMERA_TUNING;
  const initialCameraDistanceFactor = isPortrait
    ? PORTRAIT_INITIAL_CAMERA_DISTANCE_FACTOR
    : LANDSCAPE_INITIAL_CAMERA_DISTANCE_FACTOR;
  const boardGroup = new THREE.Group();
  boardGroup.scale.set(BOARD_FOOTPRINT_SCALE, BOARD_SCALE, BOARD_FOOTPRINT_SCALE);
  const boardLookTarget = new THREE.Vector3();
  const attachBoard = (info, group) => {
    boardGroup.position.set(0, info.surfaceY + BOARD_FOOT_RISE, 0);
    boardLookTarget.set(0, info.surfaceY + BOARD_FOCUS_RISE, CAMERA_LOOK_TARGET_FORWARD_BIAS);
    group.add(boardGroup);
  };
  attachBoard(tableInfo, activeTableGroup);

  if (tableTheme?.source === 'polyhaven' && tableTheme?.assetId) {
    loadPolyhavenModel(tableTheme.assetId, renderer)
      .then((model) => {
        if (disposed) return disposeFurniture(model);
        const fitted = fitTableModelToArena(model);
        const themed = new THREE.Group();
        themed.add(model);
        activeTableGroup.remove(boardGroup);
        tableRoot.remove(activeTableGroup);
        tableInfo.dispose?.();
        activeTableGroup = themed;
        tableRoot.add(activeTableGroup);
        tableInfo = { ...fitted, group: themed, themeId: tableTheme.id, dispose: () => disposeFurniture(model) };
        attachBoard(tableInfo, activeTableGroup);
      })
      .catch(() => {});
  }

  const chairRadius = AI_CHAIR_RADIUS;
  const camera = new THREE.PerspectiveCamera(CAM.fov, 1, CAM.near, CAM.far);
  const cameraSeatAngle = Math.PI / 2;
  const cameraBackOffset = cameraTuning.backOffset;
  const cameraForwardOffset = cameraTuning.forwardOffset;
  const cameraHeightOffset = cameraTuning.heightOffset + CAMERA_EXTRA_LIFT + .06;
  const cameraRadius = chairRadius + cameraBackOffset - cameraForwardOffset;
  camera.position.set(
    Math.cos(cameraSeatAngle) * cameraRadius,
    TABLE_HEIGHT + cameraHeightOffset,
    Math.sin(cameraSeatAngle) * cameraRadius
  );
  const initialCameraDirection = camera.position.clone().sub(boardLookTarget).normalize();
  const desiredInitialCameraRadius = clamp(CAM.maxR * initialCameraDistanceFactor, CAM.minR, CAM.maxR);
  camera.position.copy(boardLookTarget).add(initialCameraDirection.multiplyScalar(desiredInitialCameraRadius));
  camera.lookAt(boardLookTarget);

  const controls = new OrbitControls(camera, renderer.domElement);
  // The custom board gestures own pointer capture. OrbitControls still
  // applies the camera constraints during explicit update() calls.
  controls.enabled = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.zoomSpeed = 0;
  controls.enableRotate = false;
  controls.rotateSpeed = 0;
  controls.touches = { ONE: THREE.TOUCH.NONE, TWO: THREE.TOUCH.NONE, THREE: THREE.TOUCH.NONE };
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.NONE,
    MIDDLE: THREE.MOUSE.NONE,
    RIGHT: THREE.MOUSE.NONE
  };
  const initialCameraRadius = camera.position.distanceTo(boardLookTarget);
  controls.minDistance = CAM.minR;
  controls.maxDistance = CAM.maxR;
  controls.minPolarAngle = CAM.phiMin;
  controls.maxPolarAngle = CAM.phiMax;
  controls.target.copy(boardLookTarget);
  const initialAzimuth = controls.getAzimuthalAngle();
  controls.minAzimuthAngle = initialAzimuth;
  controls.maxAzimuthAngle = initialAzimuth;
  controls.update();
  const startCameraState = {
    position: camera.position.clone(),
    target: boardLookTarget.clone()
  };

  const fit = (initial = false) => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h, false);
    const oldAspect = camera.aspect;
    camera.aspect = w / h || 1;
    camera.updateProjectionMatrix();
    if (oldAspect !== camera.aspect && controls.maxPolarAngle === CAMERA_TOPDOWN_MAX_POLAR) {
      const zoom = camera.position.distanceTo(controls.target) / getSnakeOverheadDistance(oldAspect);
      camera.position.sub(controls.target).setLength(getSnakeOverheadDistance(camera.aspect) * zoom).add(controls.target);
      controls.update();
    }
    if (!initial) return;
    const tableSpan = SEATING_TABLE_RADIUS * 2.6;
    const boardSpan = RAW_BOARD_SIZE * BOARD_SCALE * 1.6;
    const span = Math.max(tableSpan, boardSpan);
    const needed = span / (2 * Math.tan(THREE.MathUtils.degToRad(CAM.fov) / 2));
    const currentRadius = camera.position.distanceTo(boardLookTarget);
    const radius = clamp(Math.max(needed, currentRadius), CAM.minR, CAM.maxR);
    const dir = camera.position.clone().sub(boardLookTarget).normalize();
    camera.position.copy(boardLookTarget).addScaledVector(dir, radius);
    controls.minDistance = CAM.minR;
    controls.maxDistance = CAM.maxR;
    controls.update();
  };

  fit(true);
  startCameraState.position.copy(camera.position);
  cameraRef.current = camera;

  const chairTheme = {
    id: stoolTheme.id,
    seatColor: stoolTheme.seatColor || stoolTheme.primary || chairOption.primary,
    legColor: stoolTheme.legColor || chairOption.legColor || DEFAULT_STOOL_THEME.legColor,
    primary: stoolTheme.primary || stoolTheme.seatColor,
    accent: stoolTheme.accentColor || stoolTheme.accent,
    highlight: stoolTheme.highlight,
    source: stoolTheme.source,
    assetId: stoolTheme.assetId,
    preserveMaterials: stoolTheme.preserveMaterials
  };
  const initialChair = createProceduralChair(chairTheme);
  let chairTemplate = initialChair.chairTemplate;
  const chairs = [];
  const activePlayerCount = clamp(Math.trunc(Number(playerCount) || 0), 0, DEFAULT_PLAYER_COUNT);
  const refreshChairInstances = () => {
    chairs.forEach((chair) => {
      if (chair.model) {
        chair.group.remove(chair.model);
      }
      if (chairTemplate) {
        const model = chairTemplate.clone(true);
        chair.group.add(model);
        chair.model = model;
      }
    });
  };
  for (let i = 0; i < activePlayerCount; i += 1) {
    const angle = getSeatAngle(i, activePlayerCount);
    const forward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const seatRadius = getSeatRadius(AI_CHAIR_RADIUS, i);
    const seatPos = forward.clone().multiplyScalar(seatRadius);
    seatPos.y = CHAIR_BASE_HEIGHT;
    const group = new THREE.Group();
    group.userData.supportsArmrest = inferChairSupportsArmrest(stoolTheme);
    group.position.copy(seatPos);
    group.lookAt(new THREE.Vector3(0, seatPos.y, 0));
    const avatarAnchor = new THREE.Object3D();
    avatarAnchor.position.set(0, AVATAR_ANCHOR_HEIGHT, 0);
    group.add(avatarAnchor);


    const weaponAnchor = new THREE.Object3D();
    weaponAnchor.position.set(WEAPON_ANCHOR_X, 0, WEAPON_ANCHOR_Z);
    group.add(weaponAnchor);

    const chairModel = chairTemplate ? chairTemplate.clone(true) : null;
    if (chairModel) {
      group.add(chairModel);
    }

    arenaGroup.add(group);
    const chair = { group, anchor: avatarAnchor, model: chairModel, weaponAnchor };
    chairs.push(chair);
  }

  // Only replace the local chair if the player explicitly selected an import.
  if (chairTheme.source === 'polyhaven' && chairTheme.assetId) {
    loadPolyhavenModel(chairTheme.assetId, renderer).then(model => {
      if (disposed) return disposeFurniture(model);
      fitFurniture(model, SEAT_WIDTH, SEAT_HEIGHT + CHAIR_BACK_HEIGHT, SEAT_DEPTH, -SEAT_HEIGHT);
      if (!chairTheme.preserveMaterials) {
        applyChairThemeMaterials({ chairMaterials: extractChairMaterials(model) }, chairTheme);
      }
      const previous = chairTemplate;
      chairTemplate = model;
      refreshChairInstances();
      disposeFurniture(previous);
    }).catch(() => {}); // The local, fitted chair remains available offline.
  }

  const seatedActors = new Map();
  const seatProfiles = snakeOpponentPlan(activePlayerCount - 1, Math.random);
  const supportsDetailedOpponent = seatProfiles.length > 0 && tableTheme?.source !== 'polyhaven' &&
    chairTheme.source !== 'polyhaven' && arenaChairStyle(chairTheme.id) === 'club';
  const classicSeats = new Map();
  const detailedSeats = new Map();
  let mounted = false;
  const reportOpponent = status => { if (!disposed) opponentAppearance?.onStatus?.(status); };
  const loaders = supportsDetailedOpponent ? seatProfiles.map((profile, i) => createSnakeDetailedOpponentLoader({
    profile,
    seat: i + 1,
    parse: async bytes => (await createConfiguredGLTFLoader(renderer).parseAsync(bytes, '')).scene
  })) : [];
  const loadAvatar = option => loadSeatedHumanTemplate({
    option, renderer, targetHeight: SEATED_HUMAN_TARGET_HEIGHT,
    visualScaleMultiplier: SEATED_HUMAN_VISUAL_SCALE_MULTIPLIER,
    maxAnisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    createLoader: createConfiguredGLTFLoader
  });
  if (chairs.length) {
    const opponentTemplate = loadAvatar(DEFAULT_SEATED_OPPONENT).catch(error => {
      if (!disposed) console.warn('Unable to load the default Snake & Ladder avatar', error);
      return null;
    });
    const localTemplate = loadAvatar(TURI_CHARACTER).catch(() => opponentTemplate);
    chairs.forEach(({ group }, index) => {
      const template = index === 0 ? localTemplate : opponentTemplate;
      template.then(model => {
        if (disposed || !model) return;
        const entry = attachSnakeSeatActor(model, group, index);
        if (entry) {
          if (index === 0 && activePlayerCount === 2 && supportsDetailedOpponent && model.userData?.playerCharacterId === TURI_CHARACTER.id) {
            const bodyMeshes = [];
            entry.actor.traverse(node => { if (node.isSkinnedMesh) bodyMeshes.push(node); });
            const exactRig = bodyMeshes.length === 3 &&
              bodyMeshes.some(node => node.name === 'model_1' && node.geometry?.attributes?.position?.count === 46515) &&
              bodyMeshes.some(node => node.name === 'model_2' && node.geometry?.attributes?.position?.count === 45062) &&
              bodyMeshes.some(node => node.name === 'model_3' && node.geometry?.attributes?.position?.count === 12588) &&
              entry.rig.rightHand?.parent === entry.rig.rightForeArm;
            if (exactRig) entry.diceHand.snakeAnatomicalRoll = true;
          }
          seatedActors.set(index, entry);
          if (index > 0 && supportsDetailedOpponent) {
            classicSeats.set(index, entry);
            if (classicSeats.size === seatProfiles.length) reportOpponent('ready');
          }
        }
      }).catch(error => {
        if (!disposed) console.warn('Unable to load seated Snake & Ladder avatar', error);
      });
    });
  }

  const restoreDetailedOpponent = ({force=false}={}) => {
    if (!loaders[0]?.used() || (!force && mounted && !opponentAppearance?.canSwap?.())) return;
    for (const loader of loaders) loader.cancel();
    for (const [seat, {entry, root}] of detailedSeats) {
      entry.interaction?.dispose();
      discardSnakeDetailedModel(entry.actor, root);
      if (mounted) {
        const classic = classicSeats.get(seat);
        chairs[seat].group.add(classic.actor);
        seatedActors.set(seat, classic);
      }
    }
    mounted = false;
    detailedSeats.clear();
    reportOpponent('restored');
  };
  // Keep the original actors live until the full roster is fitted. If a
  // throw began during the download, publish on the next safe local turn.
  const commitSeats = () => {
    if (disposed || mounted || !supportsDetailedOpponent ||
        detailedSeats.size !== loaders.length || !opponentAppearance?.canSwap?.()) return;
    for (const [seat, {entry}] of detailedSeats) {
      classicSeats.get(seat).actor.removeFromParent();
      chairs[seat].group.add(entry.actor);
      entry.actor.updateWorldMatrix(true, true);
      seatedActors.set(seat, entry);
    }
    mounted = true;
    reportOpponent('detailed');
  };
  const detailedOpponent = {
    commit: commitSeats,
    async select() {
      if (!supportsDetailedOpponent || classicSeats.size !== loaders.length ||
          !opponentAppearance?.canSwap?.() || loaders[0].used()) return;
      const device = window.navigator;
      if (device.connection?.saveData || (device.deviceMemory && device.deviceMemory < 4) ||
          (loaders.length > 1 && (!window.createImageBitmap || (device.deviceMemory && device.deviceMemory < 8)))) {
        reportOpponent('saver');
        return;
      }
      reportOpponent('loading');
      for (const [i, loader] of loaders.entries()) {
        const seat = i + 1;
        const profile = seatProfiles[i];
        let root, entry;
        try {
          root = await loader.load({manualHigh:true,solo:true,saver:false});
          if (!root || disposed || loader.closed()) throw Error('Scene changed');
          await prepareSnakeSeat(root, profile, loaders.length);
          if (disposed || loader.closed()) throw Error('Scene changed');
          root = await loadSeatedHumanTemplate({
            option:profile, renderer, targetHeight:SEATED_HUMAN_TARGET_HEIGHT,
            visualScaleMultiplier:SEATED_HUMAN_VISUAL_SCALE_MULTIPLIER,
            maxAnisotropy:Math.min(8,renderer.capabilities.getMaxAnisotropy()), cacheTemplate:false,
            createLoader:()=>({loadAsync:async()=>({scene:root})})
          });
          if (disposed || loader.closed()) throw Error('Scene changed');
          entry = attachSnakeSeatActor(root, chairs[seat].group, seat);
          if (!entry || !fitSnakeDetailedOpponent(entry)) throw Error('Unusable detailed seated fit');
          entry.actor.removeFromParent();
          detailedSeats.set(seat, {entry, root});
        } catch {
          entry?.interaction?.dispose();
          discardSnakeDetailedModel(entry?.actor, root);
          restoreDetailedOpponent({force:true});
          return;
        }
      }
      commitSeats();
    },
    restore:restoreDetailedOpponent
  };
  if (!supportsDetailedOpponent) reportOpponent('unsupported');
  else reportOpponent('preparing');

  const updateCameraTarget = () => {
    const radius = camera.position.distanceTo(boardLookTarget);
    const dir = camera.position.clone().sub(boardLookTarget).normalize();
    camera.position.copy(boardLookTarget).addScaledVector(dir, radius);
    fit();
  };

  disposeHandlers.push(() => {
    disposed = true;
    restoreDetailedOpponent({force:true});
    controls.dispose();
    seatedActors.forEach(({ actor, interaction }) => {
      interaction?.dispose();
      actor.removeFromParent();
    });
    seatedActors.clear();
    disposeFurniture(chairTemplate);
    chairs.forEach(({ group }) => {
      group.parent?.remove(group);
    });
    if (tableInfo?.dispose) tableInfo.dispose();
    venue.dispose();
    arenaGroup.parent?.remove(arenaGroup);
  });

  return {
    boardGroup,
    boardLookTarget,
    fit,
    updateCameraTarget,
    venue,
    controls,
    get tableInfo() { return tableInfo; },
    seatAnchors: chairs.map(({ anchor }) => anchor),
    weaponAnchors: chairs.map(({ weaponAnchor }) => weaponAnchor),
    seatedActors,
    detailedOpponent,
    startCameraState
  };
}

// Arena teardown detaches the board before the scene-wide resource walk.
function releaseSnakeBoardParts(platformMeshes, labelGroup, diceGroup, laddersGroup) {
  clearSnakeLadders(laddersGroup);
  diceGroup.traverse(mesh => {
    if (!mesh.isMesh) return;
    if (mesh.isInstancedMesh) mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  });
  const materials = new Set();
  for (const mesh of platformMeshes) {
    mesh.geometry?.dispose();
    for (const material of [mesh.material].flat()) materials.add(material);
  }
  for (const material of materials) material.dispose();
  for (const label of labelGroup.children) {
    label.material.map.dispose();
    label.material.dispose();
    label.geometry.dispose();
  }
}

function buildSnakeBoard(
  boardGroup,
  boardLookTarget,
  renderer,
  disposeHandlers = [],
  onTargetChange = null,
  appearanceOptions = {}
) {
  const boardRoot = new THREE.Group();
  boardGroup.add(boardRoot);
  const { normalMap } = acquireBoardSurfaceFinish(boardRoot);
  disposeHandlers.push(() => releaseBoardSurfaceFinish(boardRoot));

  const boardRotationRoot = new THREE.Group();
  boardRoot.add(boardRotationRoot);

  const boardStaticRoot = new THREE.Group();
  boardRoot.add(boardStaticRoot);

  const platformGroup = new THREE.Group();
  boardRotationRoot.add(platformGroup);

  const tileGroup = new THREE.Group();
  boardRotationRoot.add(tileGroup);

  const boardTheme = appearanceOptions.board ?? {};
  const snakeTheme = appearanceOptions.snakeSkin ?? {};
  const diceTheme = appearanceOptions.dice ?? {};
  const highlightColors = createHighlightColors(boardTheme);
  const useReferenceSpiral = boardTheme.spiralReference === true;

  const tileMeshes = new Map();
  const indexToPosition = new Map();
  const preciseBoardScale = PRECISE_BOARD_SCALE;
  const tileHeight = 0.26 * preciseBoardScale;

  const labelGroup = new THREE.Group();
  boardRotationRoot.add(labelGroup);

  const platformMeshes = [];
  const railingInfos = [];
  const addLayer = (sizeX, sizeY, sizeZ, y, color) => {
    const layerColor = toThreeColor(color, PYRAMID_CONCRETE_SHADOW);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sizeX, sizeY, sizeZ),
      new THREE.MeshStandardMaterial({
        color: layerColor,
        roughness: 0.72,
        metalness: 0.045,
        normalMap,
        normalScale: new THREE.Vector2(0.32, 0.22),
        emissive: layerColor.clone().lerp(PYRAMID_WALL_ACCENT, 0.32),
        emissiveIntensity: 0.08,
        envMapIntensity: 0.48
      })
    );
    mesh.position.y = y;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    platformGroup.add(mesh);
    platformMeshes.push(mesh);
    return mesh;
  };

  const preciseTiles = createPreciseSnakeTiles(preciseBoardScale);
  const levelBounds = [
    { minX: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, minZ: Number.POSITIVE_INFINITY, maxZ: Number.NEGATIVE_INFINITY },
    { minX: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, minZ: Number.POSITIVE_INFINITY, maxZ: Number.NEGATIVE_INFINITY },
    { minX: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, minZ: Number.POSITIVE_INFINITY, maxZ: Number.NEGATIVE_INFINITY }
  ];
  const levelMargins = [TILE_SIZE * 0.44, TILE_SIZE * 0.4, TILE_SIZE * 0.36];
  preciseTiles.forEach((tileSpec) => {
    const level = getTileLevelById(tileSpec.id);
    const half = tileSpec.size / 2;
    const bounds = levelBounds[level];
    bounds.minX = Math.min(bounds.minX, tileSpec.x - half);
    bounds.maxX = Math.max(bounds.maxX, tileSpec.x + half);
    bounds.minZ = Math.min(bounds.minZ, tileSpec.z - half);
    bounds.maxZ = Math.max(bounds.maxZ, tileSpec.z + half);
  });
  const levelDimensions = levelBounds.map((bounds, index) => {
    if (!Number.isFinite(bounds.minX) || !Number.isFinite(bounds.maxX) || !Number.isFinite(bounds.minZ) || !Number.isFinite(bounds.maxZ)) {
      return {
        sizeX: 10.2 * preciseBoardScale,
        sizeZ: 10.2 * preciseBoardScale,
        halfX: (10.2 * preciseBoardScale) / 2,
        halfZ: (10.2 * preciseBoardScale) / 2
      };
    }
    const margin = levelMargins[index] ?? TILE_SIZE * 0.7;
    const sizeX = Math.max(TILE_SIZE * 3.6, bounds.maxX - bounds.minX + margin * 2);
    const sizeZ = Math.max(TILE_SIZE * 3.6, bounds.maxZ - bounds.minZ + margin * 2);
    return {
      sizeX,
      sizeZ,
      halfX: sizeX / 2,
      halfZ: sizeZ / 2
    };
  });

  addLayer(
    levelDimensions[0].sizeX * 1.03,
    0.42 * preciseBoardScale,
    levelDimensions[0].sizeZ * 1.03,
    -BASE_DEPTH + 0.21 * preciseBoardScale,
    PYRAMID_CONCRETE_BASE
  );
  addLayer(levelDimensions[0].sizeX, 0.24 * preciseBoardScale, levelDimensions[0].sizeZ, -0.05 * preciseBoardScale, PYRAMID_WALL_DARK);
  // Join the tiers at their exact elevations. A tile's rising tread has
  // its own riser, so the spiral stays supported from every camera angle.
  const floors = [0.07, 0.88 + LEVEL_ONE_TILE_VERTICAL_OFFSET, 1.66 + LEVEL_TWO_TILE_VERTICAL_OFFSET,
    2.46 + LEVEL_TWO_TILE_VERTICAL_OFFSET - 0.13].map(y => y * preciseBoardScale);
  const tier = (level, width, depth, color) => addLayer(
    width * UPPER_FLOOR_SIDE_SCALE, floors[level] - floors[level - 1], depth * UPPER_FLOOR_SIDE_SCALE,
    (floors[level] + floors[level - 1]) / 2, color
  );
  tier(1, levelDimensions[1].sizeX, levelDimensions[1].sizeZ, PYRAMID_CONCRETE_SHADOW);
  tier(2, levelDimensions[2].sizeX, levelDimensions[2].sizeZ, PYRAMID_WALL_LIGHT);
  tier(3, levelDimensions[2].sizeX * 0.62, levelDimensions[2].sizeZ * 0.44, PYRAMID_CONCRETE_ACCENT);
  const spiralPathMaterial = new THREE.MeshStandardMaterial({
    color: SPIRAL_PATH_COLOR,
    roughness: 0.42,
    metalness: 0.38,
    emissive: SPIRAL_PATH_EMISSIVE,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.82
  });
  const milestoneRingMaterial = new THREE.MeshStandardMaterial({
    color: MILESTONE_RING_COLOR,
    roughness: 0.24,
    metalness: 0.5,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.18
  });

  preciseTiles.forEach((tileSpec) => {
    const baseColor = useReferenceSpiral
      ? SPIRAL_REFERENCE_COLORS[(tileSpec.id - 1) % SPIRAL_REFERENCE_COLORS.length]
      : new THREE.Color(tileSpec.color);
    const materialSet = createTileMaterialSet(baseColor, boardTheme, normalMap);
    const baseY = floors[tileSpec.id >= 49 ? 3 : getTileLevelById(tileSpec.id)];
    const treadY = tileSpec.y + tileHeight / 2;
    const tileGeo = makeRoundedBoxGeometry(
      tileSpec.size,
      treadY - baseY,
      tileSpec.size,
      Math.min(tileSpec.size, tileHeight) * 0.12,
      5
    );
    const tile = new THREE.Mesh(tileGeo, materialSet.materials);
    tile.position.set(tileSpec.x, (treadY + baseY) / 2, tileSpec.z);
    tile.castShadow = true;
    tile.receiveShadow = true;
    tile.userData.index = tileSpec.id;
    tile.userData.topMaterial = materialSet.topMaterial;
    tile.userData.sideMaterial = materialSet.sideMaterial;
    tile.userData.bottomMaterial = materialSet.bottomMaterial;
    tile.userData.baseColor = materialSet.topMaterial.color.clone();
    tileGroup.add(tile);
    tileMeshes.set(tileSpec.id, tile);
    const topPosition = new THREE.Vector3(tileSpec.x, tileSpec.y + tileHeight / 2, tileSpec.z);
    indexToPosition.set(tileSpec.id, topPosition);

    const label = createTileLabel(tileSpec.id);
    label.position.set(tileSpec.x, topPosition.y + TILE_LABEL_OFFSET, tileSpec.z);
    labelGroup.add(label);
  });

  for (let tileId = 1; tileId < TOTAL_BOARD_TILES; tileId += 1) {
    const from = indexToPosition.get(tileId);
    const to = indexToPosition.get(tileId + 1);
    if (!from || !to) continue;
    const delta = to.clone().sub(from);
    const planarLength = Math.hypot(delta.x, delta.z);
    if (planarLength < 1e-5) continue;
    const connector = new THREE.Mesh(
      new THREE.BoxGeometry(planarLength, tileHeight * 0.08, TILE_SIZE * 0.16),
      spiralPathMaterial
    );
    connector.position.set((from.x + to.x) / 2, (from.y + to.y) / 2 + TILE_LABEL_OFFSET * 0.7, (from.z + to.z) / 2);
    connector.rotation.y = -Math.atan2(delta.z, delta.x);
    connector.castShadow = false;
    connector.receiveShadow = true;
    connector.renderOrder = 4;
    tileGroup.add(connector);
  }

  preciseTiles.forEach((tileSpec) => {
    if (tileSpec.id % 5 !== 0 && tileSpec.id !== 1 && tileSpec.id !== TOTAL_BOARD_TILES) return;
    const topPosition = indexToPosition.get(tileSpec.id);
    if (!topPosition) return;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(tileSpec.size * 0.36, tileHeight * 0.025, 8, 36),
      milestoneRingMaterial
    );
    ring.position.set(tileSpec.x, topPosition.y + TILE_LABEL_OFFSET * 1.4, tileSpec.z);
    ring.rotation.x = -Math.PI / 2;
    ring.castShadow = false;
    ring.receiveShadow = true;
    ring.renderOrder = 6;
    tileGroup.add(ring);
  });

  const syncTreadHighlights = batchSnakeTreads(tileGroup, tileMeshes, platformMeshes);
  platformMeshes.push(...batchSnakeParts(tileGroup, spiralPathMaterial), ...batchSnakeParts(tileGroup, milestoneRingMaterial));

  const levelPlacements = [
    { tileTopY: 0.07 * preciseBoardScale + tileHeight },
    { tileTopY: (0.88 + LEVEL_ONE_TILE_VERTICAL_OFFSET) * preciseBoardScale + tileHeight },
    { tileTopY: (1.66 + LEVEL_TWO_TILE_VERTICAL_OFFSET) * preciseBoardScale + tileHeight }
  ];
  railingInfos.push(
    {
      halfSize: Math.max(levelDimensions[0].halfX, levelDimensions[0].halfZ),
      topY: -0.15 * preciseBoardScale,
      gapWidth: RAIL_GAP_WIDTH,
      walkwayCenter: 0,
      levelIndex: 0
    },
    {
      halfSize: Math.max(levelDimensions[1].halfX, levelDimensions[1].halfZ),
      topY: (0.07 + LEVEL_ONE_TILE_VERTICAL_OFFSET) * preciseBoardScale,
      gapWidth: RAIL_GAP_WIDTH,
      walkwayCenter: 0,
      levelIndex: 1
    },
    {
      halfSize: Math.max(levelDimensions[2].halfX, levelDimensions[2].halfZ),
      topY: (0.88 + LEVEL_TWO_TILE_VERTICAL_OFFSET) * preciseBoardScale,
      gapWidth: RAIL_GAP_WIDTH,
      walkwayCenter: 0,
      levelIndex: 2
    }
  );

  if (SHOW_BOARD_RAILS) {
    railingInfos.forEach(({ halfSize, topY, gapWidth, walkwayCenter, levelIndex }) => {
      const startIndex = LEVEL_START_INDICES[levelIndex] ?? 1;
      const startPos = indexToPosition.get(startIndex);
      const entryConfig = getRailingEntryConfig(levelIndex, indexToPosition);
      let gapCenter;
      if (entryConfig.center != null) {
        gapCenter = entryConfig.center;
      } else if (startPos) {
        gapCenter = entryConfig.axis === 'z' ? startPos.z : startPos.x;
      } else {
        gapCenter = entryConfig.axis === 'z' ? 0 : walkwayCenter;
      }
      addChromeRailings(
        platformGroup,
        {
          halfSize,
          topY,
          railHeight: RAIL_HEIGHT,
          gapWidth,
          gapCenter,
          entrySide: entryConfig.side,
          addNet: levelIndex > 0
        },
        platformMeshes
      );
    });
  }

  const baseHalf = Math.max(levelDimensions[0].halfX, levelDimensions[0].halfZ);
  const baseStart = new THREE.Vector3(
    -baseHalf - TILE_SIZE * 0.8,
    levelPlacements[0].tileTopY,
    -baseHalf - TILE_SIZE * 0.6
  );
  const apexTop = levelPlacements[levelPlacements.length - 1]?.tileTopY ?? levelPlacements[0].tileTopY;

  const serpentineIndexToXZ = (index) => {
    if (index < 1) {
      return baseStart.clone();
    }
    if (indexToPosition.has(index)) {
      return indexToPosition.get(index).clone();
    }
    const clamped = Math.min(TOTAL_BOARD_TILES, Math.max(1, Math.floor(index)));
    const fallback = indexToPosition.get(clamped);
    if (fallback) return fallback.clone();
    return new THREE.Vector3(0, apexTop, 0);
  };

  const laddersGroup = new THREE.Group();
  boardRotationRoot.add(laddersGroup);

  const snakesGroup = new THREE.Group();
  boardRotationRoot.add(snakesGroup);

  const boardTokensGroup = new THREE.Group();
  boardRotationRoot.add(boardTokensGroup);

  const reserveTokensGroup = new THREE.Group();
  boardStaticRoot.add(reserveTokensGroup);

  const diceGroup = new THREE.Group();
  const baseLevelTop = levelPlacements[0].tileTopY;
  const diceBaseY = baseLevelTop + DICE_SIZE * 0.5 + TILE_SIZE * 0.02;
  const diceAnchorZ =
    baseHalf +
    DICE_THROW_LANDING_MARGIN +
    DICE_RETREAT_EXTRA +
    DICE_SIZE * 0.5 +
    DICE_PLAYER_EXTRA_OFFSET;
  const diceSpacing = DICE_SIZE * 1.35;
  const diceSet = [];
  for (let i = 0; i < MAX_DICE; i += 1) {
    const die = makeDice(diceTheme);
    die.visible = true;
    const offsetX = (i - (MAX_DICE - 1) / 2) * diceSpacing;
    die.position.set(offsetX, diceBaseY, diceAnchorZ);
    diceGroup.add(die);
    diceSet.push(die);
  }
  boardStaticRoot.add(diceGroup);
  disposeHandlers.push(() => releaseSnakeBoardParts(platformMeshes, labelGroup, diceGroup, laddersGroup));

  if (boardLookTarget) {
    boardGroup.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(boardRotationRoot);
    const center = new THREE.Vector3();
    bounds.getCenter(center);
    const targetY = Number.isFinite(boardLookTarget.y) ? boardLookTarget.y : center.y;
    center.y = targetY;
    boardLookTarget.copy(center);
    onTargetChange?.();
  }

  return {
    root: boardRoot,
    rotationRoot: boardRotationRoot,
    staticRoot: boardStaticRoot,
    platformGroup,
    tileMeshes,
    syncTreadHighlights,
    indexToPosition,
    laddersGroup,
    snakesGroup,
    boardTokensGroup,
    reserveTokensGroup,
    serpentineIndexToXZ,
    potGroup: null,
    labelGroup,
    diceGroup,
    diceSet,
    diceBaseY,
    diceAnchorZ,
    baseLevelTop,
    highlightColors,
    tokenPrototypes: null
  };
}


// Collision-validated versioned layouts are a separate rendering path.
// Unknown legacy layouts retain the original appearance and route geometry.
const COLLECTOR_PYRAMID_CONCRETE_SHADOW = new THREE.Color('#dfcfb1');
const COLLECTOR_PYRAMID_CONCRETE_ACCENT = new THREE.Color('#d7c5a4');
const COLLECTOR_PYRAMID_CONCRETE_BASE = new THREE.Color('#c4b294');
const COLLECTOR_PYRAMID_WALL_LIGHT = new THREE.Color('#e9ddc6');
const COLLECTOR_PYRAMID_WALL_DARK = new THREE.Color('#d7c8ad');
const COLLECTOR_PYRAMID_WALL_ACCENT = new THREE.Color('#a89e8a');
const COLLECTOR_SPIRAL_PATH_COLOR = new THREE.Color('#b39a65');
const COLLECTOR_SPIRAL_PATH_EMISSIVE = new THREE.Color('#211b10');
const COLLECTOR_REFERENCE_COLORS = Object.freeze([
  new THREE.Color('#d9cfb6'),
  new THREE.Color('#a9b6a1'),
  new THREE.Color('#eee5d0'),
  new THREE.Color('#c3b69b')
]);

function drawCollectorTileLabel(canvas, number, kind) {
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const text = String(number);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const radius = size * 0.44;
  const ring = ctx.createLinearGradient(size * 0.18, size * 0.18, size * 0.82, size * 0.82);
  ring.addColorStop(0, '#f8e5b9');
  ring.addColorStop(0.55, '#b8a170');
  ring.addColorStop(1, '#726038');
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, radius, 0, Math.PI * 2);
  const enamel = ctx.createRadialGradient(size * 0.36, size * 0.26, size * 0.04, size * 0.5, size * 0.5, radius);
  enamel.addColorStop(0, '#303838');
  enamel.addColorStop(0.55, '#1e2929');
  enamel.addColorStop(1, '#101716');
  ctx.fillStyle = enamel;
  ctx.fill();
  ctx.lineWidth = size * 0.025;
  ctx.strokeStyle = ring;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, radius - size * 0.023, 0, Math.PI * 2);
  ctx.lineWidth = size * 0.005;
  ctx.strokeStyle = 'rgba(240,217,174,0.35)';
  ctx.stroke();

  ctx.font = `800 ${size * 0.54}px 'Inter', 'Segoe UI', sans-serif`;
  ctx.lineWidth = size * 0.075;
  ctx.strokeStyle = 'rgba(2,6,23,0.9)';
  ctx.strokeText(text, size / 2, size / 2);
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(text, size / 2, size / 2);
  paintSnakeBadge(ctx, size, kind, true);
}

function createCollectorTileLabel(number, tileWidth) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  drawCollectorTileLabel(canvas, number, 'tile');
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const planeSize = TILE_SIZE * 0.68;
  const planeWidth = tileWidth ? Math.min(planeSize,tileWidth * .92) : planeSize;
  const planeDepth = tileWidth ? Math.min(planeSize,tileWidth * 1.35) : planeSize;
  const geometry = new THREE.PlaneGeometry(planeWidth, planeDepth);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 10;
  mesh.rotation.x = -Math.PI / 2;
  mesh.userData = { texture, geometry, number, kind: 'tile' };
  return mesh;
}

function updateCollectorSnakeBoardLabels(labelGroup, guides) {
  for (const { userData } of labelGroup.children) {
    const { number, texture } = userData;
    const kind = guides.get(number)?.kind ?? 'tile';
    if (kind === userData.kind) continue;
    drawCollectorTileLabel(texture.image, number, kind);
    texture.needsUpdate = true;
    userData.kind = kind;
  }
}

function createCollectorTileMaterialSet(baseColor, palette = {}, normalMap = null) {
  const topBlend = Number.isFinite(palette.topBlend) ? palette.topBlend : 0.08;
  const topColor = palette.topColor
    ? toThreeColor(palette.topColor, baseColor)
    : baseColor.clone().lerp(new THREE.Color(0xffffff), topBlend);
  const sideBase = toThreeColor(palette.side, TILE_SIDE_COLOR);
  const bottomBase = toThreeColor(palette.bottom, TILE_BOTTOM_COLOR);
  const sideColor = sideBase.clone().lerp(topColor.clone(), Number.isFinite(palette.sideBlend) ? palette.sideBlend : 0.35);
  const bottomColor = bottomBase
    .clone()
    .lerp(topColor.clone(), Number.isFinite(palette.bottomBlend) ? palette.bottomBlend : 0.2);

  const topMaterial = new THREE.MeshPhysicalMaterial({
    color: topColor,
    roughness: Number.isFinite(palette.topRoughness) ? palette.topRoughness : 0.39,
    metalness: Number.isFinite(palette.topMetalness) ? palette.topMetalness : 0.08,
    clearcoat: Number.isFinite(palette.topClearcoat) ? palette.topClearcoat : 0.2,
    clearcoatRoughness: Number.isFinite(palette.topClearcoatRoughness) ? palette.topClearcoatRoughness : 0.42,
    normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    emissive: toThreeColor(palette.topEmissive, 0x101321),
    emissiveIntensity: Number.isFinite(palette.topEmissiveIntensity) ? palette.topEmissiveIntensity : 0.28,
    envMapIntensity: Number.isFinite(palette.topEnvMapIntensity) ? palette.topEnvMapIntensity : 0.82
  });
  topMaterial.shadowSide = THREE.DoubleSide;

  const sideMaterial = new THREE.MeshStandardMaterial({
    color: sideColor,
    roughness: Number.isFinite(palette.sideRoughness) ? palette.sideRoughness : 0.68,
    metalness: Number.isFinite(palette.sideMetalness) ? palette.sideMetalness : 0.04,
    normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    emissive: toThreeColor(palette.sideEmissive, 0x080c18),
    emissiveIntensity: Number.isFinite(palette.sideEmissiveIntensity) ? palette.sideEmissiveIntensity : 0.14,
    envMapIntensity: Number.isFinite(palette.sideEnvMapIntensity) ? palette.sideEnvMapIntensity : 0.32
  });
  sideMaterial.shadowSide = THREE.FrontSide;

  const bottomMaterial = new THREE.MeshStandardMaterial({
    color: bottomColor,
    roughness: Number.isFinite(palette.bottomRoughness) ? palette.bottomRoughness : 0.7,
    metalness: Number.isFinite(palette.bottomMetalness) ? palette.bottomMetalness : 0.08,
    emissive: toThreeColor(palette.bottomEmissive, 0x05070e),
    emissiveIntensity: Number.isFinite(palette.bottomEmissiveIntensity) ? palette.bottomEmissiveIntensity : 0.1,
    envMapIntensity: Number.isFinite(palette.bottomEnvMapIntensity) ? palette.bottomEnvMapIntensity : 0.24
  });

  return {
    materials: [sideMaterial, sideMaterial, topMaterial, bottomMaterial, sideMaterial, sideMaterial],
    topMaterial,
    sideMaterial,
    bottomMaterial
  };
}


function createTravertineSurface() {
  const size = 256, height = 128, data = new Uint8Array(size * height * 4);
  const fract = n => n - Math.floor(n);
  const noise = (x,y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
  for (let y = 0; y < height; y++) for (let x = 0; x < size; x++) {
    const u=x/size, v=y/height;
    const value=Math.round(231 + 8*Math.sin(v*19+u*3) + 4*Math.sin(v*46-u*4) - (noise(x,y)>.98?18:0) + 5*(noise(x,y)-.5));
    const i=(y*size+x)*4;
    data[i]=value;data[i+1]=Math.round(value*.98);data[i+2]=Math.round(value*.94);data[i+3]=255;
  }
  const map=new THREE.DataTexture(data,size,height,THREE.RGBAFormat);
  map.colorSpace=THREE.SRGBColorSpace;
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.generateMipmaps=true;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;map.needsUpdate=true;
  return map;
}


function buildCollectorSnakeBoard(
  boardGroup,
  boardLookTarget,
  renderer,
  disposeHandlers = [],
  onTargetChange = null,
  appearanceOptions = {}
) {
  const boardRoot = new THREE.Group();
  boardGroup.add(boardRoot);
  const { normalMap } = acquireBoardSurfaceFinish(boardRoot);
  const stoneMap = createTravertineSurface();
  disposeHandlers.push(() => stoneMap.dispose());
  disposeHandlers.push(() => releaseBoardSurfaceFinish(boardRoot));

  const boardRotationRoot = new THREE.Group();
  boardRoot.add(boardRotationRoot);

  const boardStaticRoot = new THREE.Group();
  boardRoot.add(boardStaticRoot);

  const platformGroup = new THREE.Group();
  boardRotationRoot.add(platformGroup);

  const tileGroup = new THREE.Group();
  boardRotationRoot.add(tileGroup);

  const requestedBoardTheme = appearanceOptions.board ?? {};
  const boardTheme = requestedBoardTheme.spiralReference ? {...requestedBoardTheme, side:'#ada392', bottom:'#827761', topRoughness:.45, topMetalness:.025, topClearcoat:.26, topClearcoatRoughness:.35, sideBlend:.46, sideRoughness:.58, sideMetalness:.025} : requestedBoardTheme;
  const snakeTheme = appearanceOptions.snakeSkin ?? {};
  const diceTheme = appearanceOptions.dice ?? {};
  const highlightColors = createHighlightColors(boardTheme);
  const useReferenceSpiral = boardTheme.spiralReference === true;

  const tileMeshes = new Map();
  const indexToPosition = new Map();
  const preciseBoardScale = PRECISE_BOARD_SCALE;
  const tileHeight = 0.26 * preciseBoardScale;

  const labelGroup = new THREE.Group();
  boardRotationRoot.add(labelGroup);

  const platformMeshes = [];
  const railingInfos = [];
  const addLayer = (sizeX, sizeY, sizeZ, y, color) => {
    const layerColor = toThreeColor(color, COLLECTOR_PYRAMID_CONCRETE_SHADOW);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(sizeX, sizeY, sizeZ),
      new THREE.MeshStandardMaterial({
        color: layerColor,
        roughness: 0.77,
        metalness: 0,
        map: stoneMap,
        bumpMap: stoneMap,
        bumpScale: 0.00035,
        emissive: layerColor.clone().lerp(COLLECTOR_PYRAMID_WALL_ACCENT, 0.32),
        emissiveIntensity: 0.025,
        envMapIntensity: 0.38
      })
    );
    mesh.position.y = y;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    platformGroup.add(mesh);
    platformMeshes.push(mesh);
    return mesh;
  };

  const preciseTiles = createPreciseSnakeTiles(preciseBoardScale,true);
  const levelBounds = [
    { minX: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, minZ: Number.POSITIVE_INFINITY, maxZ: Number.NEGATIVE_INFINITY },
    { minX: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, minZ: Number.POSITIVE_INFINITY, maxZ: Number.NEGATIVE_INFINITY },
    { minX: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, minZ: Number.POSITIVE_INFINITY, maxZ: Number.NEGATIVE_INFINITY }
  ];
  const levelMargins = [TILE_SIZE * 0.44, TILE_SIZE * 0.4, TILE_SIZE * 0.36];
  preciseTiles.forEach((tileSpec) => {
    const level = getTileLevelById(tileSpec.id);
    const half = tileSpec.size / 2;
    const halfX = (tileSpec.width ?? tileSpec.size) / 2;
    const bounds = levelBounds[level];
    bounds.minX = Math.min(bounds.minX, tileSpec.x - halfX);
    bounds.maxX = Math.max(bounds.maxX, tileSpec.x + halfX);
    bounds.minZ = Math.min(bounds.minZ, tileSpec.z - half);
    bounds.maxZ = Math.max(bounds.maxZ, tileSpec.z + half);
  });
  const levelDimensions = levelBounds.map((bounds, index) => {
    if (!Number.isFinite(bounds.minX) || !Number.isFinite(bounds.maxX) || !Number.isFinite(bounds.minZ) || !Number.isFinite(bounds.maxZ)) {
      return {
        sizeX: 10.2 * preciseBoardScale,
        sizeZ: 10.2 * preciseBoardScale,
        halfX: (10.2 * preciseBoardScale) / 2,
        halfZ: (10.2 * preciseBoardScale) / 2
      };
    }
    const margin = levelMargins[index] ?? TILE_SIZE * 0.7;
    const sizeX = Math.max(TILE_SIZE * 3.6, bounds.maxX - bounds.minX + margin * 2);
    const sizeZ = Math.max(TILE_SIZE * 3.6, bounds.maxZ - bounds.minZ + margin * 2);
    return {
      sizeX,
      sizeZ,
      halfX: sizeX / 2,
      halfZ: sizeZ / 2
    };
  });

  addLayer(
    levelDimensions[0].sizeX * 1.03,
    0.42 * preciseBoardScale,
    levelDimensions[0].sizeZ * 1.03,
    -BASE_DEPTH + 0.21 * preciseBoardScale,
    COLLECTOR_PYRAMID_CONCRETE_BASE
  );
  addLayer(levelDimensions[0].sizeX, 0.24 * preciseBoardScale, levelDimensions[0].sizeZ, -0.05 * preciseBoardScale, COLLECTOR_PYRAMID_WALL_DARK);
  // Join the tiers at their exact elevations. A tile's rising tread has
  // its own riser, so the spiral stays supported from every camera angle.
  const floors = [0.07, 0.88 + LEVEL_ONE_TILE_VERTICAL_OFFSET, 1.66 + LEVEL_TWO_TILE_VERTICAL_OFFSET,
    2.46 + LEVEL_TWO_TILE_VERTICAL_OFFSET - 0.13].map(y => y * preciseBoardScale);
  const tier = (level, width, depth, color) => addLayer(
    width * UPPER_FLOOR_SIDE_SCALE, floors[level] - floors[level - 1], depth * UPPER_FLOOR_SIDE_SCALE,
    (floors[level] + floors[level - 1]) / 2, color
  );
  tier(1, levelDimensions[1].sizeX, levelDimensions[1].sizeZ, COLLECTOR_PYRAMID_CONCRETE_SHADOW);
  tier(2, levelDimensions[2].sizeX, levelDimensions[2].sizeZ, COLLECTOR_PYRAMID_WALL_LIGHT);
  tier(3, 0.25 / UPPER_FLOOR_SIDE_SCALE, levelDimensions[2].sizeZ * 0.44, COLLECTOR_PYRAMID_CONCRETE_ACCENT);
  const spiralPathMaterial = new THREE.MeshStandardMaterial({
    color: COLLECTOR_SPIRAL_PATH_COLOR,
    roughness: 0.38,
    metalness: 0.62,
    emissive: COLLECTOR_SPIRAL_PATH_EMISSIVE,
    emissiveIntensity: 0.06
  });
  const milestoneRingMaterial = new THREE.MeshStandardMaterial({
    color: MILESTONE_RING_COLOR,
    roughness: 0.24,
    metalness: 0.5,
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 0.18
  });

  preciseTiles.forEach((tileSpec) => {
    const baseColor = useReferenceSpiral
      ? COLLECTOR_REFERENCE_COLORS[(tileSpec.id - 1) % COLLECTOR_REFERENCE_COLORS.length]
      : new THREE.Color(tileSpec.color);
    const materialSet = createCollectorTileMaterialSet(baseColor, boardTheme, normalMap);
    const baseY = floors[tileSpec.id >= 49 ? 3 : getTileLevelById(tileSpec.id)];
    const treadY = tileSpec.y + tileHeight / 2;
    const tileGeo = makeRoundedBoxGeometry(
      tileSpec.width ?? tileSpec.size,
      treadY - baseY,
      tileSpec.size,
      Math.min(tileSpec.size, tileHeight) * 0.12,
      5
    );
    const tile = new THREE.Mesh(tileGeo, materialSet.materials);
    tile.position.set(tileSpec.x, (treadY + baseY) / 2, tileSpec.z);
    tile.castShadow = true;
    tile.receiveShadow = true;
    tile.userData.index = tileSpec.id;
    tile.userData.topMaterial = materialSet.topMaterial;
    tile.userData.sideMaterial = materialSet.sideMaterial;
    tile.userData.bottomMaterial = materialSet.bottomMaterial;
    tile.userData.baseColor = materialSet.topMaterial.color.clone();
    tileGroup.add(tile);
    tileMeshes.set(tileSpec.id, tile);
    const topPosition = new THREE.Vector3(tileSpec.x, tileSpec.y + tileHeight / 2, tileSpec.z);
    indexToPosition.set(tileSpec.id, topPosition);

    const label = createCollectorTileLabel(tileSpec.id, tileSpec.width);
    label.position.set(tileSpec.x, topPosition.y + TILE_LABEL_OFFSET, tileSpec.z);
    labelGroup.add(label);
  });

  for (let tileId = 1; tileId < TOTAL_BOARD_TILES; tileId += 1) {
    const from = indexToPosition.get(tileId);
    const to = indexToPosition.get(tileId + 1);
    if (!from || !to) continue;
    const width = TILE_SIZE * 0.12, thickness = tileHeight * 0.08;
    const link = snakeTreadLink(from, to, preciseTiles[tileId - 1].size, preciseTiles[tileId].size, width, thickness);
    if (!link) continue;
    const a = new THREE.Vector3(link.start.x, link.start.y, link.start.z);
    const z = new THREE.Vector3(link.side.x, link.side.y, link.side.z);
    const e = new THREE.Vector3(link.end.x, link.end.y, link.end.z);
    const delta = e.clone().sub(a);
    const x = delta.clone().normalize();
    const y = new THREE.Vector3().crossVectors(z, x);
    const connector = new THREE.Mesh(
      new THREE.BoxGeometry(delta.length(), thickness, width),
      spiralPathMaterial
    );
    connector.position.copy(a).lerp(e, 0.5);
    connector.position.y += TILE_LABEL_OFFSET * 0.7;
    connector.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    connector.castShadow = false;
    connector.receiveShadow = true;
    connector.renderOrder = 4;
    tileGroup.add(connector);
  }

  preciseTiles.forEach((tileSpec) => {
    if (tileSpec.id % 5 !== 0 && tileSpec.id !== 1 && tileSpec.id !== TOTAL_BOARD_TILES) return;
    const topPosition = indexToPosition.get(tileSpec.id);
    if (!topPosition) return;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(tileSpec.size * 0.36, tileHeight * 0.025, 8, 36),
      milestoneRingMaterial
    );
    ring.position.set(tileSpec.x, topPosition.y + TILE_LABEL_OFFSET * 1.4, tileSpec.z);
    ring.rotation.x = -Math.PI / 2;
    ring.castShadow = false;
    ring.receiveShadow = true;
    ring.renderOrder = 6;
    tileGroup.add(ring);
  });

  const syncTreadHighlights = batchSnakeTreads(tileGroup, tileMeshes, platformMeshes);
  platformMeshes.push(...batchSnakeParts(tileGroup, spiralPathMaterial), ...batchSnakeParts(tileGroup, milestoneRingMaterial));

  const levelPlacements = [
    { tileTopY: 0.07 * preciseBoardScale + tileHeight },
    { tileTopY: (0.88 + LEVEL_ONE_TILE_VERTICAL_OFFSET) * preciseBoardScale + tileHeight },
    { tileTopY: (1.66 + LEVEL_TWO_TILE_VERTICAL_OFFSET) * preciseBoardScale + tileHeight }
  ];
  railingInfos.push(
    {
      halfSize: Math.max(levelDimensions[0].halfX, levelDimensions[0].halfZ),
      topY: -0.15 * preciseBoardScale,
      gapWidth: RAIL_GAP_WIDTH,
      walkwayCenter: 0,
      levelIndex: 0
    },
    {
      halfSize: Math.max(levelDimensions[1].halfX, levelDimensions[1].halfZ),
      topY: (0.07 + LEVEL_ONE_TILE_VERTICAL_OFFSET) * preciseBoardScale,
      gapWidth: RAIL_GAP_WIDTH,
      walkwayCenter: 0,
      levelIndex: 1
    },
    {
      halfSize: Math.max(levelDimensions[2].halfX, levelDimensions[2].halfZ),
      topY: (0.88 + LEVEL_TWO_TILE_VERTICAL_OFFSET) * preciseBoardScale,
      gapWidth: RAIL_GAP_WIDTH,
      walkwayCenter: 0,
      levelIndex: 2
    }
  );

  if (SHOW_BOARD_RAILS) {
    railingInfos.forEach(({ halfSize, topY, gapWidth, walkwayCenter, levelIndex }) => {
      const startIndex = LEVEL_START_INDICES[levelIndex] ?? 1;
      const startPos = indexToPosition.get(startIndex);
      const entryConfig = getRailingEntryConfig(levelIndex, indexToPosition);
      let gapCenter;
      if (entryConfig.center != null) {
        gapCenter = entryConfig.center;
      } else if (startPos) {
        gapCenter = entryConfig.axis === 'z' ? startPos.z : startPos.x;
      } else {
        gapCenter = entryConfig.axis === 'z' ? 0 : walkwayCenter;
      }
      addChromeRailings(
        platformGroup,
        {
          halfSize,
          topY,
          railHeight: RAIL_HEIGHT,
          gapWidth,
          gapCenter,
          entrySide: entryConfig.side,
          addNet: levelIndex > 0
        },
        platformMeshes
      );
    });
  }

  const baseHalf = Math.max(levelDimensions[0].halfX, levelDimensions[0].halfZ);
  const baseStart = new THREE.Vector3(
    -baseHalf - TILE_SIZE * 0.8,
    levelPlacements[0].tileTopY,
    -baseHalf - TILE_SIZE * 0.6
  );
  const apexTop = levelPlacements[levelPlacements.length - 1]?.tileTopY ?? levelPlacements[0].tileTopY;

  const serpentineIndexToXZ = (index) => {
    if (index < 1) {
      return baseStart.clone();
    }
    if (indexToPosition.has(index)) {
      return indexToPosition.get(index).clone();
    }
    const clamped = Math.min(TOTAL_BOARD_TILES, Math.max(1, Math.floor(index)));
    const fallback = indexToPosition.get(clamped);
    if (fallback) return fallback.clone();
    return new THREE.Vector3(0, apexTop, 0);
  };

  const laddersGroup = new THREE.Group();
  boardRotationRoot.add(laddersGroup);

  const snakesGroup = new THREE.Group();
  boardRotationRoot.add(snakesGroup);

  const boardTokensGroup = new THREE.Group();
  boardRotationRoot.add(boardTokensGroup);

  const reserveTokensGroup = new THREE.Group();
  boardStaticRoot.add(reserveTokensGroup);

  const diceGroup = new THREE.Group();
  const baseLevelTop = levelPlacements[0].tileTopY;
  const diceBaseY = baseLevelTop + DICE_SIZE * 0.5 + TILE_SIZE * 0.02;
  const diceAnchorZ =
    baseHalf +
    DICE_THROW_LANDING_MARGIN +
    DICE_RETREAT_EXTRA +
    DICE_SIZE * 0.5 +
    DICE_PLAYER_EXTRA_OFFSET;
  const diceSpacing = DICE_SIZE * 1.35;
  const diceSet = [];
  for (let i = 0; i < MAX_DICE; i += 1) {
    const die = makeDice(diceTheme);
    die.visible = true;
    const offsetX = (i - (MAX_DICE - 1) / 2) * diceSpacing;
    die.position.set(offsetX, diceBaseY, diceAnchorZ);
    diceGroup.add(die);
    diceSet.push(die);
  }
  boardStaticRoot.add(diceGroup);
  disposeHandlers.push(() => releaseSnakeBoardParts(platformMeshes, labelGroup, diceGroup, laddersGroup));

  if (boardLookTarget) {
    boardGroup.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(boardRotationRoot);
    const center = new THREE.Vector3();
    bounds.getCenter(center);
    const targetY = Number.isFinite(boardLookTarget.y) ? boardLookTarget.y : center.y;
    center.y = targetY;
    boardLookTarget.copy(center);
    onTargetChange?.();
  }

  return {
    root: boardRoot,
    physicalLayout: true,
    rotationRoot: boardRotationRoot,
    staticRoot: boardStaticRoot,
    platformGroup,
    tileMeshes,
    syncTreadHighlights,
    indexToPosition,
    laddersGroup,
    snakesGroup,
    boardTokensGroup,
    reserveTokensGroup,
    serpentineIndexToXZ,
    potGroup: null,
    labelGroup,
    diceGroup,
    diceSet,
    diceBaseY,
    diceAnchorZ,
    baseLevelTop,
    highlightColors,
    tokenPrototypes: null
  };
}


function makeCollectorRailTexture(theme = {}) {
  const woodLight=theme.woodLight ?? '#bd9b6d', woodDark=theme.woodDark ?? '#806646';
  const c=document.createElement('canvas'); c.width=128;c.height=64;
  const ctx=c.getContext('2d');const g=ctx.createLinearGradient(0,0,0,64);
  g.addColorStop(0,woodDark);g.addColorStop(.27,woodLight);g.addColorStop(.7,woodLight);g.addColorStop(1,woodDark);
  ctx.fillStyle=g;ctx.fillRect(0,0,128,64);
  for(let row=0;row<28;row++){
    const y=row*2.4, phase=row*1.73;
    ctx.beginPath();for(let x=0;x<=128;x+=4){const z=y+Math.sin(x*.073+phase)*.65;if(x===0)ctx.moveTo(x,z);else ctx.lineTo(x,z);}
    ctx.lineWidth=row%5===0?1.1:.45;ctx.strokeStyle=row%3===0?'rgba(24,13,6,.32)':'rgba(255,235,193,.12)';ctx.stroke();
  }
  const tex=new THREE.CanvasTexture(c);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(6,1);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
function makeCurvedLadderRail(curve, radius) {
  const longitudinal=64,radial=8,geo=new THREE.TubeGeometry(curve,longitudinal,radius,radial,false);
  const pos=geo.attributes.position,v=new THREE.Vector3();
  for(let i=0;i<=longitudinal;i++){
    const center=curve.getPointAt(i/longitudinal);
    for(let j=0;j<=radial;j++){
      const theta=j/radial*Math.PI*2,scale=.70/Math.max(Math.abs(Math.cos(theta)),Math.abs(Math.sin(theta)));
      const k=i*(radial+1)+j;v.fromBufferAttribute(pos,k).sub(center).multiplyScalar(scale).add(center);
      pos.setXYZ(k,v.x,v.y,v.z);
    }
  }
  pos.needsUpdate=true;geo.computeVertexNormals();return geo;
}


function makeCollectorSnakeTexture(theme = {}) {
  const base = theme.base ?? '#0f5132';
  const diamond = theme.diamond ?? '#198754';
  const stroke = theme.stroke ?? 'rgba(255,255,255,0.08)';
  const canvas = document.createElement('canvas');
  canvas.width=256; canvas.height=128;
  const ctx=canvas.getContext('2d');
  const bright = new THREE.Color(diamond).lerp(new THREE.Color('#d9d7a2'),.21).getStyle();
  ctx.fillStyle=base;ctx.fillRect(0,0,256,128);
  // Staggered overlapping scutes; the texture is periodic at both atlas edges.
  for(let row=-1;row<=16;row++) for(let col=-1;col<=16;col++) {
    const x=col*16+(row%2?8:0), y=row*8;
    const shade=ctx.createLinearGradient(x,y-5,x+4,y+7);
    shade.addColorStop(0,bright);shade.addColorStop(.34,diamond);shade.addColorStop(1,base);
    ctx.beginPath();ctx.moveTo(x-8,y);ctx.quadraticCurveTo(x-5,y-5,x,y-5);
    ctx.quadraticCurveTo(x+5,y-5,x+8,y);
    ctx.quadraticCurveTo(x+6,y+4,x,y+7);ctx.quadraticCurveTo(x-6,y+4,x-8,y);
    ctx.closePath();ctx.fillStyle=shade;ctx.fill();
    ctx.lineWidth=.65;ctx.strokeStyle=stroke;ctx.stroke();
    ctx.beginPath();ctx.moveTo(x-4,y-.8);ctx.quadraticCurveTo(x,y-3,x+4,y-.8);
    ctx.strokeStyle='rgba(255,255,255,.11)';ctx.lineWidth=.5;ctx.stroke();
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(4,2);tex.anisotropy=4;tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function createTaperedSnakeBody(fullCurve, bodyRadius) {
  const curve=sampleSubCurve(fullCurve, .03, 1, 64);
  const longitudinal=216, radial=16;
  const geometry=new THREE.TubeGeometry(curve,longitudinal,bodyRadius,radial,false);
  const pos=geometry.attributes.position;
  const cross=new THREE.Vector3();
  for(let i=0;i<=longitudinal;i++){
    const t=i/longitudinal,center=curve.getPointAt(t);
    const taper=t<.78?1:THREE.MathUtils.lerp(1,.31,THREE.MathUtils.smoothstep(t,.78,1));
    for(let j=0;j<=radial;j++){
      const k=i*(radial+1)+j;
      cross.fromBufferAttribute(pos,k).sub(center).multiplyScalar(taper).add(center);
      pos.setXYZ(k,cross.x,cross.y,cross.z);
    }
  }
  pos.needsUpdate=true;geometry.computeVertexNormals();
  return geometry;
}


function clearSnakeLadders(group) {
  const materials = new Set();
  for (const part of group.children) {
    part.geometry.dispose();
    materials.add(part.material);
  }
  group.clear();
  for (const material of materials) material.dispose();
}

function updateCollectorLadders(group, ladders, snakes, indexToPosition, serpentineIndexToXZ, railTexture, theme = {},plan=null) {
  clearSnakeLadders(group);
  const matRail = new THREE.MeshStandardMaterial({
    map: railTexture,
    color: toThreeColor(theme.ladderRail, 0xffffff),
    roughness: 0.6,
    metalness: 0.05
  });
  const matRung = new THREE.MeshStandardMaterial({
    color: toThreeColor(theme.ladderRung, 0xa88757),
    roughness: 0.53,
    metalness: 0.08
  });

  group.userData.paths = new Map();

  const ladderEntries = parseJumpMap(ladders).filter(([a, b]) => b > a);
  // Resolve lanes against every jump, not only other ladders. This gives a
  // snake and a ladder that cross the same run different height/side lanes.
  const allJumpEntries = [
    ...ladderEntries,
    ...parseJumpMap(snakes).filter(([a, b]) => b < a)
  ];
  const resolveLadderLane = createJumpLaneResolver(allJumpEntries);
  ladderEntries.filter(([start])=>!plan?.only||plan.only===start).forEach(([start, end]) => {
    const laneConfig = resolveLadderLane(start);
    const A = (indexToPosition.get(start) || serpentineIndexToXZ(start)).clone();
    const B = (indexToPosition.get(end) || serpentineIndexToXZ(end)).clone();
    const dir = B.clone().sub(A);
    const len = dir.length();
    const up = new THREE.Vector3(0, 1, 0);
    const forward = dir.lengthSq() > 1e-6 ? dir.clone().normalize() : new THREE.Vector3(0, 0, 1);
    const rightBase = new THREE.Vector3().crossVectors(forward, up);
    if (rightBase.lengthSq() < 1e-6) {
      rightBase.set(1, 0, 0);
    } else {
      rightBase.normalize();
    }
    const railOffset = TILE_SIZE * 0.115;
    const laneLift = laneConfig.lane * TILE_SIZE * 0.036;
    const laneSideOffset = laneConfig.direction * laneConfig.lane * TILE_SIZE * 0.028;
    const baseLift = LADDER_BASE_LIFT;
    const laneVector = rightBase.clone().multiplyScalar(laneSideOffset).addScaledVector(up, laneLift);
    const startPoint = pullPointTowardCenter(A.clone().addScaledVector(up, baseLift).add(laneVector), TILE_EDGE_INSET * 0.48);
    const endPoint = pullPointTowardCenter(B.clone().addScaledVector(up, baseLift).add(laneVector), TILE_EDGE_INSET * 0.48);
    const arcHeight = Math.max(
      LADDER_CLEARANCE,
      LADDER_ARCH_BASE + len * LADDER_ARCH_SCALE + laneConfig.lane * TILE_SIZE * 0.06
    );
    const sway = (LADDER_SWAY_BASE + len * LADDER_SWAY_SCALE) * laneConfig.direction;
    const oneThird = startPoint.clone().lerp(endPoint, 0.34);
    const twoThird = startPoint.clone().lerp(endPoint, 0.66);
    oneThird.y += arcHeight * LADDER_INNER_LIFT_RATIO;
    twoThird.y += arcHeight * LADDER_OUTER_LIFT_RATIO;
    oneThird.addScaledVector(rightBase, sway * 0.9);
    twoThird.addScaledVector(rightBase, -sway * 0.7);
    const centerCurve = new THREE.CatmullRomCurve3(plan?.points?.get(start)??[startPoint,oneThird,twoThird,endPoint]);
    centerCurve.curveType='centripetal';
    const leftCurve=new THREE.CatmullRomCurve3(centerCurve.points.map(p=>p.clone().addScaledVector(rightBase,-railOffset)));
    const rightCurve=new THREE.CatmullRomCurve3(centerCurve.points.map(p=>p.clone().addScaledVector(rightBase,railOffset)));
    const railGeomA = makeCurvedLadderRail(leftCurve, TILE_SIZE * 0.05);
    const railGeomB = makeCurvedLadderRail(rightCurve, TILE_SIZE * 0.05);
    const railA = new THREE.Mesh(railGeomA, matRail);
    const railB = new THREE.Mesh(railGeomB, matRail);
    const repeat = Math.max(3, len / (TILE_SIZE * 0.35));
    matRail.map.repeat.x = repeat;
    group.add(railA, railB);

    const rungStep = TILE_SIZE * 0.5;
    const rungCount = Math.max(4, Math.floor(len / rungStep));
    for (let i = 1; i < rungCount; i++) {
        const t = i / rungCount;
        const point = centerCurve.getPoint(t);
        const rungGeom = makeRoundedBoxGeometry(TILE_SIZE * 0.064, railOffset * 2, TILE_SIZE * 0.042, TILE_SIZE * 0.009, 2);
        const rung = new THREE.Mesh(rungGeom, matRung);
        rung.position.copy(point);
        rung.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rightBase);
      group.add(rung);
    }

    group.userData.paths.set(start, {
      curve: centerCurve,
      start: centerCurve.getPoint(0),
      end: centerCurve.getPoint(1)
    });
  });
  batchSnakeParts(group, matRung);
  batchSnakeParts(group, matRail);
}

function updateCollectorSnakes(group, snakes, ladders, indexToPosition, serpentineIndexToXZ, snakeTexture, theme = {},plan=null) {
  while (group.children.length) {
    const child = group.children.pop();
    if (child) {
      child.traverse?.((o) => {
        if (o.isMesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) {
            o.material.forEach((m) => m.dispose?.());
          } else {
            o.material.dispose?.();
          }
        }
      });
    }
  }

  const matBody = new THREE.MeshStandardMaterial({
    map: snakeTexture,
    color: toThreeColor(theme.body, 0xffffff),
    roughness: 0.55,
    metalness: 0.02
  });
  const matHead = new THREE.MeshStandardMaterial({
    color: toThreeColor(theme.head, 0x14532d),
    roughness: 0.4,
    metalness: 0.05
  });
  const matTail = new THREE.MeshStandardMaterial({
    color: toThreeColor(theme.tail, 0x1b8060),
    roughness: 0.55,
    metalness: 0.05
  });
  const matTongue = new THREE.MeshStandardMaterial({
    color: toThreeColor(theme.tongue, 0xff0000),
    emissive: toThreeColor(theme.tongueEmissive, 0x440000),
    roughness: 0.3,
    metalness: 0.05
  });

  const entries = parseJumpMap(snakes).filter(([a, b]) => b < a);
  const allJumpEntries = [
    ...parseJumpMap(ladders).filter(([a, b]) => b > a),
    ...entries
  ];
  const resolveSnakeLane = createJumpLaneResolver(allJumpEntries);

  group.userData.paths = new Map();

  group.userData.routeMeshes=new Map();
  entries.filter(([start])=>!plan?.only||plan.only===start).forEach(([start, end]) => {
    const firstChild=group.children.length;
    const laneConfig = resolveSnakeLane(start);
    const baseStart = (indexToPosition.get(start) || serpentineIndexToXZ(start)).clone();
    const baseEnd = (indexToPosition.get(end) || serpentineIndexToXZ(end)).clone();
    const segment = baseEnd.clone().sub(baseStart);
    const forward = segment.lengthSq() > 1e-6 ? segment.clone().normalize() : new THREE.Vector3(0, 0, 1);
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() < 1e-6) {
      right.set(1, 0, 0);
    } else {
      right.normalize();
    }
    const laneLift = laneConfig.lane * TILE_SIZE * 0.032;
    const laneSideOffset = laneConfig.direction * laneConfig.lane * TILE_SIZE * 0.03;
    const laneVector = right.clone().multiplyScalar(laneSideOffset).add(new THREE.Vector3(0, laneLift, 0));
    const startPoint = pullPointTowardCenter(
      baseStart.clone().add(new THREE.Vector3(0, SNAKE_BASE_LIFT, 0)).add(laneVector),
      TILE_EDGE_INSET * 0.46
    );
    const endPoint = pullPointTowardCenter(
      baseEnd.clone().add(new THREE.Vector3(0, SNAKE_BASE_LIFT, 0)).add(laneVector),
      TILE_EDGE_INSET * 0.46
    );
    const pathLen = startPoint.distanceTo(endPoint);
    const arch = Math.max(SNAKE_CURVE_CLEARANCE, SNAKE_ARCH_BASE + pathLen * SNAKE_ARCH_SCALE);
    const lateral = (SNAKE_LATERAL_BASE + pathLen * SNAKE_LATERAL_SCALE) * laneConfig.direction;
    const controlA = startPoint.clone().lerp(endPoint, 0.26);
    const controlB = startPoint.clone().lerp(endPoint, 0.52);
    const controlC = startPoint.clone().lerp(endPoint, 0.78);
    controlA.y += arch * SNAKE_NECK_LIFT_RATIO;
    controlB.y += arch;
    controlC.y += arch * SNAKE_TAIL_LIFT_RATIO;
    controlA.addScaledVector(right, lateral * 1.1);
    controlB.addScaledVector(right, -lateral * 0.7);
    controlC.addScaledVector(right, lateral * 0.55);
    const fullCurve = new THREE.CatmullRomCurve3(plan?.points?.get(start)??[startPoint, controlA, controlB, controlC, endPoint]);
    fullCurve.curveType = 'centripetal';

    const bodyRadius = TILE_SIZE * 0.066;
    const bodyMain = new THREE.Mesh(createTaperedSnakeBody(fullCurve, bodyRadius), matBody.clone());
    bodyMain.material.map.repeat.set(Math.max(4, Math.ceil(pathLen / (TILE_SIZE * 0.4))), 2);
    group.add(bodyMain);
    group.userData.paths.set(start, {
      curve: fullCurve.clone(),
      start: fullCurve.getPoint(0),
      end: fullCurve.getPoint(1)
    });

    const tA = fullCurve.getTangent(0).normalize();
    const tB = fullCurve.getTangent(1).normalize();

    const headGroup = new THREE.Group();
    const headR = bodyRadius * 1.28;
    const headGeom = new THREE.SphereGeometry(headR, 20, 16);
    const head = new THREE.Mesh(headGeom, matHead);
    head.scale.set(1.08, 0.65, 1.36);
    headGroup.add(head);
    const neck = new THREE.Mesh(new THREE.SphereGeometry(headR, 20, 12), matHead);
    neck.scale.set(0.79, 0.52, 1.2);
    neck.position.z = -headR * 0.6;
    headGroup.add(neck);
    const eyeGeom = new THREE.SphereGeometry(headR * 0.22, 12, 10);
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0x332200,
      roughness: 0.35
    });
    const eyeL = new THREE.Mesh(eyeGeom, eyeMat);
    const eyeR = eyeL.clone();
    eyeL.position.set(-headR * 0.73, headR * 0.22, headR * 0.52);
    eyeR.position.set(headR * 0.73, headR * 0.22, headR * 0.52);
    headGroup.add(eyeL, eyeR);
    const tongue = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.05, headR * 0.05, headR * 2.1, 8, 1), matTongue);
    tongue.rotation.x = Math.PI / 2;
    tongue.position.z = headR * 1.75;
    headGroup.add(tongue);
    const headPos = fullCurve.getPoint(0).add(tA.clone().multiplyScalar(headR * 0.82));
    headGroup.position.copy(headPos);
    const headForward = tA.clone().negate();
    const headRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),headForward);
    if (headRight.lengthSq()<1e-8) headRight.set(1,0,0); else headRight.normalize();
    const headUp = new THREE.Vector3().crossVectors(headForward,headRight).normalize();
    headGroup.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(headRight,headUp,headForward));
    group.add(headGroup);

    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(bodyRadius * 0.58, bodyRadius * 1.8, 12), matTail);
    tailTip.position.copy(fullCurve.getPoint(1));
    tailTip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tB.clone());
    group.add(tailTip);
    group.userData.routeMeshes.set(start,group.children.slice(firstChild));
  });
}




function updateTilesHighlight(tileMeshes, highlight, trail, highlightColors = DEFAULT_HIGHLIGHT_COLORS) {
  if (!tileMeshes) return;
  const colors = highlightColors || DEFAULT_HIGHLIGHT_COLORS;
  tileMeshes.forEach((tile) => {
    resetTileAppearance(tile);
  });
  if (trail?.length) {
    trail.forEach((segment) => {
      const tile = tileMeshes.get(segment.cell);
      if (!tile) return;
      const color = colors[segment.type] ?? colors.normal;
      applyTileHighlight(tile, color, 0.35);
    });
  }
  if (highlight) {
    const tile = tileMeshes.get(highlight.cell);
    if (tile) {
      const color = highlight?.color ? toThreeColor(highlight.color, colors.normal) : colors[highlight.type] ?? colors.normal;
      applyTileHighlight(tile, color);
    }
  }
}

function getReservePosition(boardRoot, anchor, tableInfo) {
  if (!boardRoot || !anchor) return null;
  const center = boardRoot.getWorldPosition(new THREE.Vector3());
  const outward = anchor.getWorldPosition(new THREE.Vector3()).sub(center).setY(0).normalize();
  const side = new THREE.Vector3(-outward.z, 0, outward.x);
  const edge = tableInfo?.getOuterRadius?.(outward) ?? tableInfo?.radius ?? TABLE_MODEL_TARGET_DIAMETER / 2;
  const world = center.addScaledVector(outward, Math.min(edge - 0.10, 0.52 * UNITS_PER_METRE))
    .addScaledVector(side, 0.11 * UNITS_PER_METRE);
  world.y = (tableInfo?.surfaceY ?? TABLE_HEIGHT) + 0.001;
  return boardRoot.worldToLocal(world);
}

function updateTokens(
  boardTokensGroup,
  reserveTokensGroup,
  players,
  indexToPosition,
  serpentineIndexToXZ,
  {
    rollingIndex = null,
    currentTurn = null,
    baseLevelTop = 0,
    tokenTheme = {},
    tokenShape = null,
    tokenPrototypes = null,
    seatAnchors = [],
    boardRoot = null,
    tableInfo = null,
    physicalApex = false
  } = {}
) {
  if (!boardTokensGroup || !reserveTokensGroup) return;
  const existing = new Map([
    ...boardTokensGroup.children.map((child) => [child.userData?.playerIndex, child]),
    ...reserveTokensGroup.children.map((child) => [child.userData?.playerIndex, child])
  ]);

  const occupancy = new Map();
  players.forEach((player, index) => {
    const raw = Number(player.position);
    if (!Number.isFinite(raw) || raw < 1) return;
    if (!occupancy.has(raw)) occupancy.set(raw, []);
    occupancy.get(raw).push(index);
  });

  const keep = new Set();

  const accentTarget = toThreeColor(tokenTheme.accentTarget, TOKEN_ACCENT_TARGET);
  const sheenBlend = Number.isFinite(tokenTheme.sheenBlend) ? tokenTheme.sheenBlend : 0.55;
  const accentBlend = Number.isFinite(tokenTheme.accentBlend) ? tokenTheme.accentBlend : sheenBlend;
  const coreRoughness = Number.isFinite(tokenTheme.coreRoughness) ? tokenTheme.coreRoughness : 0.32;
  const coreMetalness = Number.isFinite(tokenTheme.coreMetalness) ? tokenTheme.coreMetalness : 0.45;
  const coreClearcoat = Number.isFinite(tokenTheme.coreClearcoat) ? tokenTheme.coreClearcoat : 0.36;
  const coreClearcoatRoughness = Number.isFinite(tokenTheme.coreClearcoatRoughness)
    ? tokenTheme.coreClearcoatRoughness
    : 0.22;
  const coreSheen = Number.isFinite(tokenTheme.coreSheen) ? tokenTheme.coreSheen : 0.35;
  const accentRoughness = Number.isFinite(tokenTheme.accentRoughness) ? tokenTheme.accentRoughness : 0.24;
  const accentMetalness = Number.isFinite(tokenTheme.accentMetalness) ? tokenTheme.accentMetalness : 0.82;
  const accentClearcoat = Number.isFinite(tokenTheme.accentClearcoat) ? tokenTheme.accentClearcoat : 0.18;
  const accentClearcoatRoughness = Number.isFinite(tokenTheme.accentClearcoatRoughness)
    ? tokenTheme.accentClearcoatRoughness
    : 0.25;

  players.forEach((player, index) => {
    keep.add(index);
    let token = existing.get(index);
    const seatIndex = Number.isFinite(player?.seatIndex) ? player.seatIndex : index;
    const playerShape = player?.tokenShape ?? tokenShape;
    const desiredShapeId = playerShape?.id || 'default';
    const desiredPieceType = playerShape?.pieceType || null;
    const basePiecePrototype = desiredPieceType ? tokenPrototypes?.[desiredPieceType] : null;
    const headPreset = player?.headPreset || null;
    const headPresetId = player?.headPresetId || 'current';
    if (
      token && !token.userData?.isSliding &&
      (token.userData?.shapeId !== desiredShapeId ||
        token.userData?.pieceType !== desiredPieceType ||
        token.userData?.usesPrototype !== Boolean(basePiecePrototype) ||
        token.userData?.headPresetId !== headPresetId)
    ) {
      token.parent?.remove(token);
      token.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry.dispose();
          const tokenMaterials = Array.isArray(obj.material) ? obj.material : [obj.material];
          tokenMaterials.forEach((material) => material?.dispose());
        }
      });
      token = null;
      existing.delete(index);
    }
    if (!token) {
      token = new THREE.Group();
      const baseColor = new THREE.Color(player.color || DEFAULT_COLORS[index % DEFAULT_COLORS.length]);
      const piecePrototype = basePiecePrototype;
      let coreMaterial = null;
      let accentMaterial = null;
      let pieceMaterials = null;
      if (piecePrototype) {
        const piece = piecePrototype.clone(true);
        scaleChessPieceToToken(piece, TOKEN_HEIGHT * CHESS_TOKEN_HEIGHT_SCALE);
        pieceMaterials = [];
        piece.traverse((child) => {
          if (child.isMesh) {
            // Disposing a token must not dispose its shared source geometry.
            child.geometry = child.geometry.clone();
            if (Array.isArray(child.material)) {
              child.material = child.material.map((material) => material?.clone?.() ?? material);
            } else if (child.material?.clone) {
              child.material = child.material.clone();
            }
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((mat) => {
              if (mat?.color?.set) pieceMaterials.push(mat);
            });
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        token.add(piece);
      } else {
        coreMaterial = new THREE.MeshPhysicalMaterial({
          color: baseColor.clone(),
          roughness: coreRoughness,
          metalness: coreMetalness,
          clearcoat: coreClearcoat,
          clearcoatRoughness: coreClearcoatRoughness,
          sheen: coreSheen,
          sheenColor: baseColor.clone().lerp(accentTarget, sheenBlend)
        });
        accentMaterial = new THREE.MeshPhysicalMaterial({
          color: baseColor.clone().lerp(accentTarget, accentBlend),
          roughness: accentRoughness,
          metalness: accentMetalness,
          clearcoat: accentClearcoat,
          clearcoatRoughness: accentClearcoatRoughness
        });

        const baseHeight = TOKEN_HEIGHT * 0.24;
        const bodyHeight = TOKEN_HEIGHT * 0.46;
        const leftoverHeight = Math.max(TOKEN_HEIGHT - (baseHeight + bodyHeight), TOKEN_HEIGHT * 0.18);
        const headHeight = leftoverHeight * 0.65;
        const crestHeight = Math.max(leftoverHeight - headHeight, TOKEN_HEIGHT * 0.08);

        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(TOKEN_RADIUS * 1.45, TOKEN_RADIUS * 1.65, baseHeight, 48),
          accentMaterial
        );
        base.position.y = baseHeight / 2;
        base.castShadow = true;
        base.receiveShadow = true;
        token.add(base);

        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(TOKEN_RADIUS * 1.05, TOKEN_RADIUS * 0.82, bodyHeight, 48),
          coreMaterial
        );
        body.position.y = baseHeight + bodyHeight / 2;
        body.castShadow = true;
        body.receiveShadow = true;
        token.add(body);

        const collar = new THREE.Mesh(
          new THREE.TorusGeometry(TOKEN_RADIUS * 0.95, TOKEN_HEIGHT * 0.06, 24, 48),
          accentMaterial
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.y = baseHeight + bodyHeight * 0.78;
        collar.castShadow = true;
        collar.receiveShadow = true;
        token.add(collar);

        const head = new THREE.Mesh(
          new RoundedBoxGeometry(TOKEN_RADIUS * 1.3, headHeight, TOKEN_RADIUS * 1.3, 6, TOKEN_RADIUS * 0.45),
          coreMaterial
        );
        head.position.y = baseHeight + bodyHeight + headHeight / 2;
        head.castShadow = true;
        head.receiveShadow = true;
        token.add(head);

        const crest = new THREE.Mesh(
          new THREE.CylinderGeometry(TOKEN_RADIUS * 0.55, TOKEN_RADIUS * 0.7, crestHeight, 32),
          accentMaterial
        );
        crest.position.y = baseHeight + bodyHeight + headHeight + crestHeight / 2;
        crest.castShadow = true;
        crest.receiveShadow = true;
        token.add(crest);
      }

      token.userData = {
        playerIndex: index,
        material: piecePrototype ? null : coreMaterial,
        coreMaterial: piecePrototype ? null : coreMaterial,
        accentMaterial: piecePrototype ? null : accentMaterial,
        pieceMaterials,
        isSliding: false,
        shapeId: desiredShapeId,
        pieceType: desiredPieceType,
        usesPrototype: Boolean(piecePrototype),
        headPresetId
      };
      boardTokensGroup.add(token);
    }

    const mat = token.userData.coreMaterial || token.userData.material;
    const accentMat = token.userData.accentMaterial || null;
    const targetColor = new THREE.Color(player.color || DEFAULT_COLORS[index % DEFAULT_COLORS.length]);

    if (mat) {
      mat.color.copy(targetColor);
      if (mat.sheenColor) {
        mat.sheenColor.copy(targetColor.clone().lerp(accentTarget, sheenBlend));
      }
      mat.roughness = coreRoughness;
      mat.metalness = coreMetalness;
      mat.clearcoat = coreClearcoat;
      mat.clearcoatRoughness = coreClearcoatRoughness;
      mat.sheen = coreSheen;
    }
    if (accentMat) {
      const accentColor = targetColor.clone().lerp(accentTarget, accentBlend);
      accentMat.color.copy(accentColor);
      accentMat.roughness = accentRoughness;
      accentMat.metalness = accentMetalness;
      accentMat.clearcoat = accentClearcoat;
      accentMat.clearcoatRoughness = accentClearcoatRoughness;
    }
    if (token.userData.pieceMaterials?.length) {
      token.userData.pieceMaterials.forEach((mat) => {
        colorChessTokenMaterial(mat, targetColor);
      });
    }

    let emissiveHex = 0x000000;
    let emissiveIntensity = 0.2;
    if (index === rollingIndex) {
      emissiveHex = 0x0ea5e9;
      emissiveIntensity = 0.45;
    } else if (index === currentTurn) {
      emissiveHex = 0x1d4ed8;
      emissiveIntensity = 0.4;
    }

    if (mat) {
      if (emissiveHex === 0x000000) {
        mat.emissive.setRGB(0, 0, 0);
      } else {
        mat.emissive.setHex(emissiveHex);
      }
      mat.emissiveIntensity = emissiveIntensity;
    }

    if (accentMat) {
      if (emissiveHex === 0x000000) {
        const glow = targetColor.clone().lerp(accentTarget, 0.6).multiplyScalar(0.15);
        accentMat.emissive.copy(glow);
        accentMat.emissiveIntensity = 1;
      } else {
        accentMat.emissive.setHex(emissiveHex);
        accentMat.emissiveIntensity = emissiveIntensity;
      }
    }

    const rawPosition = Number(player.position);
    const hasBoardPosition = Number.isFinite(rawPosition) && rawPosition >= 1;
    let worldPos = null;
    if (hasBoardPosition) {
      const tilePlayers = occupancy.get(rawPosition) || [];
      const occupantCount = tilePlayers.length;
      let offsetX = 0;
      let offsetZ = 0;
      if (occupantCount > 1) {
        const radius = TOKEN_MULTI_OCCUPANT_RADIUS;
        const offsetIndex = tilePlayers.indexOf(index);
        const indexForAngle = offsetIndex >= 0 ? offsetIndex : 0;
        // Four pawns use the four corners of the square tile.
        const apexOffset = physicalApex && (rawPosition === 44 || rawPosition === 48) && occupantCount === 2 ? Math.PI / 2
          : physicalApex && rawPosition === 48 && occupantCount === 3 ? Math.PI : 0;
        const angle = (indexForAngle / occupantCount) * Math.PI * 2 + (occupantCount === 4 ? Math.PI / 4 : apexOffset);
        offsetX = Math.cos(angle) * radius;
        offsetZ = Math.sin(angle) * radius;
      }
      const basePos = indexToPosition.get(rawPosition);
      const baseVector = basePos ? basePos.clone() : serpentineIndexToXZ(rawPosition).clone();
      baseVector.x += offsetX;
      baseVector.z += offsetZ;
      baseVector.y += TOKEN_HEIGHT * 0.02;
      worldPos = baseVector;
    } else {
      if (Number.isFinite(seatIndex)) {
        worldPos = getReservePosition(boardRoot, seatAnchors[seatIndex], tableInfo);
      }
      if (!worldPos) {
        const fallbackIndex = Number.isFinite(rawPosition) ? rawPosition : 0;
        worldPos = serpentineIndexToXZ(fallbackIndex).clone();
        worldPos.y = (Number.isFinite(baseLevelTop) ? baseLevelTop : worldPos.y) + TOKEN_HEIGHT * 0.02;
      }
    }

    const targetGroup = hasBoardPosition ? boardTokensGroup : reserveTokensGroup;
    if (!token.userData.isSliding && token.parent !== targetGroup) {
      targetGroup.add(token);
    }

    if (!token.userData.isSliding && worldPos) {
      token.scale.setScalar(occupancy.get(rawPosition)?.length > 1 ? 0.52 : 1);
      token.position.copy(worldPos);
    }
  });

  existing.forEach((group, index) => {
    if (!keep.has(index)) {
      group.parent?.remove(group);
      group.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry.dispose();
          const tokenMaterials = Array.isArray(obj.material) ? obj.material : [obj.material];
          tokenMaterials.forEach((material) => material?.dispose());
        }
      });
    }
  });
}

function updateLadders(group, ladders, snakes, indexToPosition, serpentineIndexToXZ, railTexture, theme = {}) {
  clearSnakeLadders(group);
  const matRail = new THREE.MeshStandardMaterial({
    map: railTexture,
    color: toThreeColor(theme.ladderRail, 0xffffff),
    roughness: 0.6,
    metalness: 0.05
  });
  const matRung = new THREE.MeshStandardMaterial({
    color: toThreeColor(theme.ladderRung, 0xeab308),
    roughness: 0.55,
    metalness: 0.05
  });

  group.userData.paths = new Map();

  const ladderEntries = parseJumpMap(ladders).filter(([a, b]) => b > a);
  // Resolve lanes against every jump, not only other ladders. This gives a
  // snake and a ladder that cross the same run different height/side lanes.
  const allJumpEntries = [
    ...ladderEntries,
    ...parseJumpMap(snakes).filter(([a, b]) => b < a)
  ];
  const resolveLadderLane = createJumpLaneResolver(allJumpEntries);
  ladderEntries.forEach(([start, end]) => {
    const laneConfig = resolveLadderLane(start);
    const A = (indexToPosition.get(start) || serpentineIndexToXZ(start)).clone();
    const B = (indexToPosition.get(end) || serpentineIndexToXZ(end)).clone();
    const dir = B.clone().sub(A);
    const len = dir.length();
    const up = new THREE.Vector3(0, 1, 0);
    const forward = dir.lengthSq() > 1e-6 ? dir.clone().normalize() : new THREE.Vector3(0, 0, 1);
    const rightBase = new THREE.Vector3().crossVectors(forward, up);
    if (rightBase.lengthSq() < 1e-6) {
      rightBase.set(1, 0, 0);
    } else {
      rightBase.normalize();
    }
    const railOffset = TILE_SIZE * 0.115;
    const laneLift = laneConfig.lane * TILE_SIZE * 0.036;
    const laneSideOffset = laneConfig.direction * laneConfig.lane * TILE_SIZE * 0.028;
    const baseLift = LADDER_BASE_LIFT;
    const laneVector = rightBase.clone().multiplyScalar(laneSideOffset).addScaledVector(up, laneLift);
    const startPoint = pullPointTowardCenter(A.clone().addScaledVector(up, baseLift).add(laneVector), TILE_EDGE_INSET * 0.48);
    const endPoint = pullPointTowardCenter(B.clone().addScaledVector(up, baseLift).add(laneVector), TILE_EDGE_INSET * 0.48);
    const arcHeight = Math.max(
      LADDER_CLEARANCE,
      LADDER_ARCH_BASE + len * LADDER_ARCH_SCALE + laneConfig.lane * TILE_SIZE * 0.06
    );
    const sway = (LADDER_SWAY_BASE + len * LADDER_SWAY_SCALE) * laneConfig.direction;
    const oneThird = startPoint.clone().lerp(endPoint, 0.34);
    const twoThird = startPoint.clone().lerp(endPoint, 0.66);
    oneThird.y += arcHeight * LADDER_INNER_LIFT_RATIO;
    twoThird.y += arcHeight * LADDER_OUTER_LIFT_RATIO;
    oneThird.addScaledVector(rightBase, sway * 0.9);
    twoThird.addScaledVector(rightBase, -sway * 0.7);
    const centerCurve = new THREE.CatmullRomCurve3([startPoint, oneThird, twoThird, endPoint]);
    centerCurve.curveType = 'centripetal';
    const leftCurve = new THREE.CatmullRomCurve3([
      startPoint.clone().addScaledVector(rightBase, -railOffset),
      oneThird.clone().addScaledVector(rightBase, -railOffset),
      twoThird.clone().addScaledVector(rightBase, -railOffset),
      endPoint.clone().addScaledVector(rightBase, -railOffset)
    ]);
    leftCurve.curveType = 'centripetal';
    const rightCurve = new THREE.CatmullRomCurve3([
      startPoint.clone().addScaledVector(rightBase, railOffset),
      oneThird.clone().addScaledVector(rightBase, railOffset),
      twoThird.clone().addScaledVector(rightBase, railOffset),
      endPoint.clone().addScaledVector(rightBase, railOffset)
    ]);
    rightCurve.curveType = 'centripetal';

    const railGeomA = new THREE.TubeGeometry(leftCurve, 64, TILE_SIZE * 0.05, 12, false);
    const railGeomB = new THREE.TubeGeometry(rightCurve, 64, TILE_SIZE * 0.05, 12, false);
    const railA = new THREE.Mesh(railGeomA, matRail);
    const railB = new THREE.Mesh(railGeomB, matRail);
    const repeat = Math.max(3, len / (TILE_SIZE * 0.35));
    matRail.map.repeat.x = repeat;
    group.add(railA, railB);

    const rungStep = TILE_SIZE * 0.5;
    const rungCount = Math.max(4, Math.floor(len / rungStep));
    for (let i = 1; i < rungCount; i++) {
        const t = i / rungCount;
        const point = centerCurve.getPoint(t);
        const rungGeom = new THREE.CylinderGeometry(TILE_SIZE * 0.04, TILE_SIZE * 0.04, railOffset * 2, 12);
        const rung = new THREE.Mesh(rungGeom, matRung);
        rung.position.copy(point);
        rung.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rightBase);
      group.add(rung);
    }

    group.userData.paths.set(start, {
      curve: centerCurve,
      start: startPoint.clone(),
      end: endPoint.clone()
    });
  });
  batchSnakeParts(group, matRung);
  batchSnakeParts(group, matRail);
}

function updateSnakes(group, snakes, ladders, indexToPosition, serpentineIndexToXZ, snakeTexture, theme = {}) {
  while (group.children.length) {
    const child = group.children.pop();
    if (child) {
      child.traverse?.((o) => {
        if (o.isMesh) {
          o.geometry.dispose();
          if (Array.isArray(o.material)) {
            o.material.forEach((m) => m.dispose?.());
          } else {
            o.material.dispose?.();
          }
        }
      });
    }
  }

  const matBody = new THREE.MeshStandardMaterial({
    map: snakeTexture,
    color: toThreeColor(theme.body, 0xffffff),
    roughness: 0.45,
    metalness: 0.05
  });
  const matHead = new THREE.MeshStandardMaterial({
    color: toThreeColor(theme.head, 0x14532d),
    roughness: 0.4,
    metalness: 0.05
  });
  const matTail = new THREE.MeshStandardMaterial({
    color: toThreeColor(theme.tail, 0x1b8060),
    roughness: 0.55,
    metalness: 0.05
  });
  const matTongue = new THREE.MeshStandardMaterial({
    color: toThreeColor(theme.tongue, 0xff0000),
    emissive: toThreeColor(theme.tongueEmissive, 0x440000),
    roughness: 0.3,
    metalness: 0.05
  });

  const entries = parseJumpMap(snakes).filter(([a, b]) => b < a);
  const allJumpEntries = [
    ...parseJumpMap(ladders).filter(([a, b]) => b > a),
    ...entries
  ];
  const resolveSnakeLane = createJumpLaneResolver(allJumpEntries);

  group.userData.paths = new Map();

  entries.forEach(([start, end]) => {
    const laneConfig = resolveSnakeLane(start);
    const baseStart = (indexToPosition.get(start) || serpentineIndexToXZ(start)).clone();
    const baseEnd = (indexToPosition.get(end) || serpentineIndexToXZ(end)).clone();
    const segment = baseEnd.clone().sub(baseStart);
    const forward = segment.lengthSq() > 1e-6 ? segment.clone().normalize() : new THREE.Vector3(0, 0, 1);
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
    if (right.lengthSq() < 1e-6) {
      right.set(1, 0, 0);
    } else {
      right.normalize();
    }
    const laneLift = laneConfig.lane * TILE_SIZE * 0.032;
    const laneSideOffset = laneConfig.direction * laneConfig.lane * TILE_SIZE * 0.03;
    const laneVector = right.clone().multiplyScalar(laneSideOffset).add(new THREE.Vector3(0, laneLift, 0));
    const startPoint = pullPointTowardCenter(
      baseStart.clone().add(new THREE.Vector3(0, SNAKE_BASE_LIFT, 0)).add(laneVector),
      TILE_EDGE_INSET * 0.46
    );
    const endPoint = pullPointTowardCenter(
      baseEnd.clone().add(new THREE.Vector3(0, SNAKE_BASE_LIFT, 0)).add(laneVector),
      TILE_EDGE_INSET * 0.46
    );
    const pathLen = startPoint.distanceTo(endPoint);
    const arch = Math.max(SNAKE_CURVE_CLEARANCE, SNAKE_ARCH_BASE + pathLen * SNAKE_ARCH_SCALE);
    const lateral = (SNAKE_LATERAL_BASE + pathLen * SNAKE_LATERAL_SCALE) * laneConfig.direction;
    const controlA = startPoint.clone().lerp(endPoint, 0.26);
    const controlB = startPoint.clone().lerp(endPoint, 0.52);
    const controlC = startPoint.clone().lerp(endPoint, 0.78);
    controlA.y += arch * SNAKE_NECK_LIFT_RATIO;
    controlB.y += arch;
    controlC.y += arch * SNAKE_TAIL_LIFT_RATIO;
    controlA.addScaledVector(right, lateral * 1.1);
    controlB.addScaledVector(right, -lateral * 0.7);
    controlC.addScaledVector(right, lateral * 0.55);
    const fullCurve = new THREE.CatmullRomCurve3([startPoint, controlA, controlB, controlC, endPoint]);
    fullCurve.curveType = 'centripetal';

    const bodyRadius = TILE_SIZE * 0.066;
    const mainCurve = sampleSubCurve(fullCurve, 0.03, 0.8, 18);
    const bodyMain = new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 160, bodyRadius, 16, false), matBody.clone());
    const mainLen = startPoint.distanceTo(fullCurve.getPoint(0.78));
    bodyMain.material.map.repeat.set(Math.max(4, Math.ceil(mainLen / (TILE_SIZE * 0.4))), 2);
    group.add(bodyMain);

    group.userData.paths.set(start, {
      curve: fullCurve.clone(),
      start: startPoint.clone(),
      end: endPoint.clone()
    });

    const tailSegments = [
      [0.8, 0.9, bodyRadius * 0.9],
      [0.9, 0.96, bodyRadius * 0.68],
      [0.96, 1.0, bodyRadius * 0.44]
    ];
    tailSegments.forEach(([t0, t1, r]) => {
      const segCurve = sampleSubCurve(fullCurve, t0, t1, 12);
      const seg = new THREE.Mesh(new THREE.TubeGeometry(segCurve, 64, r, 14, false), matBody.clone());
      seg.material.map.repeat.x = Math.max(2, Math.ceil((t1 - t0) * 20));
      group.add(seg);
    });

    const tA = fullCurve.getTangent(0).normalize();
    const tB = fullCurve.getTangent(1).normalize();

    const headGroup = new THREE.Group();
    const headR = bodyRadius * 1.28;
    const headGeom = new THREE.SphereGeometry(headR, 20, 16);
    const head = new THREE.Mesh(headGeom, matHead);
    headGroup.add(head);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.72, headR * 1.72, headR * 2.1, 20, 1, true), matHead);
    hood.rotation.x = Math.PI / 2;
    hood.position.z = -headR;
    headGroup.add(hood);
    const eyeGeom = new THREE.SphereGeometry(headR * 0.22, 12, 10);
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xffe066,
      emissive: 0x332200,
      roughness: 0.35
    });
    const eyeL = new THREE.Mesh(eyeGeom, eyeMat);
    const eyeR = eyeL.clone();
    eyeL.position.set(-headR * 0.45, headR * 0.33, headR * 0.4);
    eyeR.position.set(headR * 0.45, headR * 0.33, headR * 0.4);
    headGroup.add(eyeL, eyeR);
    const tongue = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.05, headR * 0.05, headR * 2.1, 8, 1), matTongue);
    tongue.rotation.x = Math.PI / 2;
    tongue.position.z = headR * 1.75;
    headGroup.add(tongue);
    const headPos = startPoint.clone().add(tA.clone().multiplyScalar(headR * 0.82));
    headGroup.position.copy(headPos);
    headGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tA.clone());
    group.add(headGroup);

    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(bodyRadius * 0.58, bodyRadius * 1.8, 12), matTail);
    tailTip.position.copy(endPoint.clone());
    tailTip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tB.clone());
    group.add(tailTip);
  });
}

function sampleSubCurve(curve, t0, t1, samples = 20) {
  const pts = [];
  for (let i = 0; i <= samples; i++) {
    const t = THREE.MathUtils.lerp(t0, t1, i / samples);
    pts.push(curve.getPoint(t));
  }
  return new THREE.CatmullRomCurve3(pts);
}

function quadraticBezier(a, b, c, t) {
  const ab = new THREE.Vector3().copy(a).lerp(b, t);
  const bc = new THREE.Vector3().copy(b).lerp(c, t);
  return ab.lerp(bc, t);
}

function createCaptureVehicleFallbackMesh(kind = 'fighter') {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#c9ced3', roughness: 0.42, metalness: 0.12 });
  const noseMat = new THREE.MeshStandardMaterial({ color: '#f0f2f4', roughness: 0.32, metalness: 0.16 });
  const finMat = new THREE.MeshStandardMaterial({ color: '#7f868d', roughness: 0.58, metalness: 0.12 });
  if (kind === 'supportTruck') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.3), bodyMat);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.28), noseMat);
    cabin.position.set(0.26, 0.2, 0);
    const launcher = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.22), finMat);
    launcher.position.set(-0.2, 0.24, 0);
    root.add(chassis, cabin, launcher);
  } else {
    const isJavelin = kind === 'javelin';
    if (isJavelin) {
      const javelinBodyMat = createCaptureVehicleMaterial('missile');
      const javelinNoseMat = createCaptureVehicleMaterial('missile');
      const javelinFinMat = createCaptureVehicleMaterial('missile');
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.72, 14), javelinBodyMat);
      body.rotation.z = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 14), javelinNoseMat);
      nose.position.set(0.45, 0, 0);
      nose.rotation.z = -Math.PI / 2;
      const finA = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.16), javelinFinMat);
      finA.position.set(-0.18, 0, 0);
      const finB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.02), javelinFinMat);
      finB.position.set(-0.18, 0, 0);
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 14), javelinFinMat);
      engine.rotation.z = Math.PI / 2;
      engine.position.set(-0.42, 0, 0);
      root.add(body, nose, finA, finB, engine);
    } else {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(kind === 'drone' ? 0.06 : 0.08, kind === 'drone' ? 0.06 : 0.09, 1, 16),
        bodyMat
      );
      body.rotation.z = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 16), noseMat);
      nose.position.set(0.6, 0, 0);
      nose.rotation.z = -Math.PI / 2;
      const finA = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, kind === 'helicopter' ? 0.4 : 0.24), finMat);
      finA.position.set(kind === 'drone' ? 0 : -0.25, 0, 0);
      const finB = new THREE.Mesh(new THREE.BoxGeometry(0.12, kind === 'drone' ? 0.12 : 0.24, 0.02), finMat);
      finB.position.set(-0.25, 0, 0);
      root.add(body, nose, finA, finB);
    }
  }
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return root;
}

function stripAk47RearWoodStock(model) {
  if (!model?.isObject3D) return model;
  model.updateMatrixWorld(true);
  const rootBox = new THREE.Box3().setFromObject(model);
  const rootSize = rootBox.getSize(new THREE.Vector3());
  const rearCutoffX = rootBox.min.x + rootSize.x * 0.34;
  const minWoodScore = 0.08;
  const meshesToHide = [];

  model.traverse((obj) => {
    if (!obj.isMesh) return;
    const meshName = `${obj.name || ''} ${obj.parent?.name || ''}`.toLowerCase();
    const meshBox = new THREE.Box3().setFromObject(obj);
    if (!Number.isFinite(meshBox.min.x) || !Number.isFinite(meshBox.max.x)) return;
    const meshCenter = meshBox.getCenter(new THREE.Vector3());
    const meshSize = meshBox.getSize(new THREE.Vector3());
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasWoodName = /stock|butt|rear|wood|wooden/.test(meshName) && !/grip|handle|hand/.test(meshName);
    const hasWoodColor = mats.some((mat) => {
      if (!mat?.color) return false;
      const { r, g, b } = mat.color;
      return r > g + minWoodScore && g > b + minWoodScore && r > 0.22 && g > 0.1;
    });
    const isRearOnly = meshCenter.x < rearCutoffX && meshSize.x < rootSize.x * 0.58;
    const isGripOrHandle = /grip|handle|trigger|magazine|mag/.test(meshName) || meshCenter.y < rootBox.min.y + rootSize.y * 0.38;
    if (isRearOnly && !isGripOrHandle && (hasWoodName || hasWoodColor)) {
      meshesToHide.push(obj);
    }
  });

  meshesToHide.forEach((mesh) => {
    mesh.visible = false;
    mesh.userData.snakeAk47RearWoodStockHidden = true;
  });
  return model;
}

function normalizeExactUkrainianDroneForCapture(model) {
  if (!model) return model;
  normalizeExactUkrainianDroneObject(model, 1);
  model.rotation.y = 0.45;
  model.userData = { ...(model.userData || {}), exactUkrainianDroneCaptureScale: true };
  return model;
}

function normalizeCaptureVehicleModel(model) {
  if (!model) return model;
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const maxAxis = Math.max(size.x, size.y, size.z);
  if (maxAxis > 0) {
    model.scale.multiplyScalar(1 / maxAxis);
  }
  const scaled = new THREE.Box3().setFromObject(model);
  const center = scaled.getCenter(new THREE.Vector3());
  model.position.add(new THREE.Vector3(-center.x, -scaled.min.y, -center.z));
  model.traverse((obj) => {
    if (!obj.isMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (!mat) return;
      if (mat.map) applySRGBColorSpace(mat.map);
      if (mat.emissiveMap) applySRGBColorSpace(mat.emissiveMap);
      mat.needsUpdate = true;
    });
  });
  return model;
}


const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;
const GLB_JSON_CHUNK = 0x4e4f534a;
const GLB_BIN_CHUNK = 0x004e4942;

function isAbsoluteUrl(uri) {
  return /^(https?:)?\/\//i.test(uri) || uri.startsWith('blob:');
}

function isDataUri(uri) {
  return typeof uri === 'string' && uri.startsWith('data:');
}

function normalizeResourcePath(resourceUrl) {
  try {
    return decodeURIComponent(resourceUrl).replace(/\\/g, '/').replace(/^\.\//, '');
  } catch {
    return resourceUrl.replace(/\\/g, '/').replace(/^\.\//, '');
  }
}

function toJsDelivrFromRawUrl(url) {
  const match = String(url).match(/^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i);
  if (!match) return null;
  return `https://cdn.jsdelivr.net/gh/${match[1]}/${match[2]}@${match[3]}/${match[4]}`;
}

function toRawFromJsDelivrUrl(url) {
  const match = String(url).match(/^https:\/\/cdn\.jsdelivr\.net\/gh\/([^/]+)\/([^@/]+)@([^/]+)\/(.+)$/i);
  if (!match) return null;
  return `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}/${match[4]}`;
}

function uniqueStrings(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function urlAlternates(url) {
  return uniqueStrings([url, toRawFromJsDelivrUrl(url), toJsDelivrFromRawUrl(url)]);
}

function buildImageCandidates(imageUri, sourceUrl, modelUrls) {
  const normalizedUri = normalizeResourcePath(String(imageUri || ''));
  if (isAbsoluteUrl(normalizedUri) || isDataUri(normalizedUri)) return urlAlternates(normalizedUri);
  return uniqueStrings([
    ...urlAlternates(new URL(normalizedUri, new URL(sourceUrl, globalThis.location?.href || import.meta.url)).href),
    ...modelUrls.flatMap((modelUrl) => urlAlternates(new URL(normalizedUri, new URL(modelUrl, globalThis.location?.href || import.meta.url)).href))
  ]);
}

function decodeGlb(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 20) throw new Error('GLB too small to parse');
  if (view.getUint32(0, true) !== GLB_MAGIC) throw new Error('Asset is not a GLB file');
  if (view.getUint32(4, true) !== GLB_VERSION) throw new Error('Unsupported GLB version');

  const totalLength = view.getUint32(8, true);
  const bytes = new Uint8Array(buffer, 0, totalLength);
  const decoder = new TextDecoder();

  let offset = 12;
  let json = null;
  let binChunk = null;

  while (offset + 8 <= totalLength) {
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    offset += 8;
    const chunkBytes = bytes.slice(offset, offset + chunkLength);
    offset += chunkLength;
    if (chunkType === GLB_JSON_CHUNK) {
      json = JSON.parse(decoder.decode(chunkBytes).trim());
    } else if (chunkType === GLB_BIN_CHUNK) {
      binChunk = chunkBytes;
    }
  }

  if (!json) throw new Error('GLB missing JSON chunk');
  return { json, binChunk };
}

function createMinimalGlbBuffer(json, binChunk) {
  const encoder = new TextEncoder();
  const rawJson = encoder.encode(JSON.stringify(json));
  const jsonPadding = (4 - (rawJson.length % 4)) % 4;
  const paddedJson = new Uint8Array(rawJson.length + jsonPadding);
  paddedJson.set(rawJson);
  paddedJson.fill(0x20, rawJson.length);

  let paddedBin = null;
  if (binChunk) {
    const binPadding = (4 - (binChunk.length % 4)) % 4;
    paddedBin = new Uint8Array(binChunk.length + binPadding);
    paddedBin.set(binChunk);
  }

  const totalLength = 12 + 8 + paddedJson.length + (paddedBin ? 8 + paddedBin.length : 0);
  const buffer = new ArrayBuffer(totalLength);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, GLB_VERSION, true);
  view.setUint32(8, totalLength, true);

  let offset = 12;
  view.setUint32(offset, paddedJson.length, true);
  view.setUint32(offset + 4, GLB_JSON_CHUNK, true);
  offset += 8;
  bytes.set(paddedJson, offset);
  offset += paddedJson.length;

  if (paddedBin) {
    view.setUint32(offset, paddedBin.length, true);
    view.setUint32(offset + 4, GLB_BIN_CHUNK, true);
    offset += 8;
    bytes.set(paddedBin, offset);
  }

  return buffer;
}

function extractBufferViewBytes(json, binChunk, bufferViewIndex) {
  if (!binChunk) return null;
  const bufferViews = Array.isArray(json?.bufferViews) ? json.bufferViews : [];
  const view = bufferViews[bufferViewIndex];
  if (!view) return null;
  const byteOffset = typeof view.byteOffset === 'number' ? view.byteOffset : 0;
  const byteLength = typeof view.byteLength === 'number' ? view.byteLength : 0;
  if (byteLength <= 0) return null;
  return binChunk.slice(byteOffset, byteOffset + byteLength);
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function bytesToDataUri(bytes, mimeType) {
  return `data:${mimeType};base64,${bytesToBase64(bytes)}`;
}

async function fetchBuffer(url) {
  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) throw new Error(`Fetch failed: ${response.status}`);
  return response.arrayBuffer();
}

async function fetchBlob(url) {
  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) throw new Error(`Fetch blob failed: ${response.status}`);
  const blob = await response.blob();
  if (/text\/html|text\/plain/i.test(blob.type || '')) {
    throw new Error(`Rejected non-asset response ${blob.type}: ${url}`);
  }
  return blob;
}

function parseObjectFromBuffer(loader, buffer) {
  return new Promise((resolve, reject) => {
    loader.parse(
      buffer,
      '',
      (gltf) => resolve(gltf?.scene || gltf?.scenes?.[0] || null),
      (error) => reject(error)
    );
  });
}

async function blobToDataUri(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to convert blob to data URI'));
    reader.readAsDataURL(blob);
  });
}

function makePlaceholderTextureDataUri(primary, secondary) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'data:image/png;base64,';
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillRect(32, 32, 32, 32);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 62, 62);
  return canvas.toDataURL('image/png');
}

async function resolveExternalImageToDataUri(imageUri, kind, sourceUrl, modelUrls, cache) {
  if (isDataUri(imageUri)) return imageUri;
  const placeholderColors = {
    drone: ['#7c8791', '#4f5861'],
    ukrainianDrone: ['#2f80ed', '#f2c94c'],
    helicopter: ['#6f7763', '#4f5648'],
    fighter: ['#98a1a9', '#646d76'],
    supportTruck: ['#6b7280', '#4b5563'],
    javelin: ['#5b6470', '#39414d']
  };
  const [primary, secondary] = placeholderColors[kind] ?? ['#6e7681', '#4f5861'];
  const placeholderDataUri = makePlaceholderTextureDataUri(primary, secondary);
  const candidates = buildImageCandidates(imageUri, sourceUrl, modelUrls);
  for (const candidate of candidates) {
    if (!isAbsoluteUrl(candidate)) continue;
    const cached = cache.get(candidate);
    if (cached) return cached;
    try {
      // eslint-disable-next-line no-await-in-loop
      const blob = await fetchBlob(candidate);
      // eslint-disable-next-line no-await-in-loop
      const dataUri = await blobToDataUri(blob);
      if (dataUri) {
        cache.set(candidate, dataUri);
        return dataUri;
      }
    } catch (err) {
      // ignore candidate
    }
  }
  return placeholderDataUri;
}

async function patchGlbImagesToDataUris(buffer, kind, sourceUrl, modelUrls, cache) {
  const { json, binChunk } = decodeGlb(buffer);
  const cloned = JSON.parse(JSON.stringify(json));
  const images = Array.isArray(cloned.images) ? cloned.images : [];
  if (!images.length) return buffer;

  for (let i = 0; i < images.length; i += 1) {
    const image = images[i];
    if (typeof image.uri === 'string') {
      // eslint-disable-next-line no-await-in-loop
      image.uri = await resolveExternalImageToDataUri(image.uri, kind, sourceUrl, modelUrls, cache);
      delete image.bufferView;
      image.mimeType = image.mimeType ?? 'image/png';
      continue;
    }
    if (typeof image.bufferView === 'number') {
      const bytes = extractBufferViewBytes(cloned, binChunk, image.bufferView);
      if (bytes?.length) {
        const mimeType = typeof image.mimeType === 'string' ? image.mimeType : 'image/png';
        image.uri = bytesToDataUri(bytes, mimeType);
        delete image.bufferView;
        image.mimeType = mimeType;
      }
    }
  }

  return createMinimalGlbBuffer(cloned, binChunk);
}

async function loadCaptureVehicleModel(kind = 'fighter') {
  if (kind === 'ukrainianDrone') {
    const cacheKey = `${kind}:exactUkrainianDrone`;
    if (!SNAKE_CAPTURE_VEHICLE_MODEL_CACHE.has(cacheKey)) {
      SNAKE_CAPTURE_VEHICLE_MODEL_CACHE.set(cacheKey, loadExactUkrainianDroneModel().then((model) => normalizeExactUkrainianDroneForCapture(model)));
    }
    const model = await SNAKE_CAPTURE_VEHICLE_MODEL_CACHE.get(cacheKey);
    return model?.clone?.(true) ?? null;
  }
  const files = SNAKE_CAPTURE_VEHICLE_MODEL_FILES[kind] || SNAKE_CAPTURE_VEHICLE_MODEL_FILES.fighter;
  const fileList = Array.isArray(files) ? files : [files];
  const cacheKey = `${kind}:${fileList.join('|')}`;
  if (!SNAKE_CAPTURE_VEHICLE_MODEL_CACHE.has(cacheKey)) {
    SNAKE_CAPTURE_VEHICLE_MODEL_CACHE.set(
      cacheKey,
      (async () => {
        const loader = createConfiguredGLTFLoader();
        const imageCache = new Map();

        for (const file of fileList) {
          const urls = SNAKE_CAPTURE_VEHICLE_MODEL_HOSTS.map((host) => `${host}/${file}`);
          for (const url of urls) {
            try {
              // eslint-disable-next-line no-await-in-loop
              const rawBuffer = await fetchBuffer(url);
              // eslint-disable-next-line no-await-in-loop
              const patchedBuffer = await patchGlbImagesToDataUris(rawBuffer, kind, url, urls, imageCache);
              // eslint-disable-next-line no-await-in-loop
              const modelRoot = await parseObjectFromBuffer(loader, patchedBuffer);
              if (!modelRoot) continue;
              prepareLoadedModel(modelRoot);
              return normalizeCaptureVehicleModel(modelRoot);
            } catch (error) {
              console.warn(`Capture ${kind} model load failed`, url, error);
            }
          }

          for (const url of urls) {
            try {
              // eslint-disable-next-line no-await-in-loop
              const gltf = await loader.loadAsync(url);
              const modelRoot = gltf?.scene || gltf?.scenes?.[0] || null;
              if (!modelRoot) continue;
              prepareLoadedModel(modelRoot);
              return normalizeCaptureVehicleModel(modelRoot);
            } catch (error) {
              console.warn(`Capture ${kind} model load failed`, url, error);
            }
          }
        }

        throw new Error(`Failed to load capture model: ${kind}`);
      })()
    );
  }
  const model = await SNAKE_CAPTURE_VEHICLE_MODEL_CACHE.get(cacheKey);
  return model?.clone?.(true) ?? null;
}

function createCaptureVehicleRig(kind = 'fighter') {
  const visualKind = kind === 'ukrainianDrone' ? 'drone' : kind;
  const root = new THREE.Group();
  const smokeMat = new THREE.MeshStandardMaterial({
    color: '#90989d',
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: 0.2
  });

  root.add(kind === 'ukrainianDrone' ? normalizeExactUkrainianDroneForCapture(createExactUkrainianFallbackDrone()) : createCaptureVehicleFallbackMesh(visualKind));
  if (kind === 'javelin') {
    root.userData.rotorNodes = [];
    root.userData.topRotor = null;
    root.userData.tailRotor = null;
  } else {
    loadCaptureVehicleModel(kind)
      .then((model) => {
        if (!model) return;
        if (!isExactUkrainianDroneObject(model)) applyCaptureVehicleLook(model, visualKind);
        while (root.children.length > 0) {
          const child = root.children[0];
          if (child?.userData?.trailPuff) break;
          root.remove(child);
        }
        root.add(model);
        const rotors = collectRotorNodes(model, visualKind);
        root.userData.rotorNodes = rotors.all;
        root.userData.topRotor = rotors.topRotor;
        root.userData.tailRotor = rotors.tailRotor;
        root.userData.onParkedModelReady?.();
        root.traverse((obj) => {
          if (obj?.userData?.trailPuff) return;
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
      })
      .catch(() => {});
  }

  const trail = [];
  for (let i = 0; i < 4; i += 1) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.08 + i * 0.02, 16, 16), smokeMat.clone());
    puff.position.set(-0.55 - i * 0.14, 0, 0);
    puff.castShadow = true;
    puff.userData.trailPuff = true;
    trail.push(puff);
    root.add(puff);
  }
  root.visible = false;
  return {
    root,
    trail,
    kind,
    get rotorNodes() {
      return root.userData.rotorNodes || [];
    },
    get topRotor() {
      return root.userData.topRotor || null;
    },
    get tailRotor() {
      return root.userData.tailRotor || null;
    }
  };
}

function createCaptureExplosionRig() {
  const root = new THREE.Group();
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 16),
    new THREE.MeshStandardMaterial({ color: '#ffe59a', roughness: 0.08, metalness: 0, transparent: true, opacity: 1 })
  );
  flash.position.set(0, 0.25, 0);
  flash.castShadow = true;
  root.add(flash);

  const fire = [];
  for (let i = 0; i < 4; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 + i * 0.05, 16, 16),
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? '#ff9c2f' : '#ff5b2d',
        roughness: 0.2,
        metalness: 0,
        transparent: true,
        opacity: 0.95 - i * 0.15
      })
    );
    mesh.position.set(0, 0.22 + i * 0.06, 0);
    mesh.castShadow = true;
    fire.push(mesh);
    root.add(mesh);
  }

  const smoke = [];
  for (let i = 0; i < 6; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 + i * 0.035, 16, 16),
      new THREE.MeshStandardMaterial({ color: '#646b72', roughness: 1, metalness: 0, transparent: true, opacity: 0.42 - i * 0.04 })
    );
    mesh.position.set(0, 0.18 + i * 0.08, 0);
    mesh.castShadow = true;
    smoke.push(mesh);
    root.add(mesh);
  }
  root.visible = false;
  return { root, flash, fire, smoke };
}

function updateCaptureExplosionRig(rig, elapsedSinceImpact) {
  if (!rig || elapsedSinceImpact < 0 || elapsedSinceImpact > 2.6) {
    if (rig?.root) rig.root.visible = false;
    return;
  }
  rig.root.visible = true;
  const fireLife = clamp(1 - elapsedSinceImpact / 0.9, 0, 1);
  const smokeLife = clamp(1 - elapsedSinceImpact / 2.6, 0, 1);
  const fireGrow = 1 + elapsedSinceImpact * 4.5;
  const smokeGrow = 1 + elapsedSinceImpact * 2.3;
  rig.flash.scale.setScalar(1.4 + elapsedSinceImpact * 6);
  rig.flash.material.opacity = fireLife;
  rig.fire.forEach((mesh, i) => {
    const angle = elapsedSinceImpact * 5 + i * 1.35;
    mesh.position.set(
      Math.cos(angle) * (0.1 + elapsedSinceImpact * 0.35),
      0.18 + elapsedSinceImpact * 0.55 + i * 0.05,
      Math.sin(angle) * (0.1 + elapsedSinceImpact * 0.28)
    );
    mesh.scale.setScalar(fireGrow * (0.7 + i * 0.18));
    mesh.material.opacity = fireLife * (0.95 - i * 0.12);
  });
  rig.smoke.forEach((mesh, i) => {
    const angle = i * 1.1 + elapsedSinceImpact * 1.8;
    mesh.position.set(
      Math.cos(angle) * (0.14 + i * 0.08),
      0.25 + elapsedSinceImpact * (0.55 + i * 0.1),
      Math.sin(angle) * (0.14 + i * 0.08)
    );
    mesh.scale.setScalar(smokeGrow * (0.75 + i * 0.16));
    mesh.material.opacity = smokeLife * (0.45 - i * 0.04);
  });
}




const SNAKE_CAPTURE_WEAPON_OPTION_BY_ID = Object.freeze(
  [...SNAKE_SHARED_CAPTURE_WEAPON_OPTIONS, ...SNAKE_CAPTURE_WEAPON_OPTIONS].reduce((acc, option) => {
    acc[option.id] = option;
    return acc;
  }, {})
);

async function loadCaptureWeaponCatalogModel(weaponId) {
  const option = SNAKE_CAPTURE_WEAPON_OPTION_BY_ID[weaponId];
  const urls = Array.isArray(option?.urls) ? option.urls.filter(Boolean) : [];
  if (!urls.length) return null;
  const cacheKey = `${weaponId}:${urls.join('|')}`;
  if (!SNAKE_CAPTURE_WEAPON_MODEL_CACHE.has(cacheKey)) {
    SNAKE_CAPTURE_WEAPON_MODEL_CACHE.set(
      cacheKey,
      (async () => {
        const loader = createConfiguredGLTFLoader();
        for (const url of urls) {
          try {
            // eslint-disable-next-line no-await-in-loop
            const gltf = option?.source === 'Gunify' && isGltfAssetUrl(url)
              ? await loadGunifyOriginalGltf(loader, url)
              : await loader.loadAsync(url);
            const root = gltf?.scene || gltf?.scenes?.[0] || null;
            if (!root) continue;
            prepareLoadedModel(root);
            applyCaptureWeaponTexturePolicy(root, option?.texturePolicy || 'preserveSource');
            const normalized = normalizeCaptureVehicleModel(root);
            if (weaponId === 'slot-10-ak47-gltf') stripAk47RearWoodStock(normalized);
            return normalized;
          } catch (error) {
            console.warn(`Capture weapon model load failed`, weaponId, url, error);
          }
        }
        throw new Error(`Failed to load capture weapon model: ${weaponId}`);
      })()
    );
  }
  const model = await SNAKE_CAPTURE_WEAPON_MODEL_CACHE.get(cacheKey);
  return model?.clone?.(true) ?? null;
}

function createPolySeatWeaponMesh(weaponType) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.75, roughness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.45, roughness: 0.4 });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.2, roughness: 0.7 });

  const add = (geo, mat, x=0,y=0,z=0, rx=0,ry=0,rz=0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x,y,z);
    m.rotation.set(rx,ry,rz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const longBarrel = /Shotgun|Assault|Smg/.test(weaponType);
  add(new THREE.BoxGeometry(longBarrel ? 0.62 : 0.42, 0.1, 0.12), bodyMat, 0.03, 0.02, 0);
  add(new THREE.CylinderGeometry(0.03, 0.03, longBarrel ? 0.45 : 0.24, 10), accentMat, longBarrel ? 0.36 : 0.24, 0.02, 0, 0, 0, Math.PI / 2);
  add(new THREE.BoxGeometry(0.12, 0.24, 0.09), gripMat, -0.08, -0.12, 0, 0, 0, 0.2);
  add(new THREE.BoxGeometry(0.18, 0.06, 0.08), accentMat, 0.1, -0.05, 0);
  if (/Revolver|Pistol/.test(weaponType)) add(new THREE.CylinderGeometry(0.06, 0.06, 0.07, 10), accentMat, 0.09, 0.03, 0, Math.PI/2, 0, 0);

  group.scale.setScalar(TOKEN_HEIGHT * 1.18 * WEAPON_DISPLAY_SIZE_MULTIPLIER);
  group.rotation.set(0.04, Math.PI * 0.5, -0.06);
  group.position.y -= TOKEN_HEIGHT * 1.3;
  return group;
}
function createSeatWeaponMesh(weaponType = 'fighter', options = {}) {
  const parkingPose = 'horizontal';
  const rawWeaponType = typeof weaponType === 'string' ? weaponType.trim() : '';
  const firearmId = resolveSnakeFirearmAnimationId(rawWeaponType);
  const catalogOption = SNAKE_CAPTURE_WEAPON_OPTION_BY_ID[rawWeaponType] || (firearmId
    ? Object.values(SNAKE_CAPTURE_WEAPON_OPTION_BY_ID).find(option => resolveSnakeFirearmAnimationId(option.id) === firearmId)
    : null);
  const catalogWeaponType = catalogOption?.id || null;
  const normalizedWeaponType = catalogOption?.vehicleKind || firearmId || normalizeSnakeCaptureWeaponKind(rawWeaponType || weaponType);
  const isVehicleWeapon = ['supportTruck', 'drone', 'ukrainianDrone', 'helicopter', 'fighter', 'javelin'].includes(
    normalizedWeaponType
  );
  if (firearmId && snakeWeaponProfile(rawWeaponType).handheld && !isVehicleWeapon) {
    const length = options.firearmLength ?? 0.75;
    const holder = new THREE.Group();
    const install = (model, reversed = false) => {
      const visual = prepareSnakeFirearm(model, firearmId, length, reversed);
      applyFlatTableWeaponParkingPose(visual, parkingPose);
      holder.clear(); holder.add(visual);
      options.onModelReady?.();
    };
    const fallback = createPolySeatWeaponMesh(firearmId);
    fallback.rotation.set(0, 0, 0); fallback.position.set(0, 0, 0);
    install(fallback);
    if (catalogWeaponType) loadCaptureWeaponCatalogModel(catalogWeaponType).then(model => {
      if (!model || !holder.parent) return;
      install(model, ['slot-10-ak47-gltf', 'slot-11-krsv-gltf'].includes(catalogWeaponType));
    }).catch(() => {});
    return holder;
  }
  if (catalogWeaponType && !catalogOption?.vehicleKind) {
    // Ludo's autonomous robots, tanks and thrown explosives retain their display
    // scale and effects; they do not acquire a shoulder/trigger-hand pose.
    const holder = new THREE.Group();
    const fallback = createPolySeatWeaponMesh(normalizedWeaponType);
    fallback.scale.multiplyScalar(0.86); fallback.position.set(0, 0, 0);
    applyFlatTableWeaponParkingPose(fallback, parkingPose); holder.add(fallback);
    loadCaptureWeaponCatalogModel(catalogWeaponType).then(model => {
      if (!model || !holder.parent) return;
      holder.clear(); model.scale.setScalar(TOKEN_HEIGHT * 1.22 * WEAPON_DISPLAY_SIZE_MULTIPLIER * 0.86 * (catalogOption.modelScale ?? 1));
      model.position.set(0, 0, 0); applyFlatTableWeaponParkingPose(model, parkingPose); holder.add(model);
      options.onModelReady?.();
    }).catch(() => {});
    return holder;
  }
  const rig = createCaptureVehicleRig(normalizedWeaponType);
  const group = rig.root;
  group.visible = true;
  const displayScale =
    normalizedWeaponType === 'supportTruck'
      ? TOKEN_HEIGHT * 0.8
      : normalizedWeaponType === 'drone' || normalizedWeaponType === 'ukrainianDrone'
      ? TOKEN_HEIGHT * 0.75
      : TOKEN_HEIGHT * 0.85;
  group.scale.setScalar(displayScale * 1.5 * WEAPON_DISPLAY_SIZE_MULTIPLIER);
  group.userData.onParkedModelReady = () => {
    if (!group.parent) return;
    applyFlatTableWeaponParkingPose(group, parkingPose);
    options.onModelReady?.();
  };
  rig.trail?.forEach((puff) => {
    if (!puff?.material) return;
    puff.visible = false;
  });
  applyFlatTableWeaponParkingPose(group, parkingPose);
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return group;
}

function layoutSeatWeapons(board) {
  const table = board.tableInfo ?? { radius: TABLE_RADIUS, surfaceY: TABLE_HEIGHT };
  const diceZones = board.seatAnchors.flatMap((anchor, seat) => {
    if (!anchor) return [];
    const layout = computeDiceThrowLayout(board, seat, 1);
    return layout.basePositions.map(p => board.root.localToWorld(p.clone()));
  });
  return parkSnakeWeapons({
    holders: [...(board.weaponDisplayGroup.userData.byPlayer?.values() ?? [])],
    anchors: board.seatAnchors, center: board.root.getWorldPosition(new THREE.Vector3()),
    table: { ...table, radius: table.radius ?? TABLE_RADIUS, surfaceY: table.surfaceY ?? TABLE_HEIGHT },
    obstacles: [board.platformGroup, ...(board.reserveTokensGroup?.children ?? [])].filter(Boolean), diceZones
  });
}

function updateSeatWeaponDisplays(board, players = []) {
  if (!board?.weaponDisplayGroup || !Array.isArray(board?.seatAnchors)) return;
  const anchors = board.seatAnchors;
  const boardLookTarget = board.boardLookTarget;
  if (!boardLookTarget) return;
  const keep = new Set();
  const fallbackOrder = ['drone', 'fighter', 'helicopter', 'supportTruck', 'javelin'];
  const playersBySeat = new Map();
  players.forEach((player, index) => {
    const seatIndex = Number.isFinite(player?.seatIndex) ? player.seatIndex : index;
    if (!Number.isFinite(seatIndex)) return;
    if (seatIndex < 0 || seatIndex >= anchors.length) return;
    if (!playersBySeat.has(seatIndex)) playersBySeat.set(seatIndex, player);
  });

  for (let seatIndex = 0; seatIndex < anchors.length; seatIndex += 1) {
    const player = playersBySeat.get(seatIndex) ?? null;
    const anchor = anchors[seatIndex];
    if (!anchor) continue;
    const holderKey = `seat-${seatIndex}`;
    keep.add(holderKey);
    let holder = board.weaponDisplayGroup.userData.byPlayer?.get(holderKey);
    if (!holder) {
      holder = new THREE.Group();
      holder.userData.weaponType = null;
      board.weaponDisplayGroup.add(holder);
      if (!board.weaponDisplayGroup.userData.byPlayer) board.weaponDisplayGroup.userData.byPlayer = new Map();
      board.weaponDisplayGroup.userData.byPlayer.set(holderKey, holder);
    }
    const configuredWeaponType = typeof player?.weaponType === 'string' ? player.weaponType.trim() : '';
    const parkedWeaponType = configuredWeaponType || fallbackOrder[seatIndex % fallbackOrder.length];
    const firearmId = resolveSnakeFirearmAnimationId(parkedWeaponType);
    const parentScale = board.weaponDisplayGroup.getWorldScale(new THREE.Vector3());
    const firearmLength = firearmId && snakeWeaponProfile(parkedWeaponType).handheld ? ludoParkedWeaponLength(firearmId) /
      parentScale.x : 0;
    if (holder.userData.weaponType !== parkedWeaponType || holder.userData.firearmLength !== firearmLength) {
      holder.clear();
      holder.add(createSeatWeaponMesh(parkedWeaponType, { firearmLength,
        onModelReady: () => { if (holder.parent) layoutSeatWeapons(board); }
      }));
      holder.userData.firearmLength = firearmLength;
      holder.userData.weaponType = parkedWeaponType;
    }
    holder.userData.seatIndex = seatIndex;

  }

  const byPlayer = board.weaponDisplayGroup.userData.byPlayer;
  if (!(byPlayer instanceof Map)) return;
  byPlayer.forEach((group, key) => {
    if (!keep.has(key)) {
      group.parent?.remove(group);
      byPlayer.delete(key);
    }
  });
  layoutSeatWeapons(board);
}

export default function SnakeBoard3D({
  players = [],
  playerCount = players.length,
  highlight,
  trail,
  pot,
  snakes,
  ladders,
  diceCells,
  snakeOffsets,
  ladderOffsets,
  offsetPopup,
  celebrate,
  tokenType,
  rollingIndex,
  currentTurn,
  slide,
  onSlideComplete,
  diceEvent,
  onSeatPositionsChange,
  onDiceAnchorChange,
  appearance = {},
  appearanceKey,
  frameRate = 90,
  soundEnabled = true,
  onVictoryCheer,
  cameraViewMode = '3d',
  camera2dTilt = 0.2,
  cameraResetKey = 0,
  onCameraTiltChange,
  onDiceTap,
  opponentAppearanceAllowed = false,
  opponentAppearanceIdle = false,
  opponentAppearanceCommand = null,
  onOpponentAppearanceStatus
}) {
  const physicalLayout = useMemo(() => findSnakePhysicalLayout(snakes, ladders), [snakes, ladders]);
  const physicalPlan = useMemo(() => physicalLayout ? {points: physicalSnakeRoutePoints(physicalLayout.id)} : null, [physicalLayout]);
  const [collectorTokensFit, setCollectorTokensFit] = useState(true);
  const presentationBusy = Boolean(slide || rollingIndex != null || diceEvent?.phase === 'pass' || diceEvent?.phase === 'start');
  const presentationBusyRef = useRef(presentationBusy);
  presentationBusyRef.current = presentationBusy;
  const pendingLegacyPieces = useRef(false);
  const collector = Boolean(physicalPlan?.points) && collectorTokensFit;
  useEffect(() => {
    if (!presentationBusy && pendingLegacyPieces.current) {
      pendingLegacyPieces.current = false;
      setCollectorTokensFit(false);
    }
  }, [presentationBusy]);
  const [graphicsError, setGraphicsError] = useState(null);
  const [graphicsRevision, setGraphicsRevision] = useState(0);
  const [inspected, setInspected] = useState(null);
  const guides = useMemo(() => snakeSquareGuides(
    TOTAL_BOARD_TILES, parseJumpMap(snakes), parseJumpMap(ladders), diceCells
  ), [snakes, ladders, diceCells]);
  const inTransit = slide?.type === 'snake' || slide?.type === 'ladder';
  const preview = inTransit
    ? { kind: slide.type, from: slide.from, to: slide.to, bonus: diceCells?.[slide.to] > 0 }
    : guides.get(inspected);
  const previewPlayers = !inTransit && preview
    ? players.filter(player => player.position === inspected).map(player => player.name).filter(Boolean)
    : [];
  useEffect(() => {
    if (inspected == null) return;
    const timeout = window.setTimeout(() => setInspected(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [inspected]);
  useEffect(() => {
    setInspected(null);
  }, [slide?.id, diceEvent?.id, currentTurn, cameraViewMode, graphicsRevision]);
  const mountRef = useRef(null);
  const cameraRef = useRef(null);
  const boardRef = useRef(null);
  const opponentGate = useRef({ allowed:false, idle:false, status:null });
  opponentGate.current = {allowed:opponentAppearanceAllowed,idle:opponentAppearanceIdle,status:onOpponentAppearanceStatus};
  const lastOpponentCommand = useRef(null);
  const fitRef = useRef(() => {});
  const rendererRef = useRef(null);
  const disposeHandlers = useRef([]);
  const railTextureRef = useRef(null);
  const snakeTextureRef = useRef(null);
  const animationsRef = useRef([]);
  const diceStateRef = useRef({ currentId: null, basePositions: [], baseY: 0, count: 0 });
  const playersRef = useRef(players);
  playersRef.current = players;
  const seatCallbackRef = useRef(null);
  const diceAnchorCallbackRef = useRef(null);
  const diceTapCallbackRef = useRef(null);
  const victoryCheerRef = useRef(null);
  victoryCheerRef.current = soundEnabled ? onVictoryCheer : null;
  const lastSeatPositionsRef = useRef([]);
  const lastDiceAnchorRef = useRef(null);
  const cameraRestoreRef = useRef(null);
  const fixedSeatCameraPositionRef = useRef(null);
  const headLookRef = useRef({ yaw: 0, pitch: 0 });
  const manualCameraActiveRef = useRef(false);
  const currentTurnRef = useRef(currentTurn);
  const diceEventRef = useRef(diceEvent);
  const frameClockRef = useRef(createSnakeFrameClock());
  const frameRateRef = useRef(Math.max(30, frameRate || 90));
  const cameraViewModeRef = useRef(cameraViewMode);
  const [tokenPrototypeVersion, setTokenPrototypeVersion] = useState(0);
  const fallbackAppearanceKey = useMemo(() => JSON.stringify(appearance ?? {}), [appearance]);
  const keyForEffect = `${appearanceKey ?? fallbackAppearanceKey}:${graphicsRevision}:${collector ? 'collector' : 'legacy'}`;
  const activePlayerCount = clamp(Math.trunc(Number(playerCount) || 0), 0, DEFAULT_PLAYER_COUNT);
  const appearanceMemo = useMemo(() => appearance || {}, [keyForEffect, appearance]);
  const tokenTheme = appearanceMemo?.token;
  const tokenShape = appearanceMemo?.tokenShape;
  const snakeTheme = appearanceMemo?.snakeSkin;

  useEffect(() => {
    cameraViewModeRef.current = cameraViewMode;
  }, [cameraViewMode]);

  useEffect(() => {
    frameRateRef.current = Math.max(30, frameRate || 90);
    frameClockRef.current.reset();
  }, [frameRate]);

  useEffect(() => {
    currentTurnRef.current = currentTurn;
  }, [currentTurn]);

  useEffect(() => {
    diceEventRef.current = diceEvent;
  }, [diceEvent]);

  useEffect(() => {
    seatCallbackRef.current = typeof onSeatPositionsChange === 'function' ? onSeatPositionsChange : null;
    return () => {
      if (!onSeatPositionsChange) return;
      seatCallbackRef.current = null;
    };
  }, [onSeatPositionsChange]);

  useEffect(() => {
    diceAnchorCallbackRef.current = typeof onDiceAnchorChange === 'function' ? onDiceAnchorChange : null;
    return () => {
      if (!onDiceAnchorChange) return;
      diceAnchorCallbackRef.current = null;
    };
  }, [onDiceAnchorChange]);

  useEffect(() => {
    diceTapCallbackRef.current = typeof onDiceTap === 'function' ? onDiceTap : null;
    return () => {
      diceTapCallbackRef.current = null;
    };
  }, [onDiceTap]);

  useEffect(() => {
    let active = true;
    const usesLudoTokens = tokenShape?.source === 'ludoBattleRoyal';
    const usesChessTokens = tokenShape?.source === 'chessBattleRoyal';
    if (!tokenShape || (!usesLudoTokens && !usesChessTokens)) {
      if (boardRef.current) {
        boardRef.current.tokenPrototypes = null;
      }
      setTokenPrototypeVersion((prev) => prev + 1);
      return () => {
        active = false;
      };
    }
    loadChessPiecePrototypes(rendererRef.current)
      .then((pieces) => {
        if (!active) return;
        if (collector && pieces && !Object.values(pieces).every(collectorPawnFits)) {
          // Keep the selected authored pieces. For an unsupported future asset,
          // wait for the current presentation to finish, then restore the legacy
          // renderer before installing the pieces from the existing load cache.
          if (presentationBusyRef.current) pendingLegacyPieces.current = true;
          else setCollectorTokensFit(false);
          return;
        }
        if (boardRef.current) {
          boardRef.current.tokenPrototypes = pieces;
        }
        setTokenPrototypeVersion((prev) => prev + 1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tokenShape?.id, tokenShape?.source, keyForEffect]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      setGraphicsError(null);
    } catch {
      setGraphicsError('The 3D board could not start. Enable WebGL, then try again.');
      return;
    }
    renderer.shadowMap.enabled = true;
    applyRendererSRGB(renderer);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.top = '0';
    renderer.domElement.style.left = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.zIndex = '0';
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#030712');

    const handlers = disposeHandlers.current;
    handlers.length = 0;
    const onContextLost = (event) => {
      event.preventDefault();
      renderer.setAnimationLoop(null);
      setGraphicsError('The 3D view was interrupted. Restore it to continue your match.');
    };
    const onContextRestored = () => setGraphicsRevision((revision) => revision + 1);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);
    handlers.push(() => {
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
    });

    diceStateRef.current = { currentId: null, initialized: false };
    const arena = buildArena(
      scene,
      renderer,
      mount,
      cameraRef,
      handlers,
      appearanceMemo,
      activePlayerCount,
      show => {
        const index = currentTurnRef.current;
        const player = playersRef.current[index];
        if (!player) return;
        const event = diceEventRef.current;
        const elapsed = event ? performance.now() - event.startedAt : Infinity;
        if (event?.phase === 'end' && elapsed < SNAKE_DICE_READ_MS) {
          show('TURN', (player.seatIndex ?? index) + 1, 'ROLL', event.values?.[0], 1);
        } else if (event?.phase === 'pass' && elapsed < SNAKE_DICE_PASS_MS) {
          show('PASS', event.seatIndex + 1, 'TO', event.toSeat + 1, 1);
        } else show('TURN', (player.seatIndex ?? index) + 1, 'TILE', Number(player.position) || 0, 0);
      },
      () => {
        const active = boardRef.current;
        return active?.boardTokensGroup?.children.find(token => token.userData.isSliding)
          ?? active?.diceSet?.[0];
      },
      {
        canSwap:()=>opponentGate.current.allowed&&opponentGate.current.idle,
        onStatus:(status)=>opponentGate.current.status?.(status)
      }
    );
    const board = (collector ? buildCollectorSnakeBoard : buildSnakeBoard)(
      arena.boardGroup,
      arena.boardLookTarget,
      renderer,
      handlers,
      arena.updateCameraTarget,
      appearanceMemo
    );
    boardRef.current = {
      ...board,
      scene,
      boardLookTarget: arena.boardLookTarget,
      controls: arena.controls,
      seatAnchors: arena.seatAnchors ?? [],
      seatedActors: arena.seatedActors,
      detailedOpponent: arena.detailedOpponent,
      venue: arena.venue,
      getSeatHuman: index => arena.seatedActors.get(index)?.interaction,
      startCameraState: arena.startCameraState ?? null,
      get tableInfo() { return arena.tableInfo ?? null; }
    };
    fixedSeatCameraPositionRef.current = arena.startCameraState?.position?.clone?.() ?? null;
    boardRef.current.cameraHomeTarget = arena.boardLookTarget.clone();
    boardRef.current.cameraDirector = createSnakeCameraDirector(cameraRef.current, arena.controls.target);
    boardRef.current.startCameraShot = (shot) => {
      if (cameraViewModeRef.current === '2d' || manualCameraActiveRef.current) return;
      const activeBoard = boardRef.current;
      const started = activeBoard?.cameraDirector.start(
        shot, performance.now(), fixedSeatCameraPositionRef.current, activeBoard.cameraHomeTarget
      );
      if (started) headLookRef.current = { yaw: 0, pitch: 0 };
    };
    const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const tryHandleBoardTap = (event) => {
      const board = boardRef.current;
      const camera = cameraRef.current;
      const diceSet = Array.isArray(board?.diceSet) ? board.diceSet : [];
      if (!board || !camera || !diceSet.length) return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(diceSet, true);
      if (hits.length) {
        setInspected(null);
        diceTapCallbackRef.current?.();
        return;
      }
      // Hit-test the visible treads in both camera modes. Decorations and
      // pawns shouldn't intercept an attempt to inspect the square below.
      const tile = raycaster.intersectObjects([...board.tileMeshes.values()], false)[0]?.object;
      const index = tile?.userData.index ?? null;
      setInspected(previous => previous === index ? null : index);
    };
    const gestures = bindDiceBoardGestures(renderer.domElement, {
      overhead: () => cameraViewModeRef.current === '2d',
      tapContext: () => currentTurnRef.current,
      tap: tryHandleBoardTap,
      look(dx, dy) {
        if (!manualCameraActiveRef.current) boardRef.current?.cameraDirector?.cancel();
        manualCameraActiveRef.current = true;
        updateSeatedPlayerLook(headLookRef.current, dx, dy);
      },
      endLook() { manualCameraActiveRef.current = false; },
      zoom(scale) { zoomDiceBoard(cameraRef.current, arena.controls, scale); }
    });
    boardRef.current.cancelGesture = gestures.cancel;
    handlers.push(gestures.dispose);

    railTextureRef.current?.dispose?.();
    snakeTextureRef.current?.dispose?.();
    railTextureRef.current = (collector ? makeCollectorRailTexture : makeRailTexture)(appearanceMemo.rail);
    const collectorSnakeTheme = appearanceMemo.snakeSkin?.id === 'emeraldScales' ? {...appearanceMemo.snakeSkin,base:'#4a6452',diamond:'#849984',head:'#536c55',tail:'#5b755f'} : appearanceMemo.snakeSkin;
    snakeTextureRef.current = collector ? makeCollectorSnakeTexture(collectorSnakeTheme) : makeSnakeTexture(appearanceMemo.snakeSkin);

    fitRef.current = arena.fit;
    arena.fit();

    frameClockRef.current.reset();

    renderer.setAnimationLoop((time) => {
      const now = typeof time === 'number' ? time : performance.now();
      const deltaSeconds = frameClockRef.current.next(now, frameRateRef.current);
      if (deltaSeconds === null) return;
      const activeBoard = boardRef.current;
      const seat = playersRef.current[currentTurnRef.current]?.seatIndex ?? currentTurnRef.current ?? 0;
      // New table, restored game or a roster update with no preceding roll.
      // Never take ownership away from an active throw or pass.
      if (activeBoard && diceStateRef.current.currentId == null &&
          diceStateRef.current.lastSeatIndex !== seat && !animationsRef.current.some(a => a?.type === 'dicePass')) {
        const layout = computeDiceThrowLayout(activeBoard, seat, 1);
        if (layout.basePositions[0]) {
          activeBoard.diceSet[0].position.copy(layout.basePositions[0]);
          diceStateRef.current.initialized = true;
          diceStateRef.current.lastSeatIndex = seat;
        }
      }
      const active = animationsRef.current;
      for (let i = active.length - 1; i >= 0; i -= 1) {
        const anim = active[i];
        if (!anim || typeof anim.update !== 'function') {
          active.splice(i, 1);
          continue;
        }
        try {
          const done = anim.update(now);
          if (done) active.splice(i, 1);
        } catch (error) {
          console.warn('Snake animation error', error);
          anim.dispose?.();
          active.splice(i, 1);
        }
      }
      const board = boardRef.current;
      let hasDiceCenter = false;
      if (board?.diceSet?.length) {
        DICE_CENTER_VECTOR.set(0, 0, 0);
        let visibleCount = 0;
        board.diceSet.forEach((die) => {
          if (!die.visible) return;
          die.getWorldPosition(TEMP_SEAT_VECTOR);
          DICE_CENTER_VECTOR.add(TEMP_SEAT_VECTOR);
          visibleCount += 1;
        });
        if (visibleCount > 0) {
          DICE_CENTER_VECTOR.multiplyScalar(1 / visibleCount);
          hasDiceCenter = true;
          const { accent, fill, target } = board.diceLights || {};
          if (target) target.position.copy(DICE_CENTER_VECTOR);
          if (accent?.userData?.offset) {
            accent.position.copy(DICE_CENTER_VECTOR).add(accent.userData.offset);
          }
          if (fill?.userData?.offset) {
            fill.position.copy(DICE_CENTER_VECTOR).add(fill.userData.offset);
          }
        }
      }
      const eyeView = cameraViewModeRef.current !== '2d';
      const camera = cameraRef.current;
      if (board) board.cameraHomeTarget.copy(arena.boardLookTarget);
      const localActor = board?.seatedActors.get(0);
      if (camera && localActor?.rig.head && localActor.headScale) {
        const { head } = localActor.rig;
        if (eyeView) {
          board.seatedViewAspect = camera.aspect;
          board.seatedViewTargetY = board.cameraHomeTarget.y;
          board.seatedViewFov = fitSnakeSeatedView(head, board, board.cameraHomeTarget,
            camera.aspect, fixedSeatCameraPositionRef.current);
        }
        const fov = eyeView ? board.seatedViewFov : CAM.fov;
        if (fov && camera.fov !== fov) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        // Ludo's eye view keeps hands visible and hides the local head.
        head.scale.copy(localActor.headScale).multiplyScalar(eyeView && !board.cameraDirector?.isCinematic() ? 0.001 : 1);
      }
      const followingAction = eyeView && board?.cameraDirector?.update(
        now, fixedSeatCameraPositionRef.current, board.cameraHomeTarget, motionPreference?.matches
      );
      if (!eyeView) arena.controls?.update?.();
      if (camera) {
        if (cameraViewModeRef.current !== '2d' && fixedSeatCameraPositionRef.current && !followingAction) {
          camera.position.copy(fixedSeatCameraPositionRef.current);
        }
        if (board?.potGroup) {
          board.potGroup.rotation.y += deltaSeconds * COIN_SPIN_SPEED;
        }
        if (cameraViewModeRef.current !== '2d' && !followingAction) {
          const look = headLookRef.current;
          if (!manualCameraActiveRef.current) {
            look.yaw = recenterDiceBoardYaw(look.yaw, deltaSeconds);
          }
          const baseTarget = board?.cameraHomeTarget || arena.boardLookTarget;
          if (baseTarget) {
            const forward = baseTarget.clone().sub(camera.position);
            const focusDistance = forward.length();
            const lookTarget = baseTarget.clone();
            if (focusDistance > 1e-6) {
              const horizontalDistance = Math.max(Math.hypot(forward.x, forward.z), 0.001);
              const right = new THREE.Vector3(-forward.z, 0, forward.x).normalize();
              lookTarget.addScaledVector(right, Math.tan(look.yaw) * horizontalDistance);
              lookTarget.y += Math.tan(look.pitch) * focusDistance;
              camera.lookAt(lookTarget);
            }
          }
        }
        camera.updateMatrixWorld(true);
        if (board?.seatAnchors?.length && seatCallbackRef.current) {
          const positions = board.seatAnchors.map((anchor, index) => {
            const rig = board.seatedActors.get(index)?.rig;
            (rig?.chest || rig?.head || anchor).getWorldPosition(TEMP_SEAT_VECTOR);
            TEMP_NDC_VECTOR.copy(TEMP_SEAT_VECTOR).project(camera);
            const x = clamp((TEMP_NDC_VECTOR.x * 0.5 + 0.5) * 100, -25, 125);
            const y = clamp((0.5 - TEMP_NDC_VECTOR.y * 0.5) * 100, -25, 125);
            const depth = camera.position.distanceTo(TEMP_SEAT_VECTOR);
            return { index, x, y, depth };
          });
          const prev = lastSeatPositionsRef.current;
          let changed = positions.length !== prev.length;
          if (!changed) {
            for (let i = 0; i < positions.length; i += 1) {
              const current = positions[i];
              const before = prev[i];
              if (
                !before ||
                Math.abs(before.x - current.x) > 0.2 ||
                Math.abs(before.y - current.y) > 0.2 ||
                Math.abs((before.depth ?? 0) - current.depth) > 0.02
              ) {
                changed = true;
                break;
              }
            }
          }
          if (changed) {
            const clones = positions.map((p) => ({ ...p }));
            lastSeatPositionsRef.current = clones;
            seatCallbackRef.current?.(clones);
          }
        }
        if (diceAnchorCallbackRef.current) {
          if (hasDiceCenter) {
            TEMP_NDC_VECTOR.copy(DICE_CENTER_VECTOR).project(camera);
            const x = clamp((TEMP_NDC_VECTOR.x * 0.5 + 0.5) * 100, -25, 125);
            const y = clamp((0.5 - TEMP_NDC_VECTOR.y * 0.5) * 100, -25, 125);
            const depth = camera.position.distanceTo(DICE_CENTER_VECTOR);
            const anchor = { x, y, depth };
            const prevAnchor = lastDiceAnchorRef.current;
            if (
              !prevAnchor ||
              Math.abs(prevAnchor.x - anchor.x) > 0.2 ||
              Math.abs(prevAnchor.y - anchor.y) > 0.2 ||
              Math.abs((prevAnchor.depth ?? 0) - depth) > 0.02
            ) {
              lastDiceAnchorRef.current = anchor;
              diceAnchorCallbackRef.current(anchor);
            }
          } else if (lastDiceAnchorRef.current) {
            lastDiceAnchorRef.current = null;
            diceAnchorCallbackRef.current(null);
          }
        }
        renderer.render(scene, camera);
      }
    });

    const resizeObserver = new ResizeObserver(() => arena.fit());
    resizeObserver.observe(mount);

    return () => {
      resizeObserver.disconnect();
      renderer.setAnimationLoop(null);
      handlers.forEach((fn) => fn());
      lastSeatPositionsRef.current = [];
      seatCallbackRef.current?.([]);
      lastDiceAnchorRef.current = null;
      diceAnchorCallbackRef.current?.(null);
      animationsRef.current.forEach(animation => animation?.dispose?.());
      animationsRef.current.length = 0;
      boardRef.current?.cameraDirector?.cancel();
      boardRef.current = null;
      fixedSeatCameraPositionRef.current = null;
      cameraRestoreRef.current = null;
      headLookRef.current = { yaw: 0, pitch: 0 };
      manualCameraActiveRef.current = false;
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
      railTextureRef.current?.dispose?.();
      railTextureRef.current = null;
      snakeTextureRef.current?.dispose?.();
      snakeTextureRef.current = null;
      renderer.dispose();
      rendererRef.current = null;
      scene.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose?.();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
          else obj.material?.dispose?.();
        }
      });
      frameClockRef.current.reset();
    };
  }, [keyForEffect, activePlayerCount]);
  useEffect(() => {
    if(!opponentAppearanceAllowed) boardRef.current?.detailedOpponent?.restore({force:true});
    else if (opponentAppearanceIdle) boardRef.current?.detailedOpponent?.commit();
  }, [opponentAppearanceAllowed, opponentAppearanceIdle]);
  useEffect(() => {
    if(!opponentAppearanceCommand || lastOpponentCommand.current===opponentAppearanceCommand) return;
    lastOpponentCommand.current=opponentAppearanceCommand;
    const api=boardRef.current?.detailedOpponent;
    if(opponentAppearanceCommand.action==='restore') api?.restore();
    else if(opponentAppearanceCommand.action==='select'&&opponentGate.current.allowed&&opponentGate.current.idle) void api?.select();
  }, [opponentAppearanceCommand]);

  useEffect(() => {
    const board = boardRef.current;
    const camera = cameraRef.current;
    const controls = board?.controls;
    const boardLookTarget = board?.boardLookTarget;
    if (!board || !camera || !controls || !boardLookTarget) return;

    board.cancelGesture();
    board.cameraDirector?.cancel();
    headLookRef.current = { yaw: 0, pitch: 0 };
    manualCameraActiveRef.current = false;
    if (cameraViewMode === '2d') {
      if (!cameraRestoreRef.current) {
        cameraRestoreRef.current = {
          position: camera.position.clone(),
          target: controls.target.clone(),
          enableRotate: controls.enableRotate,
          enableZoom: controls.enableZoom,
          minPolarAngle: controls.minPolarAngle,
          maxPolarAngle: controls.maxPolarAngle,
          minAzimuthAngle: controls.minAzimuthAngle,
          maxAzimuthAngle: controls.maxAzimuthAngle,
          minDistance: controls.minDistance,
          maxDistance: controls.maxDistance,
          touches: { ...controls.touches },
          mouseButtons: { ...controls.mouseButtons }
        };
      }
      const topDownTarget = boardLookTarget.clone();
      topDownTarget.y = board?.tableInfo?.surfaceY ?? boardLookTarget.y;
      const topDownDistance = getSnakeOverheadDistance(camera.aspect);
      const topDownPosition = topDownTarget.clone().add(new THREE.Vector3(0, topDownDistance, 0.0001));
      const clampedTopDownPosition = topDownPosition.clone().sub(topDownTarget);
      const spherical = new THREE.Spherical().setFromVector3(clampedTopDownPosition);
      spherical.radius = clamp(
        spherical.radius,
        CAMERA_BASE_RADIUS * CAMERA_TOPDOWN_MIN_RADIUS_FACTOR,
        CAMERA_BASE_RADIUS * CAMERA_TOPDOWN_MAX_RADIUS_FACTOR
      );
      spherical.phi = clamp(spherical.phi, CAMERA_TOPDOWN_MIN_POLAR, CAMERA_TOPDOWN_MAX_POLAR);
      camera.position.copy(topDownTarget).add(new THREE.Vector3().setFromSpherical(spherical));
      controls.target.copy(topDownTarget);
      controls.enableRotate = false;
      controls.enablePan = false;
      controls.enableZoom = false;
      controls.minPolarAngle = CAMERA_TOPDOWN_MIN_POLAR;
      controls.maxPolarAngle = CAMERA_TOPDOWN_MAX_POLAR;
      const lockedAzimuth = controls.getAzimuthalAngle();
      controls.minAzimuthAngle = lockedAzimuth;
      controls.maxAzimuthAngle = lockedAzimuth;
      controls.minDistance = CAMERA_BASE_RADIUS * CAMERA_TOPDOWN_MIN_RADIUS_FACTOR;
      controls.maxDistance = CAMERA_BASE_RADIUS * CAMERA_TOPDOWN_MAX_RADIUS_FACTOR;
      controls.touches = { ONE: THREE.TOUCH.NONE, TWO: THREE.TOUCH.NONE, THREE: THREE.TOUCH.NONE };
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.NONE,
        MIDDLE: THREE.MOUSE.NONE,
        RIGHT: THREE.MOUSE.NONE
      };
      controls.update();
      return;
    }

    if (cameraRestoreRef.current) {
      const restore = cameraRestoreRef.current;
      camera.position.copy(restore.position);
      controls.target.copy(restore.target);
      controls.enableRotate = restore.enableRotate;
      controls.enablePan = false;
      controls.enableZoom = false;
      controls.minPolarAngle = restore.minPolarAngle;
      controls.maxPolarAngle = restore.maxPolarAngle;
      controls.minAzimuthAngle = restore.minAzimuthAngle;
      controls.maxAzimuthAngle = restore.maxAzimuthAngle;
      controls.minDistance = restore.minDistance ?? CAM.minR;
      controls.maxDistance = restore.maxDistance ?? CAM.maxR;
      controls.touches = restore.touches || { ONE: THREE.TOUCH.NONE, TWO: THREE.TOUCH.NONE, THREE: THREE.TOUCH.NONE };
      controls.mouseButtons = restore.mouseButtons || {
        LEFT: THREE.MOUSE.NONE,
        MIDDLE: THREE.MOUSE.NONE,
        RIGHT: THREE.MOUSE.NONE
      };
      controls.update();
      cameraRestoreRef.current = null;
    }
    if (cameraViewMode !== '2d') {
      const target = board.cameraHomeTarget || boardLookTarget;
      const head = board.seatedActors?.get(0)?.rig?.head;
      if (fixedSeatCameraPositionRef.current) {
        fitSnakeSeatedView(head, board, target, camera.aspect, fixedSeatCameraPositionRef.current);
        camera.position.copy(fixedSeatCameraPositionRef.current);
      }
      camera.fov = SEATED_PLAYER_VIEW.fov;
      camera.updateProjectionMatrix();
      controls.target.copy(target);
      camera.lookAt(target);
      camera.updateMatrixWorld(true);
    }
  }, [cameraViewMode, cameraResetKey, keyForEffect, activePlayerCount]);

  useEffect(() => {
    const board = boardRef.current;
    if (board) (collector ? updateCollectorSnakeBoardLabels : updateSnakeBoardLabels)(board.labelGroup, guides);
  }, [guides, keyForEffect, activePlayerCount]);

  useEffect(() => {
    if (!boardRef.current) return;
    const board = boardRef.current;
    const colors = board.highlightColors || DEFAULT_HIGHLIGHT_COLORS;
    updateTilesHighlight(board.tileMeshes, highlight, trail, colors);
    if (offsetPopup) {
      const tile = board.tileMeshes.get(offsetPopup.cell);
      if (tile) {
        const color = offsetPopup.type === 'snake' ? colors.snake : colors.ladder;
        applyTileHighlight(tile, color);
      }
    }
    if (preview) {
      const tint = new THREE.Color(snakeGuideColors[preview.kind]);
      const from = board.tileMeshes.get(preview.from);
      const to = board.tileMeshes.get(preview.to);
      if (from) applyTileHighlight(from, tint, .68);
      if (to && to !== from) applyTileHighlight(to, tint, .44);
    }
    board.syncTreadHighlights();
  }, [highlight, trail, offsetPopup, preview, keyForEffect, activePlayerCount]);

  useEffect(() => {
    if (!boardRef.current) return;
    const board = boardRef.current;
    updateTokens(board.boardTokensGroup, board.reserveTokensGroup, players, board.indexToPosition, board.serpentineIndexToXZ, {
      rollingIndex,
      currentTurn,
      baseLevelTop: board.baseLevelTop,
      tokenTheme,
      tokenShape,
      tokenPrototypes: board.tokenPrototypes,
      seatAnchors: board.seatAnchors,
      boardRoot: board.root,
      tableInfo: board.tableInfo,
      physicalApex: collector
    });

  }, [
    players,
    rollingIndex,
    currentTurn,
    tokenType,
    keyForEffect,
    tokenTheme,
    tokenShape,
    tokenPrototypeVersion,
    activePlayerCount
  ]);

  useEffect(() => {
    if (!boardRef.current || !railTextureRef.current) return;
    (collector ? updateCollectorLadders : updateLadders)(
      boardRef.current.laddersGroup,
      ladders,
      snakes,
      boardRef.current.indexToPosition,
      boardRef.current.serpentineIndexToXZ,
      railTextureRef.current,
      {}, physicalPlan
    );
  }, [ladders, snakes, ladderOffsets, keyForEffect, activePlayerCount, physicalPlan]);

  useEffect(() => {
    if (!boardRef.current || !snakeTextureRef.current) return;
    (collector ? updateCollectorSnakes : updateSnakes)(
      boardRef.current.snakesGroup,
      snakes,
      ladders,
      boardRef.current.indexToPosition,
      boardRef.current.serpentineIndexToXZ,
      snakeTextureRef.current,
      collector && snakeTheme?.id === 'emeraldScales' ? {...snakeTheme,base:'#4a6452',diamond:'#849984',head:'#536c55',tail:'#5b755f'} : snakeTheme,
      physicalPlan
    );
  }, [snakes, ladders, snakeOffsets, keyForEffect, snakeTheme, activePlayerCount, physicalPlan]);

  useEffect(() => {
    if (!slide || !boardRef.current) return;
    const board = boardRef.current;
    const token =
      board.boardTokensGroup?.children?.find((child) => child.userData?.playerIndex === slide.playerIndex) ||
      board.reserveTokensGroup?.children?.find((child) => child.userData?.playerIndex === slide.playerIndex);
    if (!token) {
      onSlideComplete?.(slide.id, false);
      return;
    }
    if (token.userData.activeSlideId === slide.id) return;
    token.userData.activeSlideId = slide.id;
    if (token.parent !== board.boardTokensGroup) {
      board.boardTokensGroup.attach(token);
    }

    const pathMap =
      slide.type === 'ladder'
        ? board.laddersGroup?.userData?.paths
        : slide.type === 'snake' ? board.snakesGroup?.userData?.paths : null;
    const startBase = token.position.clone();
    const endBase = (board.indexToPosition.get(slide.to) || board.serpentineIndexToXZ(slide.to)).clone();
    startBase.y = startBase.y ?? token.parent?.position?.y ?? 0;
    endBase.y = endBase.y ?? token.parent?.position?.y ?? 0;
    let pathInfo = pathMap?.get(slide.from);
    if (!pathInfo) {
      const fallbackCurve = new THREE.LineCurve3(startBase.clone(), endBase.clone());
      pathInfo = { curve: fallbackCurve, start: startBase.clone(), end: endBase.clone() };
    }
    const curve = pathInfo.curve;
    token.userData.isSliding = true;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const requestedDuration = Number.isFinite(slide.duration) ? slide.duration : 1100;
    // Entry travels from the seat rail; give the camera and player time to follow it.
    const duration = reducedMotion ? 120 : slide.from < 1 ? Math.max(700, requestedDuration) : requestedDuration;
    const isStep = !['snake', 'ladder'].includes(slide.type);
    const originalScale = token.scale.clone();
    const startTime = performance.now();
    const cameraShotId = `slide:${slide.id}`;
    const tokenWorld = new THREE.Vector3();
    const goalWorld = new THREE.Vector3();
    const cameraRadius = TOKEN_HEIGHT * BOARD_SCALE * 1.2;
    board.startCameraShot?.({
      id: cameraShotId, priority: 2,
      points: () => {
        token.getWorldPosition(tokenWorld);
        goalWorld.copy(endBase);
        board.boardTokensGroup.localToWorld(goalWorld);
        tokenWorld.y += cameraRadius * 0.4;
        goalWorld.y += cameraRadius * 0.4;
        return [tokenWorld, goalWorld];
      },
      overview: () => [startBase, ...curve.getPoints(16), endBase].map(point =>
        board.boardTokensGroup.localToWorld(point.clone()).add(new THREE.Vector3(0, cameraRadius, 0)))
    });
    animationsRef.current.push({
      update: (now) => {
        const t = clamp((now - startTime) / duration, 0, 1);
        sampleSnakePawn(token.position, startBase, endBase, curve, slide.type, t, TOKEN_HEIGHT, reducedMotion, collector);
        if (isStep && !reducedMotion && !collector) {
          const hop = Math.sin(Math.PI * t);
          token.scale.set(originalScale.x * (1 - hop * 0.055), originalScale.y * (1 + hop * 0.09), originalScale.z * (1 - hop * 0.055));
        }
        if (t >= 1) {
          token.userData.isSliding = false;
          token.scale.copy(originalScale);
          token.position.copy(endBase);
          board.cameraDirector?.finish(cameraShotId, now, 900);
          const finished = slide.to === TOTAL_BOARD_TILES;
          if (slide.type === 'ladder' || finished) board.venue.cheer();
          if (finished) victoryCheerRef.current?.();
          onSlideComplete?.(slide.id, true);
          return true;
        }
        return false;
      }
    });
  }, [slide, onSlideComplete, keyForEffect, activePlayerCount]);

  useEffect(() => {
    if (!diceEvent || !boardRef.current) return;
    const board = boardRef.current;
    const diceSet = board.diceSet || [];
    if (!diceSet.length) return;
    // Seat anchors and the countdown update React during a throw. Consume each
    // event once per board so those renders cannot restart the dice mid-air.
    const eventKey = `${diceEvent.id}:${diceEvent.phase}`;
    if (board.lastDiceEventKey === eventKey) return;
    board.lastDiceEventKey = eventKey;
    const diceBaseY = board.diceBaseY ?? 0;
    const diceAnchorZ = board.diceAnchorZ ?? 0;
    if (diceEvent.phase === 'pass') {
      const die = diceSet[0];
      const target = computeDiceThrowLayout(board, diceEvent.toSeat, 1).basePositions[0];
      if (!target) return;
      removeAnimationsByType(animationsRef.current, 'diceRoll');
      removeAnimationsByType(animationsRef.current, 'diceSettle');
      removeAnimationsByType(animationsRef.current, 'dicePass');
      // Restoring mid-pass uses the same original lane and the same clock.
      const from = computeDiceThrowLayout(board, diceEvent.seatIndex, 1).bouncePoints[0];
      if (from) die.position.copy(from);
      if (diceEvent.values?.[0]) die.userData.setValue?.(diceEvent.values[0]);
      const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const startedAt = diceEvent.startedAt ?? performance.now();
      animationsRef.current.push(createSnakeDicePass(die, target, startedAt, reduced));
      // Keep the same eye point and lens. Look toward the receiving lane
      // instead of holding on the previous seat during a side-to-side pass.
      if (!reduced && startedAt + SNAKE_DICE_PASS_MS > performance.now()) {
        const destination = die.parent.localToWorld(target.clone());
        board.startCameraShot?.({
          id: `pass:${diceEvent.id}`, priority: 1, ludoFraming: true,
          until: startedAt + SNAKE_DICE_PASS_MS + 220,
          points: () => [board.cameraHomeTarget.clone().lerp(destination, .6)]
        });
      }
      diceStateRef.current = { initialized: true, currentId: null, lastSeatIndex: diceEvent.toSeat };
    } else if (diceEvent.phase === 'start') {
      if (diceStateRef.current.currentId === diceEvent.id) return;
      removeAnimationsByType(animationsRef.current, 'diceRoll');
      removeAnimationsByType(animationsRef.current, 'diceSettle');
      const count = Math.max(1, Math.min(diceEvent.count ?? diceSet.length, diceSet.length));
      const prevState = diceStateRef.current || {};
      const rawSeatIndex = Number.isInteger(diceEvent.seatIndex)
        ? diceEvent.seatIndex
        : Number.isInteger(diceEvent.playerIndex)
        ? diceEvent.playerIndex
        : Number.isInteger(prevState.seatIndex)
        ? prevState.seatIndex
        : Number.isInteger(prevState.lastSeatIndex)
        ? prevState.lastSeatIndex
        : 0;
      const seatCount = Array.isArray(board.seatAnchors) ? board.seatAnchors.length : 0;
      const seatIndex = seatCount > 0 ? Math.max(0, Math.min(seatCount - 1, rawSeatIndex)) : Math.max(0, rawSeatIndex);
      removeAnimationsByType(animationsRef.current, 'dicePass');
      const layout = computeDiceThrowLayout(board, seatIndex, count);
      if (!prevState.initialized || prevState.lastSeatIndex !== seatIndex) {
        diceSet.slice(0, count).forEach((die, index) => {
          if (layout.basePositions[index]) die.position.copy(layout.basePositions[index]);
        });
      }
      const spacing = DICE_SIZE * 1.35;
      const centerOffset = (count - 1) / 2;
      const basePositions = [];
      const startPositions = [];
      let visibleIndex = 0;
      diceSet.forEach((die, index) => {
        const visible = index < count;
        die.visible = visible;
        if (!visible) return;
        const fallbackBase = new THREE.Vector3((index - centerOffset) * spacing, diceBaseY, diceAnchorZ);
        const base = layout.bouncePoints?.[visibleIndex] ?? fallbackBase;
        // Keep the real resting transform; the hand reaches this die before lifting it.
        basePositions.push(base.clone());
        startPositions.push(die.position.clone());
        visibleIndex += 1;
      });
      diceStateRef.current = {
        initialized: true,
        currentId: diceEvent.id,
        basePositions: basePositions.map((vec) => vec.clone()),
        baseY: diceBaseY,
        count,
        seatIndex,
        lastSeatIndex: seatIndex
      };
      const active = diceSet.filter((_, idx) => idx < count);
      if (active.length) {
        const startedAt = diceEvent.startedAt ?? performance.now();
        board.startCameraShot?.({
          id: `dice:${diceEvent.id}`, priority: 1, ludoFraming: true,
          until: startedAt + LUDO_DICE_PRESENTATION_MS + LUDO_CAMERA_PRESENTATION.diceResultHoldMs,
          points: () => {
            const seat = board.seatAnchors?.[seatIndex]?.getWorldPosition(new THREE.Vector3());
            return [seat ? resolveLudoDiceCameraTarget(board.cameraHomeTarget, seat, seatIndex,
              board.tableInfo?.surfaceY ?? TABLE_HEIGHT, CAMERA_TARGET_LIFT) : board.cameraHomeTarget.clone()];
          },
          overview: () => active.flatMap((die, index) => [startPositions[index], basePositions[index]].map(point =>
            die.parent.localToWorld(point.clone()).add(new THREE.Vector3(0, DICE_BOUNCE_HEIGHT, 0))))
        });

        const rollAnimation = createDiceRollAnimation(active, {
          startedAt, basePositions,
          values: diceEvent.values || [],
          rollId: diceEvent.id,
          actor: board.seatedActors.get(seatIndex),
          visibility: createSnakeDiceVisibility(cameraRef.current, active, [])
        });
        if (rollAnimation) animationsRef.current.push(rollAnimation);
      }
    } else if (diceEvent.phase === 'end') {
      // A graphics recovery or appearance change during the reading hold
      // rebuilds the board without a start event. Restore the shown value.
      if (!diceStateRef.current.initialized && diceEvent.values?.length) {
        const landing = computeDiceThrowLayout(board, diceEvent.seatIndex, 1).bouncePoints[0];
        if (landing) {
          diceSet[0].position.copy(landing);
          diceSet[0].userData.setValue?.(diceEvent.values[0]);
          diceStateRef.current = { initialized: true, currentId: null, lastSeatIndex: diceEvent.seatIndex };
        }
      }
      if (diceStateRef.current.currentId !== diceEvent.id) return;
      const values = diceEvent.values || [];
      const active = diceSet.filter((die) => die.visible);
      if (active.length) {
        const activeRoll = animationsRef.current.find(
          (animation) => animation?.type === 'diceRoll' && animation?.rollId === diceEvent.id
        );
        activeRoll?.setTargetValues?.(values);
        const startStates = active.map((die) => ({
          position: die.position.clone(),
          quaternion: die.quaternion.clone()
        }));
        active.forEach((die, index) => {
          const value = values[index] ?? values[values.length - 1] ?? 1;
          die.userData.setValue?.(value, { immediate: false });
        });
        const storedBases = diceStateRef.current.basePositions || [];
        const basePositions =
          storedBases.length >= active.length
            ? storedBases.slice(0, active.length).map((vec) => vec.clone())
            : active.map((die) => die.position.clone());
        // If the result arrived before landing, the active roll now owns the
        // authoritative final face. Starting a settle animation here would
        // fight it and visually freeze the die in mid-air.
        if (!activeRoll && active.some((die, i) => die.quaternion.angleTo(getDiceOrientationQuaternion(values[i] ?? values[0] ?? 1)) > 0.001)) {
          const settleAnimation = createDiceSettleAnimation(active, {
            basePositions,
            baseY: active[0].position.y,
            startStates
          });
          if (settleAnimation) animationsRef.current.push(settleAnimation);
        }

      }
      const lastSeatIndex = diceStateRef.current.lastSeatIndex;
      diceStateRef.current = {
        initialized: true,
        currentId: null,
        basePositions: [],
        baseY: diceBaseY,
        count: 0,
        lastSeatIndex
      };
    }
  }, [diceEvent, keyForEffect, activePlayerCount, currentTurn, players]);

  useEffect(() => {
    const handle = () => fitRef.current();
    window.addEventListener('resize', handle);
    return () => window.removeEventListener('resize', handle);
  }, []);

  return (
    <div className="relative w-full h-full" data-snake-board-root>
      <div ref={mountRef} className="w-full h-full" />
      {preview && !graphicsError && (
        <div className="snake-tile-guide" role="status" style={{ '--cue-color': snakeGuideColors[preview.kind] }}>
          <span>
            {preview.kind === 'ladder' ? 'Ladder' : preview.kind === 'snake' ? 'Snake'
              : preview.kind === 'finish' ? 'Finish' : preview.kind === 'bonus' ? 'Bonus' : 'Tile'}
          </span>
          <strong>{preview.from}{preview.to !== preview.from && ` → ${preview.to}`}</strong>
          {preview.bonus && <small>Extra roll</small>}
          {previewPlayers.length > 0 && <small>{previewPlayers.join(', ')}</small>}
        </div>
      )}
      {graphicsError && (
        <div role="alert" className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-slate-950/95 p-6 text-center text-white">
          <p>{graphicsError}</p>
          <button type="button" className="min-h-12 rounded-xl bg-amber-300 px-6 py-3 font-semibold text-slate-950"
            onClick={() => setGraphicsRevision((revision) => revision + 1)}>Restore 3D view</button>
        </div>
      )}
      {celebrate && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center text-6xl animate-pulse">
          🎉
        </div>
      )}
      {pot != null && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-slate-900/70 text-slate-100 text-xs px-3 py-2 rounded-xl">
          Pot: {pot}
        </div>
      )}
    </div>
  );
}

// Standalone reviews and geometry tests use the same board and pieces as gameplay.
export {
  makeDice as createSnakeDie, getDiceOrientationQuaternion, attachSnakeSeatActor, fitSnakeSeatedView,
  createDiceRollAnimation as createSnakeDiceRollAnimation,
  buildArena as createSnakeArena, buildSnakeBoard as createSnakeBoardScene,
  buildCollectorSnakeBoard as createCollectorSnakeBoardScene,
  updateTokens as updateSnakeBoardTokens,
  updateSeatWeaponDisplays as updateSnakeSeatWeapons,
  updateLadders as updateSnakeBoardLadders,
  updateSnakes as updateSnakeBoardSnakes
};
// Shared review data from the production portrait camera configuration.
export function getSnakePortraitCameraState() {
  const target = new THREE.Vector3(0, TABLE_HEIGHT + BOARD_FOCUS_RISE, CAMERA_LOOK_TARGET_FORWARD_BIAS);
  const chairRadius = AI_CHAIR_RADIUS;
  const z = chairRadius + PORTRAIT_CAMERA_TUNING.backOffset - PORTRAIT_CAMERA_TUNING.forwardOffset;
  const y = TABLE_HEIGHT + PORTRAIT_CAMERA_TUNING.heightOffset + CAMERA_EXTRA_LIFT;
  const polar = clamp(Math.atan2(z, y - target.y), CAM.phiMin, CAM.phiMax);
  const span = Math.max(SEATING_TABLE_RADIUS * 2.6, RAW_BOARD_SIZE * BOARD_SCALE * 1.6);
  const radius = clamp(Math.max(span / (2 * Math.tan(THREE.MathUtils.degToRad(CAM.fov) / 2)), CAM.maxR * PORTRAIT_INITIAL_CAMERA_DISTANCE_FACTOR), CAM.minR, CAM.maxR);
  return { position: target.clone().add(new THREE.Vector3(0, Math.cos(polar) * radius, Math.sin(polar) * radius)), target, fov: CAM.fov };
}
export const SNAKE_SCENE_DIMENSIONS = Object.freeze({
  humanHeight: SEATED_HUMAN_TARGET_HEIGHT, humanScale: SEATED_HUMAN_VISUAL_SCALE_MULTIPLIER,
  humanSeatOffset: SEATED_HUMAN_SEAT_Z_OFFSET,
  unitsPerMetre: UNITS_PER_METRE, floorY: FLOOR_Y, boardFootRise: BOARD_FOOT_RISE, boardFocusRise: BOARD_FOCUS_RISE,
  boardScale: BOARD_SCALE, footprintScale: BOARD_FOOTPRINT_SCALE,
  tileSize: TILE_SIZE, tokenHeight: TOKEN_HEIGHT, diceSize: DICE_SIZE,
  tableHeight: TABLE_HEIGHT, tableRadius: TABLE_RADIUS, tableVisualScale: TABLE_VISUAL_SCALE, topThicknessScale: TABLE_TOP_THICKNESS_SCALE,
  chairRadius: AI_CHAIR_RADIUS,
  bottomChairExtra: SELF_BOTTOM_CHAIR_EXTRA_PUSHBACK, seatClearance: SELF_BOTTOM_CHAIR_EXTRA_PUSHBACK, chairBaseHeight: CHAIR_BASE_HEIGHT,
  seatHeight: 0, chairDepth: SEAT_DEPTH, avatarAnchorHeight: AVATAR_ANCHOR_HEIGHT
});

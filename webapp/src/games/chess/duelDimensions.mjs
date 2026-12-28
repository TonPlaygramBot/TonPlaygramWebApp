import { duelTableFit } from './duelTableFit.js';

// Keep the Chess scene in its authored units. Other duel rooms use the
// measured floor-to-felt height to convert the same furniture to metres.
export const MODEL_SCALE = 0.55;
export const STOOL_SCALE = 1.5 * 1.05;
export const BOARD = { N: 8, tile: 4.2, rim: 3, baseH: 0.8 };
export const LAYOUT_SCALE_FACTOR = 0.7225;
export const TABLE_LAYOUT_SCALE_FACTOR = 0.84; // Slightly enlarge the board/chair footprint so board + pieces read bigger in portrait.
export const RAW_BOARD_SIZE = BOARD.N * BOARD.tile + BOARD.rim * 2;
export const BOARD_SCALE = 0.0359 * LAYOUT_SCALE_FACTOR * TABLE_LAYOUT_SCALE_FACTOR * 0.77;
export const BOARD_MODEL_SPAN_BIAS = 1.18;
const TABLE_SIZE_FACTOR = 0.8 * LAYOUT_SCALE_FACTOR * TABLE_LAYOUT_SCALE_FACTOR;
export const CHAIR_SIZE_FACTOR = 0.8 * LAYOUT_SCALE_FACTOR * TABLE_LAYOUT_SCALE_FACTOR;
export const TABLE_RADIUS = 2.74 * MODEL_SCALE * TABLE_SIZE_FACTOR;
export const SEAT_THICKNESS = 0.09 * MODEL_SCALE * STOOL_SCALE * CHAIR_SIZE_FACTOR;
const BASE_TABLE_HEIGHT = 1.08 * MODEL_SCALE;
const CHAIR_BASE_HEIGHT = BASE_TABLE_HEIGHT - SEAT_THICKNESS * 0.85;
const STOOL_HEIGHT = CHAIR_BASE_HEIGHT + SEAT_THICKNESS;
export const TABLE_HEIGHT = STOOL_HEIGHT + 0.05 * MODEL_SCALE;

const { unit } = duelTableFit(TABLE_HEIGHT);
export const DUEL_METRES = Object.freeze({
  tableRadius: TABLE_RADIUS / unit,
  caseWidth: (RAW_BOARD_SIZE * BOARD_SCALE * BOARD_MODEL_SPAN_BIAS) / unit
});

export const ROYALE_FOOT_MOTION: Readonly<Record<string, number>>;
export const MOTOR: Readonly<Record<string, number>>;
export function jumpBlockedReason(body: Pick<import('./StreetSimulation.mjs').BodyState, 'crouched' | 'grounded' | 'groundAt' | 'vy'>, now: number, floorGap: number): '' | 'Stand before jumping' | 'In the air';
export function createBody(
  yaw?: number
): import('./StreetSimulation.mjs').BodyState;
export function cancelActions(
  p: import('../shared/engine.mjs').Player,
  b: import('./StreetSimulation.mjs').BodyState
): void;
export function stepMotor(
  state: Pick<import('../shared/engine.mjs').State, 'mode' | 'elapsed'>,
  player: import('../shared/engine.mjs').Player,
  body: import('./StreetSimulation.mjs').BodyState,
  intent: Pick<import('./StreetSimulation.mjs').StreetIntent, 'yaw' | 'pitch' | 'x' | 'y' | 'fast'> & {fire?:boolean},
  dt: number,
  world: Pick<import('./spatialCore.mjs').StreetWorld, 'move' | 'surface' | 'clearance'>,
  emit: (event: string) => void,
  damage: (amount: number) => void,
  lawnSaturation?: number
): void;

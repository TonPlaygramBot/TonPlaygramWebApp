export interface Input {
  useItem?: boolean;
  shootBack?: boolean;
  aiRecovery?:{x:number;z:number;yaw:number;index:number;lane?:number}|null;
  aiEvading?: boolean;
  aiLane?: number;
  aiPassLane?: number;
  aiPassUntil?: number;
  aiStuckTime?: number;
  steer: number;
  throttle?: boolean;
  brake: boolean;
  reverse?: boolean;
  recover?: boolean;
  drift: boolean;
  boost: boolean;
  shield: boolean;
  fire: boolean;
}
export interface Racer {
  rush?:import('./rocketRush.mjs').RushState;
  itemImpact?:import('./raceItems.mjs').ItemContact;
  itemDeflect?:import('./raceItems.mjs').ItemContact;
  raceItem?:import('./raceItems.mjs').RaceItemKind|null;
  tireHazard?:import('./raceItems.mjs').RaceTireHazard|null;
  tireDamage?:number;
  itemRocket?:import('./raceItems.mjs').RaceItemRocket|null;
  itemCooldowns?:Record<number,number>;
  itemShield?:number;
  itemUseHeld?:boolean;
  itemEvent?:number;
  itemEventKind?:string;
  itemHitImmunity?:number;
  telemetry?:import('./raceTelemetry.mjs').RaceTelemetry;
  powertrain?:import('./raceTelemetry.mjs').Powertrain;
  waterRecovery?:number;
  impactMaterial?:'kart'|'concrete'|'tree'|'metal'|'wood'|'water';
  brakeHold?:number;
  reversing?:boolean;
  airborne?:boolean;
  groundY?:number;
  jumpY?:number;
  jumpHeight?:number;
  jumpVelocity?:number;
  jumpPitch?:number;
  jumpCooldown?:number;
  bumpJumpCooldown?:number;
  landingImpact?:number;
  roamRecovery?:{x:number;z:number;yaw:number};
  id: string;
  name: string;
  slot: number;
  ai: boolean;
  color: string;
  x: number;
  z: number;
  yaw: number;
  velocityYaw: number;
  speed: number;
  boosting?: boolean;
  collisionSpin?: number;
  bumpImpact?: number;
  aiLane?: number;
  aiPassLane?: number;
  aiPassUntil?: number;
  aiStuckTime?: number;
  suspension?: { height:number; velocity:number; pitch:number; pitchVelocity:number;
    roll:number; rollVelocity:number; wheels:number[]; grip:number };
  rollTime: number;
  rollAngle: number;
  rollDirection: number;
  rollCooldown: number;
  lift: number;
  steering: number;
  yawRate: number;
  acceleration: number;
  throttle: number;
  braking: boolean;
  lapStartedAt: number;
  lapTimes: number[];
  boost: number;
  driftCharge: number;
  hop: number;
  recoveryAt: number;
  rejoin?:{until:number;blocked?:boolean;lane?:number;back?:number};
  boostEvent: number;
  slipstream: number;
  draftCooldown: number;
  padCooldowns: Record<number, number>;
  turbo: number;
  drifting: boolean;
  lap: number;
  nextGate: number;
  gates: number;
  index: number;
  progress: number;
  finished: boolean;
  finishTime: number;
  collision: number;
  health: number;
  kartId: string;
  bodyLength?: number;
  bodyWidth?: number;
  shield: number;
  shieldMax: number;
  shieldActive: boolean;
  ammunition: number;
  fireCooldown: number;
  missileHits: number;
  retired: boolean;
  wallContact: boolean;
  impactId: number;
  impact: number;
  impactNx: number;
  impactNz: number;
  impactCooldown: number;
  damageFront: number;
  damageRear: number;
  damageSide: number;
  hitFlash: number;
  input: Input;
  lastInput: number;
  disconnected: boolean;
}
export interface TrackConfig {
  routeStats?: {minimumSourceWidth:number;broadRoadShare:number;averageSourceWidth:number};
  surface?:'asphalt'|'gravel'|'dirt';
  terrainMode?:'regional';
  id: string;
  name: string;
  district: string;
  streets: string[];
  width: number;
  sky: string;
  ground: string;
  accent: string;
}
export interface Track extends TrackConfig {
  lapLimit?: 1;
  startGrid?: {minimumWidth:number;turn:number;behind:number;ahead:number};
  roadFeelVersion?: number;
  points: { x: number; z: number; yaw: number; distance: number; width?: number }[];
  length: number;
  x: number;
  z: number;
  bend: number;
  center: { x: number; z: number };
  bounds: number[];
}
export const STEP: number,
  LAPS: number,
  COLORS: string[],
  TRACKS: TrackConfig[];
export const RACE_LIMIT: number;
export const KARTS: { id: string; name: string; detail: string; speed:number; handling:number; brake:number; shield:number; ammunition:number }[];
export const TRACK_ALIASES: Record<string, string>;
export function normalizeTrack(id: string): string;
export function normalizeKart(id: string): string;
export function equipKart(r: Racer, id: string): Racer;
export const CUPS: {
  name: string;
  track: string;
  difficulty: string;
  target: number;
  reward: number;
}[];
export function wrapAngle(a: number): number;
export function makeTrack(id?: string): Track;
export function nearestPoint(
  t: Track,
  x: number,
  z: number,
  hint?: number
): {
  index: number;
  width: number;
  distance: number;
  lane: number;
  x: number;
  z: number;
  yaw: number;
};
export function createRacer(
  t: Track,
  id: string,
  name: string,
  slot?: number,
  ai?: boolean,
  startPose?: {x:number;z:number;yaw:number;index:number} | null
): Racer;
type RacePolicy = Readonly<{localCircuitDrive?:boolean;localBattleRivals?:boolean;localTrackRivals?:boolean;localSteeringPolish?:boolean;noRaceItems?:boolean;captureDraft?:boolean}>;
export function aiInput(r: Racer, t: Track, time: number, d?: string, racers?: Racer[], options?:RacePolicy): Input;
export function stepRacer(
  r: Racer,
  input: Input,
  t: Track,
  dt: number,
  time: number,
  d?: string,
  drivingWorld?:import('./freeRoamCore.mjs').DrivingWorld | null,
  localSteeringPolish?:boolean
): void;
export function stepRace(
  r: Racer[],
  t: Track,
  dt: number,
  time: number,
  d?: string,
  options?: RacePolicy
): void;
export function standings(r: Racer[]): Racer[];
export function damageRacer(r: Racer, amount: number): number;

import type {
  State,
  Player,
  SimulationSystems,
  Point
} from '../shared/engine.mjs';
export type StreetAction = {
  id: string;
  label: string;
  visible: boolean;
  enabled: boolean;
  disabledReason: string;
  targetId: string | null;
  priority: number;
  mode: 'tap' | 'hold' | 'toggle';
  kind?: string;
};
export type StreetIntent = {
  x: number;
  y: number;
  yaw: number;
  pitch: number;
  fast: boolean;
  brake: boolean;
  fire: boolean;
  seq: number;
};
export type BodyState = {
  y: number;
  vy: number;
  vx: number;
  vz: number;
  travelX: number;
  travelZ: number;
  yaw: number;
  pitch: number;
  height: number;
  eye: number;
  grounded: boolean;
  groundAt: number;
  jumpUntil: number;
  landUntil: number;
  crouched: boolean;
  crouchWanted: boolean;
  stamina: number;
  gait: number;
  locomotion: string;
  combat: string;
  interaction: string;
  action: null | {
    kind: string;
    start: number;
    duration: number;
    hand?: number;
    active?: number;
    committed?: boolean;
    targetId?: string;
    side?: number;
    landing?: Point & { y: number };
  };
  combo: number;
  aim: boolean;
  guard: boolean;
  sprint: boolean;
  recoil: number;
  wall: number;
  notice: string;
  focus: string | null;
  tutorial: string[];
  lastHealth: number;
};
export type StreetEvent = {
  id: number;
  at: number;
  kind: string;
  stage?: number;
  station?: Point & {name:string;buildingId:string};
  vehicleId?: string;
  targetId?: string;
  weapon?: string;
};
export class StreetSimulation {
  lanaSki: import('./lanaJetSki.mjs').LanaJetSki|null;
  lanaSkiMapTask():{name:string;detail:string;point:Point & {id:string;name:string};followStopId:string}|undefined;
  dispatch:import('./districtDispatch.mjs').DistrictDispatch|null;
  dispatchTask():import('./districtDispatch.mjs').DispatchTask|undefined;
  marketDeliveryTask():{name:string;detail:string;point?:Point & {id:string;name:string};followStopId?:string;phase:'pickup'|'park'|'handoff'|'complete'}|undefined;
  civicWalkTask():{name:string;detail:string;point?:Point & {id:string};followStopId?:string}|undefined;
  beginMission(id:string,difficulty?:string):boolean;
  constructor(state: State, world?: import('./spatialCore.mjs').StreetWorld, options?: {civicWalk?:boolean});
  state: State;
  access: import('./BuildingAccessSimulation.mjs').BuildingAccessSimulation;
  economy: import('./CityEconomySimulation.mjs').CityEconomySimulation;
  reneaResponse: import('./ReneaResponseSimulation.mjs').ReneaResponseSimulation;
  combat: import('./CombatSimulation.mjs').CombatSimulation;
  flight: import('./FlightSimulation.mjs').FlightSimulation;
  arrest: import('./ArrestSimulation.mjs').ArrestSimulation;
  throwables: import('./ThrowableSimulation.mjs').ThrowableSimulation;
  equipment: import('./EquipmentSimulation.mjs').EquipmentSimulation;
  world: import('./spatialCore.mjs').StreetWorld;
  body: BodyState;
  intent: StreetIntent;
  paused: boolean;
  events: StreetEvent[];
  eventSeq: number;
  hooks: SimulationSystems;
  settings: { aimAssist: boolean };
  loot: {collected?:boolean;
    kind?:string;
    source?:string;
    initialAmmo?:number;
    id: string;
    weapon: string;
    x: number;
    y: number;
    z: number;
    ammo: number;
  }[];
  claimed: Set<string>;
  job: {
    stage: number;
    parcel: boolean;
    vehicleId: string | null;
    defend: number;
    tutorial: string[];
    director: import('./missionDirectorCore.mjs').MissionDirector;
  };
  readonly player: Player;
  setIntent(raw: StreetIntent): void;
  step(dt: number): void;
  pause(): void;
  resume(): void;
  eye(): Point & { y: number };
  cars(): import('../shared/engine.mjs').Car[];
  resolve(): StreetAction[];
  execute(id: string, targetId?: string | null): boolean;
  objective(): { title: string; detail: string; training: boolean; phase?:string;stage?:number;stages?:number;progress?:number;remaining?:number;integrity?:number;optionalObjective?:string };
}
export const TUTORIAL: readonly (readonly string[])[];

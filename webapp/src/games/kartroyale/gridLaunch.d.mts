type Pedals = { throttle?: boolean; brake?: boolean; reverse?: boolean; boost?: boolean; recover?: boolean };
export interface GridLaunch {
  step(remaining: number, dt: number, input: Pedals): void;
  cancelHold(): void;
  take(input: Pedals, wet?: boolean): number;
  readonly throttle: number;
  readonly early: boolean;
  readonly staged: boolean;
}
export function createGridLaunch(): GridLaunch;

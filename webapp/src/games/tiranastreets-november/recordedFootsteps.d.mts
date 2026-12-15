export class FootstepClock {
  constructor(march?: boolean);
  reset(): void;
  step(actor: {x:number;z:number}, time: number, grounded: boolean): number;
}
export const WATER_FOLEY: string;
export function wetSole(take: number): {start:number; duration:number};

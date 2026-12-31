export const CAREER_FRAME_RATES: readonly [50, 60];
export const CAREER_FRAME_RATE_KEY: string;
export function careerTargetFps(value: unknown): 50 | 60;
export function readCareerTargetFps(storage: Pick<Storage, 'getItem'> | undefined, fallback: unknown): 50 | 60;
export type CareerFrameReceipt =
  | {phase:'progress'; seconds:number}
  | {phase:'complete'; durationMs:number; samples:number; fps:number; p50:number; p95:number; p99:number; longestMs:number; overBudget:number; callbackHz?:number; callbackIntervals:number; callbackDurationMs:number};
export class CareerFrameBenchmark {
  suspend(): void;
  recordCallback(now:number):void;
  record(now:number, active:boolean, key:string): CareerFrameReceipt | undefined;
}

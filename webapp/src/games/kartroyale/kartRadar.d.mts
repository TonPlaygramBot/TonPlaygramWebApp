import type { Frame } from './renderer';

export function kartRadar(frame:Frame|null): {
  label:string;
  contacts:Array<{id:string;x:number;ahead:number;angle:number;beside:boolean;catching:boolean}>;
} | null;

import type {Storefront} from './registry.mjs';
export const COMMERCIAL_FRONTAGE_SOURCE:Readonly<{
  archiveSha256:string;source:string;attribution:string;license:string;
  coverage:Record<string,{source:number;named:number;mounted:number}>;
}>;
export const ADDITIONAL_COMMERCIAL_FRONTAGES:readonly (Storefront&{hostHeight:number;source:string})[];

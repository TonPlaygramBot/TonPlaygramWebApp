import type {Storefront} from './registry.mjs';
type Coverage={source:number;named:number;existing:number;mounted:number;noHost:number;noFrontage:number;duplicate:number};
export const COMMERCIAL_FRONTAGE_SOURCE:Readonly<{
 archiveSha256:string;source:string;attribution:string;license:string;
 existingMappedIds:number;coveredGridCells:number;totals:Coverage;
 recovery:{addedCategories:number;recoveredExistingCategories:number;adjacentMount:number};
 coverage:Record<string,Coverage>;
}>;
export const ADDITIONAL_COMMERCIAL_FRONTAGES:readonly (Storefront&{hostHeight:number;source:string;shallowMount:true;placementMatch?:'mapped-building'|'estimated-adjacent-footprint'})[];

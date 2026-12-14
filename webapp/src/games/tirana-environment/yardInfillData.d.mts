// The final flag keeps compact panels separate from roof and garden sites.
export type YardInfillRow = readonly [ax:number,az:number,bx:number,bz:number,height:number,style:number,gateWidth:number,seed:number,approachX:0,approachZ:0,compact:1];
export const YARD_INFILL_ROWS: readonly YardInfillRow[];
export const YARD_INFILL_STATS: Readonly<{
  candidates:number; sites:number; rows:number; metres:number;
  gates:number; extended:number; closed:number; completed:number;
  houses:number; generic:number; kmCells:number; streetNames:number;
}>;

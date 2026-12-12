export type ResidentialYardRow = [ax:number,az:number,bx:number,bz:number,height:number,style:number,gateWidth:number,seed:number,approachX:number,approachZ:number];
export const RESIDENTIAL_YARD_ROWS: ResidentialYardRow[];
export const RESIDENTIAL_YARD_STATS: Readonly<{
  candidates:number; frontages:number; yards:number; residentialTags:number; genericShells:number;
  fullYards:number; frontOnly:number; streetNames:number; approaches:number;
  rows:number; metres:number; gateCells:number; kmCells:number; routes:number; mappedPanels:number
}>;

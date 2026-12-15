export const DISTANT_IRON:Readonly<{bars:number;lattice:number;pickets:number;cross:number}>;
export function yardGatePlan(length:number,gate:number,seed:number):{
  garden?:{origin:number;span:number;state:number};
  wicket?:{side:1|-1;center:number;width:number;pitch:number;inner:number};
}|undefined;

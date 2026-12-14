export type RoyaleRelayView={
 x:number;y:number;z:number;stage:number;seconds:number;meters:number;
 progress:number;near:boolean;shareReady?:boolean;claimed:boolean;health:number;armor:number;ally:number;
};
export const RELAY_RADIUS:number;
type Position={x:number;y:number;z:number};
export function canShareRelay<T>(ally:Position,site:Position,world:{clear(from:Position,to:Position,cars:T):boolean},cars:T):boolean;

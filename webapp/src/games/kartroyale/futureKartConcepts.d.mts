type FutureKartSpec={readonly id:string;readonly name:string;readonly detail:string;readonly radius:number;readonly speed:number;readonly handling:number;readonly brake:number;readonly shield:number;readonly ammunition:number};
export const FUTURE_KART_CONCEPTS:readonly FutureKartSpec[];
export const FUTURE_KART_BY_ID:ReadonlyMap<string,FutureKartSpec>;

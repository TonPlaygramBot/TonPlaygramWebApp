export const LAMPS:{x:number;z:number;yaw:number;height:number;road:string;style:'street-arm'|'lana-boulevard-crown';sourceNodeId?:number}[];
export const LAMP_CANDIDATES:typeof LAMPS;
export const LIT_LAMP_IDS:ReadonlySet<string>;
export function keepStaticFixture(p:{kind:string;id:string}):boolean;

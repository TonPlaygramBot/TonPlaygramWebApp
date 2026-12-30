type Asset={id?:string;url?:string};
export const NOREST_CITIZEN_ID:string;
export const NOREST_CITIZEN_URL:string;
export function reserveNamedNeutralBody(career:boolean,actor:{kind?:string;characterId?:string|null}):boolean;
export function isNorestCitizenBody(asset:Asset|null|undefined):boolean;
export function withoutNorestCitizenBody<T extends Asset>(pool:readonly T[]):T[];

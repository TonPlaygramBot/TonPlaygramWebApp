export function resolveConstruction<B extends {id:string;tags?:Record<string,string>}>(building:B):B & {siteUnderConstruction?:boolean};

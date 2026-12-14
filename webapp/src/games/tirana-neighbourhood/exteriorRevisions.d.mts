export const EXTERIOR_FIELDS:readonly string[];
export const EXTERIOR_REVISIONS:Readonly<Record<string,{
  version:number;
  previous:Record<string,string>;
  current:Record<string,string>;
  cm:number[];
}>>;

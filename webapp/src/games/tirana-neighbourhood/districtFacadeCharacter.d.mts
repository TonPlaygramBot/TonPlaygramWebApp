export type DistrictFacadeCharacter={id:'ali-demi'|'myslym-shyri'|'blloku'|'city-apartment'|'city-retail'|'city-low-rise'|'city-neutral';halfHeight?:number;pitch:number;maxGlass:number;facade:readonly number[];faceContrast:number};
export const DISTRICT_CHARACTER_SOURCES:Readonly<Record<string,string>>;
export function districtFacadeCharacter(building:{p?:readonly (readonly number[])[];h:number;name?:string;tags?:Record<string,string>;special?:unknown;part?:boolean}):DistrictFacadeCharacter|null;

export function cityFacadeCharacter(building:Parameters<typeof districtFacadeCharacter>[0]):DistrictFacadeCharacter|null;

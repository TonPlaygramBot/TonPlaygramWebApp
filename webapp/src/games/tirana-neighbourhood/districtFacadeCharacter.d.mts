export type DistrictFacadeCharacter={id:'ali-demi'|'myslym-shyri'|'blloku';pitch:number;maxGlass:number;facade:readonly number[];faceContrast:number};
export const DISTRICT_CHARACTER_SOURCES:Readonly<Record<string,string>>;
export function districtFacadeCharacter(building:{p?:readonly (readonly number[])[];h:number;name?:string;tags?:Record<string,string>;special?:unknown}):DistrictFacadeCharacter|null;

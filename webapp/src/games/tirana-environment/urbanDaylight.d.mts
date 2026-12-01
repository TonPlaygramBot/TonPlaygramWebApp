type UrbanWeather={daylight:number;cloud:number;golden:number;night:number};
export const CLEAR_URBAN_DAY:Readonly<UrbanWeather>;
export const URBAN_DAY_COLORS:Readonly<{sun:string;ground:string;skyFill:string}>;
export const URBAN_ASPHALT:Readonly<{roughness:number;metalness:number;normalStrength:number;repeatMetres:number}>;
export const URBAN_GLAZING:Readonly<{roughness:number;metalness:number}>;
export function urbanDaylight(weather:UrbanWeather):{skyFill:number;direct:number;exposure:number;environment:number};

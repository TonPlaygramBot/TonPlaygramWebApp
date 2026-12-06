export type RoyaleWeatherName = 'Night'|'Fog'|'Rain';
export type RoyaleWeatherCondition = Readonly<{
 name:RoyaleWeatherName;hour:number;clock:string;cloud:number;rain:number;wetness:number;fog:number;
 sunHeight:number;daylight:number;golden:number;night:number;windX:number;windZ:number;
}>;
export function royaleWeatherForRound(round:number|undefined):RoyaleWeatherCondition|undefined;
export function withRoyaleWeather<T extends {name:string}>(ambient:T,condition?:RoyaleWeatherCondition):T;

export type RaceWeather='dry'|'rain';
export function raceWeatherFromSearch(search:string):RaceWeather;
export function useRainRoad(weather:RaceWeather,mode:{network:boolean;freeDriving:boolean;surface?:string}):boolean;

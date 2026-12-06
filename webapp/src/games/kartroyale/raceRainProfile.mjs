/** Rain is a cosmetic local asphalt choice. Never infer it for multiplayer. */
export function raceWeatherFromSearch(search) {
 return new URLSearchParams(search).get('weather')==='rain'?'rain':'dry';
}

export function useRainRoad(weather,{network,freeDriving,surface}) {
 return weather==='rain'&&!network&&!freeDriving&&surface!=='gravel'&&surface!=='dirt';
}

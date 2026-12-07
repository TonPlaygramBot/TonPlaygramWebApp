// A local match chooses one palette for its entire round. No wall-clock,
// simulation randomness, visibility mechanic, or persistent setting is read.
const clearPalette=Object.freeze({
 sky:'#258ecf',horizon:'#c0e3ec',skyFill:'#a8cbe1',ground:'#b9a589',sun:'#ffe0b2',
});
const conditions=Object.freeze([
 Object.freeze({name:'Clear',hour:14.25,clock:'14:15',cloud:.15,rain:0,wetness:0,fog:.00052,
  sunHeight:.72,daylight:1,golden:0,night:0,windX:1.02,windZ:.32}),
 Object.freeze({name:'Night',hour:21.8,clock:'21:48',cloud:.23,rain:0,wetness:0,fog:.00096,
  sunHeight:-.22,daylight:.07,golden:0,night:.88,windX:1.35,windZ:.45}),
 Object.freeze({name:'Fog',hour:7.3,clock:'07:18',cloud:.74,rain:0,wetness:0,fog:.0042,
  sunHeight:.23,daylight:.81,golden:.09,night:.10,windX:.55,windZ:.18}),
 Object.freeze({name:'Rain',hour:15.667,clock:'15:40',cloud:.91,rain:.76,wetness:.83,fog:.00162,
  sunHeight:.42,daylight:.88,golden:0,night:.09,windX:2.8,windZ:1.15})
]);

export function royaleWeatherForRound(round){
 return Number.isSafeInteger(round)&&round>=0?conditions[round%conditions.length]:undefined;
}

export function withRoyaleWeather(ambient,condition){
 return condition?{...ambient,...condition}:ambient;
}

export function royaleAtmospherePalette(condition){
 return condition?.name==='Clear'?clearPalette:undefined;
}

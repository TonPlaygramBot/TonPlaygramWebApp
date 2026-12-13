export function formatTime(seconds:number) {
  const ticks=Number.isFinite(seconds)?Math.max(0,Math.round(seconds*100)):0;
  return Math.floor(ticks/6000)+':'+String(Math.floor(ticks/100)%60).padStart(2,'0')+'.'+String(ticks%100).padStart(2,'0');
}

/** Fictional game pacing only, not real response procedures. */
export const SPECIAL_RESPONSE_DELAY=Object.freeze({ground:12,air:18});
export function responseStars(player){
 const wanted=Number.isFinite(player?.wanted)?player.wanted:0;
 return Math.max(0,Math.min(5,Math.ceil(wanted/100)));
}
export function seriousGameAlert(player){
 return !!(player&&player.health>0&&!player.failed&&!player.finished&&(!player.arrest||player.arrest.phase==='pursuit')&&responseStars(player)>=4);
}
export function trackSpecialAlert(since,player,now){
 if(!Number.isFinite(now)||!seriousGameAlert(player)||player.searching)return null;
 return Number.isFinite(since)&&since<=now?since:now;
}
export function readySpecialAlert(since,now,mode){
 return Number.isFinite(since)&&Number.isFinite(now)&&Object.hasOwn(SPECIAL_RESPONSE_DELAY,mode)&&now-since>=SPECIAL_RESPONSE_DELAY[mode];
}

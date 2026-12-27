/** Pure fictional game-start presentation/speed. Never modifies course geometry. */
export const SNOW_LAUNCH_SPEED=1.5;
export function snowLaunchPresentation(countdown:number){
 const t=Math.max(0,Math.min(1,1-countdown/3));
 const tension=t*t*(3-2*t);
 return {tension,visualDistance:.72*(1-tension)};
}

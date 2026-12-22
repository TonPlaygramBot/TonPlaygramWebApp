export const GOLF_PREVIEW_PATH='/games/golf-royale';
export const GOLF_PREVIEW_ENABLED=import.meta.env?.VITE_TIRANA_GOLF_PREVIEW==='1';
export const GOLF_ONLINE_UI_ENABLED=GOLF_PREVIEW_ENABLED&&import.meta.env?.VITE_TIRANA_GOLF_ONLINE==='1';
export function golfPreviewCards(enabled=GOLF_PREVIEW_ENABLED){
 return enabled?[{
  name:'Golf Royale',route:GOLF_PREVIEW_PATH,slug:'golf-royale',category:'Sports',
  keywords:'golf tirana farke farkë liqeni artificial',image:'/assets/icons/tirana-golf-royale.svg',
  badge:'Beta',multiplayer:false,offlinePack:false,modes:['VS AI','Local Career','Practice'],
  launchLabel:'Enter Golf Royale',description:'Play fictional courses by Farkë and Tirana’s Artificial Lake, based on the existing city map.'
 }]:[];
}

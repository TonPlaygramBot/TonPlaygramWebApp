import {useEffect} from 'react';

const racingFontId='tpg-racing-optional-fonts';
const racingFontHref='https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;0,900;1,800;1,900&family=Barlow:wght@400;500;600;700;800&display=swap';

/** Vite waits for lazy game stylesheets. A failed @import nested inside
 * those stylesheets used to reject the game import on an offline WebView.
 * Fetch the same typography after mount, with an immediate local fallback. */
export function useOptionalRaceFonts(){
 useEffect(()=>{
  if(document.getElementById(racingFontId))return;
  const font=document.createElement('link');
  font.id=racingFontId;
  font.rel='stylesheet';
  font.href=racingFontHref;
  font.media='print'; // This optional stylesheet never delays the first paint.
  font.addEventListener('load',()=>{font.media='all';},{once:true});
  document.head.append(font);
 },[]);
}

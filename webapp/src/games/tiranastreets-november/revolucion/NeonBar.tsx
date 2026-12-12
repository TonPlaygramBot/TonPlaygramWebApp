import { lightDuration, popTimes, slingDuration, starsReady, type NeonAction, type startNeon } from './neon.mjs';
import type { BindDisplay } from './ArtBar';

type Props = {
  neon: ReturnType<typeof startNeon>;
  index: number;
  laserReady: boolean;
  slingReady: boolean;
  choose: (kind: NeonAction) => void;
  bind: BindDisplay;
  holding: boolean;
};

export function NeonBar({ neon, index, laserReady, slingReady, choose, bind, holding }: Props) {
  const { age, slingAge, linked, reward, usedAt } = neon;
  const waiting = age >= 0 && slingAge < 0;
  const chain = waiting && slingReady;
  const status = waiting ? (chain ? 'Tap Slingshot' : 'Lighting up') :
    slingAge >= 0 ? (linked ? 'Neon combo' : 'Star pop') :
    usedAt === index ? 'Bonus claimed' : '';
  return <div className="rv-neon" role="group" aria-label="Neon show">
    {status && <span className="rv-neon-tip" role="status" data-lit={chain || reward}>
      {status}
      {slingAge >= 0 && <b aria-hidden="true">{popTimes.map(at =>
        <i key={at} data-lit={slingAge >= at}>★</i>)}</b>}
    </span>}
    <button type="button" aria-keyshortcuts="6" aria-label="Laser" title="Laser light show"
      data-active={age >= 0} disabled={!laserReady} onClick={() => choose('laser')}>
      <kbd>6</kbd>
      <svg viewBox="0 0 32 28" width="29" height="25" fill="none" aria-hidden="true">
        <path d="M16 23 1 9l7-5 8 19L24 4l7 5Z" fill="#39f2fc" opacity=".24"/>
        <path d="M2 9 16 23 30 9M9 4l7 19 7-19" stroke="#60f2f9" strokeWidth="2"/>
        <path d="M16 1v22" stroke="#e9d2ff" strokeWidth="2.5"/>
        <path d="M10 26h12" stroke="#fff6dd" strokeLinecap="round" strokeWidth="3"/>
      </svg>
      Laser
      {waiting && <i style={{ transform: 'scaleX(' + (chain ? (lightDuration - age) / (lightDuration - starsReady) : age / starsReady) + ')' }} />}
    </button>
    <button type="button" aria-keyshortcuts="7" aria-label="Slingshot" title="Slingshot star pop"
      data-ready={chain} data-active={slingAge >= 0} disabled={!slingReady && !holding} {...bind('sling')}>
      <kbd>7</kbd>
      <svg viewBox="0 0 32 28" width="29" height="25" aria-hidden="true">
        <path d="M2 8Q16 40 30 8" fill="none" stroke="#f792ff" strokeLinecap="round" strokeWidth="3"/>
        <path d="M16 0 19 6 26 7 21 12 22 19 16 15 10 19 11 12 6 7 13 6Z" fill="#ffe57d"/>
        <circle cx="2" cy="8" r="2" fill="white"/><circle cx="30" cy="8" r="2" fill="white"/>
      </svg>
      Slingshot
      {slingAge >= 0 && <i style={{ transform: 'scaleX(' + (1 - slingAge / slingDuration) + ')' }} />}
    </button>
  </div>;
}

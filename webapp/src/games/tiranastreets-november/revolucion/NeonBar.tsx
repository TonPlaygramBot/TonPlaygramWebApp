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
      <svg viewBox="0 0 32 28" width="29" height="25" aria-hidden="true" fill="none" strokeLinejoin="round">
        <path d="M6 4Q16 13 26 4" stroke="#ffae36" strokeWidth="1.8"/>
        <path d="M3 3Q5 0 8 2C9 12 13 13 16 15C19 13 23 12 24 2Q27 0 29 3C28 14 20 16 19 20V26Q16 28 13 26V20C12 16 4 14 3 3Z"
          fill="#b96432" stroke="#ffd68a" strokeWidth="1.2"/>
        <path d="M6 7Q7 13 15 17M26 7Q25 13 19 16" stroke="#f49a4a" strokeWidth="2.4" strokeLinecap="round"/>
        <path d="M2 4 9 3M23 3 30 4" stroke="#ed4243" strokeWidth="2.8"/>
        <path d="M3 6 9 5M23 5 29 6" stroke="#ffde68" strokeWidth="1.5"/>
        <rect x="12.5" y="18" width="7" height="8" rx="1.5" fill="#712032" stroke="#ffb959"/>
        <path d="M13 21 19 19M13 24 19 22" stroke="#dc5645" strokeWidth="1.5"/>
        <circle cx="16" cy="8.5" r="5.8" fill="#ffb125" opacity=".27"/>
        <path d="m16 3.5 1.5 3.2 3.5.5-2.5 2.4.6 3.4-3.1-1.6-3.1 1.6.6-3.4L11 7.2l3.5-.5Z"
          fill="#ffda36" stroke="#fff5ae"/>
      </svg>
      Slingshot
      {slingAge >= 0 && <i style={{ transform: 'scaleX(' + (1 - slingAge / slingDuration) + ')' }} />}
    </button>
  </div>;
}

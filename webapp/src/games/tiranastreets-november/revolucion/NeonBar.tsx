import { lightDuration, paintReady as warmup, type NeonAction, type startNeon } from './neon.mjs';

type Props = {
  neon: ReturnType<typeof startNeon>;
  index: number;
  laserReady: boolean;
  paintReady: boolean;
  inkCount?: number;
  inkSelected?: boolean;
  choose: (kind: NeonAction) => void;
};

export function NeonBar({ neon, index, laserReady, paintReady, choose, inkCount, inkSelected }: Props) {
  const { age, linkedAt, usedAt } = neon;
  const waiting = age >= 0;
  const chain = waiting && paintReady;
  const color = '#ff1273';
  const status = waiting ? (chain ? 'Tap Paintball' : 'Lighting up') :
    linkedAt >= 0 ? 'Tap Tag to paint' : usedAt === index ? 'Bonus claimed' : '';
  return <div className="rv-neon" role="group" aria-label="Neon show">
    {status && <span className="rv-neon-tip" role="status" data-lit={chain || linkedAt >= 0}>
      {status}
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
      {waiting && <i style={{ transform: 'scaleX(' + (chain ? (lightDuration - age) / (lightDuration - warmup) : age / warmup) + ')' }} />}
    </button>
    <button type="button" aria-keyshortcuts="7" aria-label="Paintball" title="Equip Ink · hold and release Tag to paint"
      data-ready={chain} data-active={inkSelected || linkedAt >= 0} aria-pressed={!!inkSelected}
      aria-description={inkCount === undefined ? undefined : inkCount + ' left'}
      disabled={!paintReady || inkCount === 0} onClick={() => choose('paintball')}>
      <kbd>7</kbd>
      <svg viewBox="0 0 32 28" width="29" height="25" aria-hidden="true" fill="none" strokeLinejoin="round">
        <path d="M13 7 8 1l1 8-8 1 7 4-5 8 10-3 2 8 4-8 9 5-3-9 6-4-9-1 1-8-6 6Z" fill={color} />
        <circle cx="16" cy="13" r="9" fill={color} stroke="white" strokeWidth="1.5" />
        <path d="M9 11a7 7 0 0 1 11-4q-7 0-11 4" fill="#fff" />
        <path d="M8 15q8 7 16-2a8 8 0 0 1-16 2" fill="#151324" opacity=".7" />
        <circle cx="5" cy="5" r="2" fill={color} /><circle cx="29" cy="18" r="1.8" fill={color} />
      </svg>
      {inkCount !== undefined && <b className="rv-uses">{inkCount}</b>}
      Paintball
    </button>
  </div>;
}

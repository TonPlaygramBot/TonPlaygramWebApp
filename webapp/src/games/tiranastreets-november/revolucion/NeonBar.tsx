import { touchAction } from '../touchActions';
import { PebbleIcon } from './PebbleIcon';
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
  const status = waiting ? (chain ? 'Zgjidh Llastiqe' : 'Lighting up') :
    linkedAt >= 0 ? 'Prek Vepro' : usedAt === index ? 'Bonus claimed' : '';
  return <div className="rv-neon" role="group" aria-label="Neon show">
    {status && <span className="rv-neon-tip" role="status" data-lit={chain || linkedAt >= 0}>
      {status}
    </span>}
    <button type="button" aria-keyshortcuts="6" aria-label="Laser" title="Laser light show"
      data-active={age >= 0} disabled={!laserReady} {...touchAction(() => choose('laser'), laserReady)}>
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
    <button type="button" aria-keyshortcuts="7" aria-label="Llastiqe" title="Llastiqe · Guralecë"
      data-ready={chain} data-active={inkSelected || linkedAt >= 0} aria-pressed={!!inkSelected}
      aria-description={inkCount === undefined ? undefined : inkCount + ' left'}
      disabled={!paintReady || inkCount === 0} {...touchAction(() => choose('paintball'), paintReady && inkCount !== 0)}>
      <kbd>7</kbd>
      <PebbleIcon />
      {inkCount !== undefined && <b className="rv-uses">{inkCount}</b>}
      Llastiqe
    </button>
  </div>;
}

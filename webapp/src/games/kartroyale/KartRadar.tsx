import type { Frame } from './renderer';
import { kartRadar } from './kartRadar.mjs';
import './kartRadar.css';

export function KartRadar({frame}:{frame:Frame|null}) {
  const radar = kartRadar(frame);
  if (!radar) return null;

  return <div className="rr-kart-radar" role="img"
    aria-label={`Nearby rivals · ${radar.label.toLowerCase()}`}>
    <svg viewBox="0 0 72 86" aria-hidden="true">
      <path d="M36 0V86 M0 21H72" stroke="#b4cedb" strokeOpacity=".3" strokeDasharray="3 4"/>
      <path d="M4 21a32 32 0 0 0 64 0 M4 72Q36 84 68 72" stroke="#97c3d2" strokeOpacity=".35" fill="none"/>
      <path d="M36 12l6 15-6-3-6 3z" fill="#c0fe82" stroke="#142c38"/>
      {radar.contacts.map(r=><g key={r.id}
        transform={`translate(${36+r.x*6} ${21-r.ahead*5.5}) rotate(${r.angle*180/Math.PI})`}>
        <rect x="-4" y="-5.5" width="8" height="11" rx="2"
          fill={r.beside?'#ff9668':r.catching?'#ffdc78':'#a9dffb'} stroke="#0b1f31"/>
        <path d="M-2 -2H2" stroke="#153142" strokeWidth="2"/>
        {r.catching&&<path d="M-4 -8L0 -11L4 -8" fill="none" stroke="#ffdc78" strokeWidth="2"/>}
      </g>)}
    </svg>
    <span>{radar.label}</span>
  </div>;
}

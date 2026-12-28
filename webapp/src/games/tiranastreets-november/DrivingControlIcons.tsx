import type {SVGProps} from 'react';
import type {useStreetButtons} from './street-career/useStreetButtons';

/** Original vector art, not a screen capture. Retains legible outlines on
 * bright streets and dark leather. No textures, downloads or extra draw loop. */
export function SteeringControlIcon(props:SVGProps<SVGSVGElement>){
 return <svg viewBox="0 0 100 100" fill="none" aria-hidden="true" focusable="false" {...props}>
  <circle cx="50" cy="50" r="45" stroke="currentColor" strokeWidth="4"/>
  <circle cx="50" cy="50" r="37" stroke="currentColor" opacity=".48" strokeWidth="1.5"/>
  <path d="M10 39 37 45M90 39 63 45M35 89 44 63M65 89 56 63" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"/>
  <circle cx="50" cy="51" r="12" stroke="currentColor" strokeWidth="3"/>
  <circle cx="50" cy="51" r="5" stroke="currentColor" strokeWidth="1.5"/>
  <path d="M50 4v10" stroke="#f16a50" strokeWidth="4" strokeLinecap="round"/>
 </svg>;
}
export function PedalControlIcon({brake=false}: {brake?:boolean}){
 return <svg viewBox="0 0 44 68" width="100%" height="100%" fill="none" aria-hidden="true" focusable="false">
  <path d={brake?'M8 5h28l5 55H3Z':'M14 5h18l7 55H7Z'} fill="#12181b" fillOpacity=".76" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/>
  {Array.from({length:5},(_,r)=><g key={r}>{[15,29].map(x=><circle key={x} cx={x} cy={13+r*10} r="2.4" fill="#bcc3c8" fillOpacity=".65"/>)}</g>)}
  <path d="M9 62h26" stroke="currentColor" strokeWidth="2.2" opacity=".8"/>
 </svg>;
}

export function DrivingPedals({held}: {held: ReturnType<typeof useStreetButtons>}){
 return <>
  <button type="button" className="tsc-slot-secondary tsc-reverse-control" aria-label="Reverse" {...held('reverse')}>
   <span aria-hidden="true">R</span><small>Reverse</small>
  </button>
  <button type="button" className="tsc-slot-primary tsc-pedal" aria-label="Gas" {...held('gas')}>
   <PedalControlIcon/><span>GAS</span>
  </button>
  <button type="button" className="tsc-slot-jump tsc-pedal" aria-label="Brake" {...held('brake')}>
   <PedalControlIcon brake/><span>BRAKE</span>
  </button>
 </>;
}

import {DirectionIcon} from './DirectionIcon';
import {formatRouteDistance, navigationGuidance, type RouteStep} from './navigationGuidance.mjs';
import type {useMapViewport} from './useMapViewport';
import {streetLabel,type Road} from '../../tirana-city-source/streetAtlas.mjs';
import './map.css';
import './routePreview.css';

type Point={x:number;z:number};
type Preview=ReturnType<typeof useMapViewport>['preview'];
type Props={
  route:Point[];
  player?:Point&{speed?:number;carId?:string|null;aircraftId?:string|null};
  destination?:(Point&{name:string})|null;
  onClear?:()=>void;
  preview?:Preview;
  roads?:Road[];
};

// Only label an exact outgoing road segment. A nearby parallel carriageway
// or intersecting street is a poor substitute for an unnamed path.
function stepHeading({point,next}:RouteStep,roads:Road[]){
  if(!next)return '';
  const matches=(a:readonly number[],b:readonly number[])=>
    a[0]===point.x&&a[1]===point.z&&b[0]===next.x&&b[1]===next.z;
  for(const road of roads)if(matches(road.a,road.b)||matches(road.b,road.a)){
    const name=streetLabel(road);
    if(name)return name;
  }
  const octant=Math.round(Math.atan2(next.x-point.x,point.z-next.z)*4/Math.PI);
  return 'Head '+['north','northeast','east','southeast','south','southwest','west','northwest'][(octant+8)%8];
}

export function PreviewMarker({step:{point,next},scale}:{step:RouteStep;scale:number}){
  const angle=next?Math.atan2(next.x-point.x,point.z-next.z)*180/Math.PI:0;
  return <g pointerEvents="none" aria-label="Previewed step"
    transform={`translate(${point.x} ${point.z}) scale(${scale}) rotate(${angle})`}>
    <circle r="13" fill={next?'#132f32':'none'} stroke="#122733" strokeWidth="5"/>
    <circle r="13" fill="none" stroke="#6ff5ec" strokeWidth="2.5"/>
    {next&&<path d="M0 -8L6 7L0 4L-6 7Z" fill="#6ff5ec"/>}
  </g>;
}

export function NavigationGuidance({route,player,destination,onClear,preview,roads=[]}:Props){
  const guidance=preview?preview.guidance:navigationGuidance(route,player,destination,player?.carId?'drive':'walk');
  if(!guidance||!destination||player?.aircraftId)return null;
  if(preview?.step){
    const {step,index,steps,showStep,exitPreview}=preview;
    const heading=stepHeading(step,roads)||destination.name;
    return <section className="ts-navigation-guidance ts-route-preview" aria-label="Route preview">
      <DirectionIcon direction={step.direction}/>
      <div aria-live="polite" aria-atomic="true">
        <strong>{step.instruction}</strong>
        <span title={heading}>{heading}</span>
        <small>Step {index+1} of {steps.length} · {formatRouteDistance(step.distance)}</small>
      </div>
      <button type="button" aria-label="Previous route step" disabled={index===0} onClick={()=>showStep(index-1)}>‹</button>
      <button type="button" aria-label="Next route step" disabled={index===steps.length-1} onClick={()=>showStep(index+1)}>›</button>
      <button type="button" aria-label="Exit route preview" onClick={exitPreview}>×</button>
    </section>;
  }
  return <section className="ts-navigation-guidance" aria-label="Route guidance">
    <DirectionIcon direction={guidance.direction}/>
    <div><strong>{guidance.instruction}{!guidance.arrived&&guidance.direction!=='unavailable'&&` · ${formatRouteDistance(guidance.nextDistance)}`}</strong>
      <span>{destination.name}</span>
      {!guidance.arrived&&<small>{formatRouteDistance(guidance.remaining)} remaining{guidance.etaSeconds!==null&&` · about ${Math.max(1,Math.ceil(guidance.etaSeconds/60))} min`}</small>}
    </div>
    {preview&&preview.steps.length>0&&<button type="button" className="ts-open-steps" aria-label="Preview route steps" onClick={()=>preview.showStep(0)}>Steps</button>}
    {onClear&&<button type="button" aria-label="Clear destination" onClick={onClear}>×</button>}
  </section>;
}

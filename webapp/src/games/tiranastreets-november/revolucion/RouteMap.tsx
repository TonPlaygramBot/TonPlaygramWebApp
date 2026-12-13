import { useId, useMemo, useState } from 'react';
import { Footprints, Navigation2 } from 'lucide-react';
import { districts, routePreview } from './cityWalk.mjs';
import { mapLayout, mapPaper, width, height } from './routeMap.mjs';
import './routeMap.css';

export type MapPosition = {
  district:number, origin:{x:number,z:number}, open:boolean, yaw:number
};

export function RouteMap({position,initial,won,lost,travel}:{
  position:MapPosition, initial:number, won:number[], lost:number[], travel:(index:number)=>void
}) {
  const [target,setTarget]=useState(initial);
  const {district,origin,open,yaw}=position;
  const {points,guide,bend}=useMemo(()=>routePreview(district,origin,target,open),
    [district,origin.x,origin.z,target,open]);
  const {labels,player,x,y,scale}=useMemo(()=>mapLayout(points),[points]);
  const paper=mapPaper();
  const grid=useId().replace(/:/g,'');
  const line=points.map(p=>p.x+','+p.z).join(' ');
  const destination=districts[target];
  return <section className="rv-itinerary" lang="sq" aria-label="Harta e Tiranës">
    <div className="rv-map-glass">
      <svg viewBox={'0 0 '+width+' '+height} aria-hidden="true">
        <defs>
          <pattern id={grid} patternUnits="userSpaceOnUse" width={scale*100} height={scale*100} x={x} y={y}>
            <path d={'M0 '+scale*100+'V0H'+scale*100} stroke="#8db9d6" strokeOpacity=".23" fill="none"/>
          </pattern>
        </defs>
        <g transform={'translate('+x+' '+y+') scale('+scale+')'} strokeLinecap="round">
          <path d={paper.parks} fill="#234f46"/>
          <path d={paper.water} fill="#2077a4"/>
          <path d={paper.streams} stroke="#3498ba" fill="none" strokeWidth="11"/>
          <path d={paper.minor} stroke="#34475a" fill="none" strokeWidth="3.5"/>
          <path d={paper.major} stroke="#546c80" fill="none" strokeWidth="6.5"/>
          <polyline points={line} fill="none" stroke="#101927" strokeLinejoin="round" strokeWidth={7/scale}/>
          <polyline points={line} fill="none" stroke="#ffce74" strokeLinejoin="round" strokeWidth={3.5/scale}/>
        </g>
        <rect width={width} height={height} fill={'url(#'+grid+')'}/>
        {labels.map(({x,y,dot},i)=><g key={i} stroke={i===target?'#ffd274':'#b7c9da'}>
          <path d={'M'+dot.x+' '+dot.y+'L'+x+' '+y} strokeWidth="1.1"/>
          <circle cx={dot.x} cy={dot.y} r={i===target?4:2.5} fill={i===target?'#ffce74':'#102332'}/>
        </g>)}
        <g transform={'translate('+player.x+' '+player.y+') rotate('+yaw*180/Math.PI+')'}>
          <circle r="12" fill="#369df5" fillOpacity=".3"/>
          <path d="M0 -10 L7 7 L0 4 L-7 7 Z" fill="#5fbaff" stroke="#f0faff" strokeWidth="1.7" strokeLinejoin="round"/>
        </g>
      </svg>
      <small className="rv-map-north" aria-label="Veri">↑ N</small>
      {labels.map(({x,y},i)=><button type="button" key={i} data-site={i}
        aria-label={'Shiko rrugën për '+districts[i].short} aria-current={target===i?'true':undefined}
        data-result={won.includes(i)?'won':lost.includes(i)?'lost':'open'}
        style={{left:100*x/width+'%',top:100*y/height+'%'}} onClick={()=>setTarget(i)}>
        <b>{i+1}</b>
      </button>)}
      <small className="rv-map-scale" style={{width:scale*200/width*100+'%'}}>200 m</small>
    </div>
    <div className="rv-map-caption" aria-live="polite">
      <div><strong>{target+1} · {destination.short}</strong>
        <small>{Math.ceil(guide.distance)} m{bend ? ' · '+bend.direction+' pas '+bend.meters+' m':''}</small>
      </div>
      <button type="button" className="rv-map-start" onClick={()=>travel(target)}>
        <Footprints size={16}/>Nisu
      </button>
    </div>
    <div className="rv-map-key">
      <span><Navigation2 size={12} fill="currentColor"/> Turi</span>
      <span>Protestuesit</span><span>Policia</span><span>Pa fitues</span>
    </div>
  </section>;
}

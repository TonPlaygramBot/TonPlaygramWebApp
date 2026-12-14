import {retiredShopPlace} from '../../tirana-street-life/reviewedRetailSites.mjs';
import {ShopFilters,ShopPins,ShopDetails,PlatformDetails,useShopAtlas} from '../../tirana-city-source/ShopAtlas';
import {AtlasSearch,AtlasStreets,mapPick} from '../../tirana-city-source/AtlasStreets';
import {selectedStreet,streetIndex} from '../../tirana-city-source/streetAtlas.mjs';
import {BankPins,bankPins,mappedBankPlaces,replacesOldPlace} from '../../tirana-city-source/BankServiceMap';
import {TerrainMap,TerrainKey,TerrainReading,TerrainCredit} from '../../tirana-east/TerrainMap';
import {balletSchoolMapPlace} from '../soloCivilianLandmarks.mjs';
import {aliDemiPlaces,aliDemiSurfaces} from '../shared/aliDemiRecreation.mjs';
import {EAST} from '../../tirana-east/data.mjs';
import {memo, useEffect, useMemo, useRef, useState} from 'react';
import type {PointerEvent as PE} from 'react';
import {WORLD} from '../shared/world.mjs';
import {TOPTANI_PARKING_ID,toptaniParkingPlace} from '../../tirana-city-source/toptaniParking.mjs';
import {NEIGHBOURHOOD} from '../../tirana-neighbourhood/data.mjs';
import type {State,Point} from '../shared/engine.mjs';
import {fitView, constrainView, panView, zoomView, screenPoint, inBounds, readFavorites, writeFavorites, MAX_FAVORITES} from './mapCore.mjs';
import './map.css';
import {TABAKEVE_MAP_PLACE} from './tabakeveNavigation.mjs';
import {createMapGeometryIndex,featureBounds,mapCellWindow} from './viewportGeometry.mjs';
import {NavigationGuidance} from './NavigationGuidance';
import {cityEconomySites} from '../street-career/cityEconomyCatalog.mjs';
import {nearbyServices,formatRouteDistance} from './navigationGuidance.mjs';
import {SatelliteLayer, SatelliteCredit} from './SatelliteLayer';
import {atlasPin} from './atlasExtent.mjs';
import {civicSites,referenceLinks,unproject,REFERENCES,project} from '../../tirana-expansion/geography.mjs';
export type Place = Point & {bus?:boolean;group?:string;id?:string; name:string; available?:boolean;category?:'weapon'|'bank'|'property'|'atm'|'finance'|'central'|'facility';atm?:boolean};
export type MapJob = {id:string;name:string;detail:string;available:boolean;completed:boolean;active:boolean;point?:Point};
type MapTask = {name:string;detail:string;point?:Point;followStopId?:string};
type Props = {jobs?:MapJob[];onStartJob?:(id:string)=>void;task?:MapTask;extraTasks?:MapTask[];player?:Point & {heading:number};state:State|null;route:Point[];large?:boolean;destination?:Place|null;onDestination?:(p:Place|null,followStopId?:string)=>void;routeNotice?:string};
type View = {x:number;z:number;w:number;h:number};
// The explorer, route targets and playable city share one urban boundary.
const ATLAS_BOUNDS = WORLD.bounds;
const TOPTANI_PARKING = toptaniParkingPlace(WORLD);
const ALI_DEMI_RECREATION = aliDemiSurfaces(WORLD.origin);
const MAP_LANDMARKS = [...WORLD.landmarks, ...aliDemiPlaces(WORLD.origin), TABAKEVE_MAP_PLACE];
const economyPlaces:Place[]=cityEconomySites(WORLD).map(site=>({id:site.id,name:site.name,x:site.entrance.x,z:site.entrance.z,available:true,category:site.kind==='bank'?'bank':'property'}));
function storage() { try {return window.localStorage;} catch {return undefined;} }
const path = (points:number[][]) => points.length ? `M${points.map(p=>p.join(',')).join('L')}Z` : '';
const ringDirection=(p:number[][],positive:boolean)=>{
 const area=p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1];},0);
 return (area>0)===positive?p:[...p].reverse();
};
const createIndex = () => ({
  building:createMapGeometryIndex(WORLD.buildings,b=>featureBounds(b.p)),
  road:createMapGeometryIndex(WORLD.roads,r=>featureBounds([r.a,r.b]))
});
let geometryIndex: ReturnType<typeof createIndex>|undefined;
const Geometry = memo(function Geometry({region}:{region:string}) {
  const cells=useMemo(()=>region.split(',').map(Number) as ReturnType<typeof mapCellWindow>,[region]);
  const index=geometryIndex??=createIndex();
  const paths=useMemo(()=>({
    buildings:index.building(cells).map(b=>path(ringDirection(b.p,true))+(b.holes??[]).map((h:number[][])=>path(ringDirection(h,false))).join('')).join(''),
    parks:[...WORLD.parks,ALI_DEMI_RECREATION.park].map(path).join(''),
    areas:[...WORLD.areas,ALI_DEMI_RECREATION.skate].map(path).join(''),
    sports:ALI_DEMI_RECREATION.pitches.map(path).join(''),
    water:WORLD.water.filter(p=>Array.isArray(p)).map(p=>path(p as number[][])).join('')+NEIGHBOURHOOD.water.flatMap(w=>w.polygons??[]).map(p=>path(p.outer)+p.holes.map(path).join('')).join(''),
    roads:index.road(cells).reduce((out,r)=>{const key=`${r.walk?'walk':'road'}:${r.w}`;out[key]=(out[key]||'')+`M${r.a.join(',')}L${r.b.join(',')}`;return out;},{} as Record<string,string>)
  }),[index,cells]);
  return <g aria-hidden="true"><path d={paths.parks} fill="#274b3d" fillRule="evenodd"/><path d={paths.areas} fill="#455351"/><path d={paths.sports} fill="#537950" stroke="#91b684" strokeWidth=".6"/>
    <path d={paths.water} fill="#246c84" fillRule="evenodd"/>
    {WORLD.water.filter(p=>!Array.isArray(p)).map((p:any,i)=><polyline key={i} points={p.line.map((a:number[])=>a.join(',')).join(' ')} fill="none" stroke="#246c84" strokeWidth={p.width}/>)}
    <path d={paths.buildings} fill="#465d66" fillRule="nonzero" stroke="#677b82" strokeWidth=".5"/>
    {Object.entries(paths.roads).map(([key,d])=><path key={key} d={d} fill="none" stroke={key.startsWith('walk')?'#78958a':'#bbc3b5'} strokeWidth={Number(key.split(':')[1])} strokeLinecap="round"/>)}</g>;
});
function Markers({player,state,route,scale,destination}:Props & {scale:number}) {
  return <g>{TOPTANI_PARKING&&<g transform={`translate(${TOPTANI_PARKING.x} ${TOPTANI_PARKING.z}) scale(${scale})`} aria-label={TOPTANI_PARKING.name}>
    <rect x="-8" y="-8" width="16" height="16" rx="3" fill="#3283bd" stroke="#e1f1fd" strokeWidth="1.2"/><text y="4" textAnchor="middle" fill="white" fontSize="11" fontWeight="bold">P</text><title>{TOPTANI_PARKING.name}</title>
  </g>}{economyPlaces.map(place=><g key={place.id} transform={`translate(${place.x} ${place.z}) scale(${scale})`}><rect x="-9" y="-9" width="18" height="18" rx="4" fill={place.category==='bank'?'#f3c86c':'#b9b8ff'} stroke="#142a30" strokeWidth="1.5"/><text y="4" textAnchor="middle" fill="#142a30" fontSize="12" fontWeight="bold">{place.category==='bank'?'B':'H'}</text><title>{place.name}</title></g>)}{[...(state?.helicopters||[state?.helicopter]),state?.jet].filter(Boolean).map(a=>a&&<g key={a.id} transform={`translate(${a.kind==='helicopter'&&!a.pilot?a.stairX:a.x} ${a.kind==='helicopter'&&!a.pilot?a.stairZ:a.z}) scale(${scale})`}><circle r="9" fill="#97dce4" stroke="#142a30" strokeWidth="2"/><text y="4" textAnchor="middle" fill="#142a30" fontSize="12" fontWeight="bold">{a.kind==='jet'?'J':'H'}</text><title>{a.kind==='jet'?'Fighter jet':'Helicopter access'}</title></g>)}{route.length>1&&<polyline points={route.map(p=>`${p.x},${p.z}`).join(' ')} fill="none" stroke="#d8fa69" strokeWidth={3*scale} strokeLinejoin="round"/>}
    {state?.cars.filter(c=>!c.driver).map(c=><rect key={c.id} x={c.x-3*scale} y={c.z-5*scale} width={6*scale} height={10*scale} fill="#80cad6"/>)}
    {state&&Object.values(state.players).map(p=><circle key={p.id} cx={p.x} cy={p.z} r={4*scale} fill="#f49268"/>)}
    {state&&<>{(state.shops??(state.shop?[state.shop]:[])).map(s=><g key={s.id||s.name} transform={`translate(${s.x} ${s.z}) scale(${scale})`} aria-label={`Weapons · ${s.name}`}><circle r="11" fill="#d8fa69" stroke="#142a30" strokeWidth="1.5"/><path d="M-7 -5H7V-1H1L-1 1L-2 7H-6L-4 0H-7Z M0 0V3H3V0" fill="#142a30" stroke="#142a30" strokeWidth="1"/><title>WEAPONS · {s.name}</title></g>)}{state.traffic.filter(c=>c.model==='tirana-bus').map(c=><rect key={c.id} x={c.x-3*scale} y={c.z-6*scale} width={6*scale} height={12*scale} fill="#64cc8a"><title>{c.routeName}</title></rect>)}
      {state.units.map(u=><circle key={u.id} cx={u.x} cy={u.z} r={4*scale} fill={u.model==='military-suv'?'#e0ac59':'#60adff'}/>)}
      {state.npcs.filter(n=>n.kind==='gang'&&n.health>0).map(n=><circle key={n.id} cx={n.x} cy={n.z} r={3*scale} fill={'#f77b6a'}/>)}</>}
    {destination&&<g><circle cx={destination.x} cy={destination.z} r={8*scale} fill="#ed9168" stroke="#fff" strokeWidth={2*scale}/><circle cx={destination.x} cy={destination.z} r={2*scale} fill="#fff"/></g>}
    {player&&<g transform={`translate(${player.x} ${player.z}) rotate(${(-player.heading*180)/Math.PI})`}><circle r={10*scale} fill="#d8fa69" opacity=".25"/><path d={`M0 ${-9*scale}L${6*scale} ${7*scale}L0 ${4*scale}L${-6*scale} ${7*scale}Z`} fill="#f2ffcd" stroke="#12282f" strokeWidth={scale}/></g>}
  </g>;
}
export function CityMap(props:Props) {
  if(props.large)return <ExplorerMap {...props}/>;
  const p=props.player, view=p?{x:p.x-120,z:p.z-120,w:240,h:240}:{x:-150,z:0,w:300,h:300};
  const v=`${view.x} ${view.z} ${view.w} ${view.h}`;
  return <div className="ts-minimap"><svg viewBox={v} aria-label="Tirana minimap, north up"><Geometry region={mapCellWindow(view).join(',')}/><Markers {...props} scale={1}/></svg><span className="ts-north">N</span></div>;
}
function ExplorerMap(props:Props) {
  const {player,destination,onDestination}=props;
  const [layer,setLayer]=useState<'map'|'satellite'|'relief'>('map'),[imageryError,setImageryError]=useState(false);
  const [serviceFilter,setServiceFilter]=useState('all');
  const svg=useRef<SVGSVGElement>(null), pointers=useRef(new Map<number,{x:number;y:number}>());
  const [view,setView]=useState<View>(()=>player?{x:player.x-450,z:player.z-450,w:900,h:900}:fitView(WORLD.bounds,1)), liveView=useRef(view), measured=useRef(false);
  const [width,setWidth]=useState(390),[selected,setSelected]=useState<Place|null>(destination||null),[tab,setTab]=useState('places');
  // Route ownership is selection intent, never a property of a saved place.
  const [followStopId,setFollowStopId]=useState<string>();
  const [favorites,setFavorites]=useState<Place[]>(()=>readFavorites(storage(),WORLD)),[saveMessage,setSaveMessage]=useState('');
  const gesture=useRef<{view:View;points:{x:number;y:number}[];moved:boolean;multi:boolean;label?:string}|null>(null);
  const change=(next:View)=>{liveView.current=next;setView(next);};
  useEffect(()=>{
    const el=svg.current;if(!el)return;
    const observer=new ResizeObserver(()=>{const r=el.getBoundingClientRect();if(!r.width||!r.height)return;setWidth(r.width);const v=liveView.current;const h=v.w*r.height/r.width;change(constrainView({...v,z:v.z+(v.h-h)/2,h},measured.current?ATLAS_BOUNDS:WORLD.bounds));measured.current=true;});
    observer.observe(el);
    const wheel=(e:WheelEvent)=>{e.preventDefault();const r=el.getBoundingClientRect();change(zoomView(liveView.current,Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.006),screenPoint(liveView.current,{x:e.clientX,y:e.clientY},r),ATLAS_BOUNDS));};
    el.addEventListener('wheel',wheel,{passive:false});
    return()=>{observer.disconnect();el.removeEventListener('wheel',wheel);};
  },[]);
  const basePlaces=useMemo<Place[]>(()=>{
    const list:Place[]=MAP_LANDMARKS.map(p=>({...p}));
    if(TOPTANI_PARKING)list.unshift(TOPTANI_PARKING);
    for(const ref of [...NEIGHBOURHOOD.districts,...EAST.districts].filter((p:any)=>/^(Kinostudio|Ali Demi|Kombinat|Lapraka|Sauk|Astir|Shkozë|Fresku)$/.test(p.name)))list.push({id:ref.id,name:ref.name,x:ref.point[0],z:ref.point[1],available:true});
    for(const site of civicSites(WORLD))if(!list.some(p=>p.name===site.name))list.push({id:site.id,name:site.name,x:site.x,z:site.z});
    const knownNames=new Set(list.map(p=>p.name));
    for(const b of WORLD.buildings)if(b.name?.trim()&&!knownNames.has(b.name)){
      knownNames.add(b.name);list.push({id:`building:${b.id}`,name:b.name,x:b.p.reduce((s,p)=>s+p[0],0)/b.p.length,z:b.p.reduce((s,p)=>s+p[1],0)/b.p.length});
    }
    const ids=new Set(list.map(p=>p.id));
    const ballet=balletSchoolMapPlace(WORLD,list);
    if(ballet)list.push(ballet);
    for(const p of [...NEIGHBOURHOOD.districts,...EAST.districts,...NEIGHBOURHOOD.places,...EAST.places])if(p.name?.trim()&&!ids.has(p.id)){list.push({id:p.id,name:p.name,x:p.point[0],z:p.point[1]});ids.add(p.id);}
    return list.filter(p=>!replacesOldPlace(p.id)&&!retiredShopPlace(p)&&inBounds(p,WORLD.bounds));
  },[]);
  const services=useMemo<Place[]>(()=>{
    const shops=props.state?.shops||(props.state?.shop?[props.state.shop]:[]);
    return [...shops.map(s=>({id:s.id||`shop:${s.x}:${s.z}`,name:`Weapons · ${s.name}`,x:s.x,z:s.z+3,available:true,category:'weapon' as const})),...economyPlaces];
  },[props.state?.shops,props.state?.shop]);
  const places=useMemo<Place[]>(()=>[...services,...basePlaces.filter(p=>!services.some(s=>s.id===p.id)),...mappedBankPlaces],[services,basePlaces]);
  const nearest=nearbyServices<Place>([...services,...mappedBankPlaces].filter(p=>serviceFilter==='all'||p.category===serviceFilter||
    (serviceFilter==='atm'&&p.atm)),player,6);
  const pinFilter=tab==='nearby'?serviceFilter:'all';
  const retail=useShopAtlas(WORLD,places,favorites,tab,view,width,MAP_LANDMARKS,player,selected);
  const cashPins=useMemo(()=>bankPins(view,view.w/width,pinFilter),[view,width,pinFilter]);
  const pins=useMemo(()=>{
    const visible=retail.group?retail.pins:cashPins;
    return retail.activePin?[retail.activePin,...visible]:visible;
  },[retail.group,retail.pins,retail.activePin,cashPins]);
  const tasks=[...(props.task?[props.task]:[]),...(props.extraTasks??[])];
  const found=tab==='favorites'?favorites:retail.group?retail.visible.slice(0,40):places.slice(0,40);
  const streets=useMemo(()=>streetIndex(WORLD),[]);
  const activeStreet=selectedStreet(streets,selected);
  const region=mapCellWindow(view).join(',');
  const showNames=view.w/width<=4.5;
  const visibleRoads=useMemo(()=>{
    if(!showNames)return [];
    const index=geometryIndex??=createIndex();
    return index.road(region.split(',').map(Number) as ReturnType<typeof mapCellWindow>);
  },[region,showNames]);
  const select=(p:Place,taskStopId?:string)=>{setSelected(p);setFollowStopId(taskStopId);if(!inBounds(p,ATLAS_BOUNDS))return;pointers.current.clear();gesture.current=null;const v=liveView.current,w=Math.min(v.w,360),h=w*v.h/v.w;change(constrainView({x:p.x-w/2,z:p.z-h/2,w,h},ATLAS_BOUNDS));};
  const resetGesture=()=>{const points=[...pointers.current.values()];gesture.current=points.length?{view:{...liveView.current},points,moved:false,multi:points.length>1}:null;};
  const down=(e:PE<SVGSVGElement>)=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});const multi=!!gesture.current?.multi;resetGesture();
    if(gesture.current){
      if(multi)gesture.current.multi=true;
      if(e.target instanceof Element)gesture.current.label=e.target.getAttribute('data-street')??undefined;
    }
  };
  const move=(e:PE<SVGSVGElement>)=>{
    if(!pointers.current.has(e.pointerId)||!gesture.current)return;
    pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});const g=gesture.current,now=[...pointers.current.values()],r=e.currentTarget.getBoundingClientRect();
    if(now.length===1&&g.points.length===1){const dx=now[0].x-g.points[0].x,dy=now[0].y-g.points[0].y;if(Math.hypot(dx,dy)>5)g.moved=true;change(panView(g.view,dx,dy,r.width,r.height,ATLAS_BOUNDS));}
    else if(now.length>=2&&g.points.length>=2){g.multi=true;g.moved=true;const a=g.points,b=now,dist=(p:{x:number;y:number}[])=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),mid=(p:{x:number;y:number}[])=>({x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2});const before=mid(a),after=mid(b),anchor=screenPoint(g.view,before,r);const zoom=zoomView(g.view,dist(b)/Math.max(1,dist(a)),anchor,ATLAS_BOUNDS);change(panView(zoom,after.x-before.x,after.y-before.y,r.width,r.height,ATLAS_BOUNDS));}
  };
  const up=(e:PE<SVGSVGElement>,cancel=false)=>{
    const g=gesture.current;if(!pointers.current.has(e.pointerId))return;
    if(!cancel&&g&&!g.moved&&!g.multi){
      const p=screenPoint(liveView.current,{x:e.clientX,y:e.clientY},e.currentTarget.getBoundingClientRect());
      if(inBounds(p,ATLAS_BOUNDS)){
        setFollowStopId(undefined);
        const label=g.label?streets.keys.get(g.label):undefined;
        setSelected(atlasPin(mapPick(p,liveView.current.w/width,pins,retail.group?[...MAP_LANDMARKS,...services]:places,activeStreet,label),WORLD.bounds));
      }
    }
    pointers.current.delete(e.pointerId);resetGesture();if(gesture.current){gesture.current.moved=true;gesture.current.multi=true;}
  };
  const save=()=>{
    if(!selected)return;
    const existing=favorites.find(p=>Math.hypot(p.x-selected.x,p.z-selected.z)<1),id=selected.id||`pin:${Math.round(selected.x)}:${Math.round(selected.z)}`;
    if(!existing&&favorites.length>=MAX_FAVORITES){setSaveMessage(`Maximum ${MAX_FAVORITES} saved places.`);return;}
    const next=existing?favorites.map(p=>p===existing?{...selected,id:existing.id}:p):[...favorites,{...selected,id}];
    setFavorites(next);setSaveMessage(writeFavorites(storage(),next,WORLD)?'Saved on this device.':'Saved until this map closes; device storage is unavailable.');
  };
  const zoom=(factor:number)=>{const v=liveView.current;change(zoomView(v,factor,{x:v.x+v.w/2,z:v.z+v.h/2},ATLAS_BOUNDS));};
  const remove=(p:Place)=>{const next=favorites.filter(f=>f.id!==p.id);setFavorites(next);setSaveMessage(writeFavorites(storage(),next,WORLD)?'Removed from favourites.':'Storage is unavailable; removal applies until this map closes.');};
  const clearRoute=()=>{setFollowStopId(undefined);onDestination?.(null);};
  const scale=view.w/width;
  const fit=(bounds:readonly number[])=>{pointers.current.clear();gesture.current=null;change(fitView(bounds,view.w/view.h));};
  return <div className="ts-explorer-map">
    <NavigationGuidance route={props.route} player={player} destination={destination} onClear={clearRoute}/>
    <AtlasSearch key={tab+retail.group+(retail.group==='Buses'?retail.line:'')} group={retail.group} index={tab==='favorites'||retail.group?null:streets}
      list={tab==='favorites'?retail.saved:retail.search}
      anchor={player??{x:view.x+view.w/2,z:view.z+view.h/2}} select={select}/>
    <div className="ts-map-tabs ts-map-layers" role="group" aria-label="Map view"><button aria-pressed={layer==='map'} onClick={()=>setLayer('map')}>Map</button><button aria-pressed={layer==='satellite'} onClick={()=>{setImageryError(false);setLayer('satellite');}}>Satellite</button><button aria-pressed={layer==='relief'} onClick={()=>setLayer('relief')}>Relief</button><button onClick={()=>fit(ATLAS_BOUNDS)}>Whole map</button></div>
    <div className="ts-map-tabs" role="tablist" aria-label="Map activities">{['places','nearby','favorites','jobs','tasks'].map(t=><button key={t} role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{t==='favorites'?`Favorites (${favorites.length})`:t[0].toUpperCase()+t.slice(1)}</button>)}</div>
    {tab==='places'&&<ShopFilters group={retail.group} choose={retail.choose} line={retail.line} setLine={retail.setLine}/>}
    <div className="ts-map-viewport">
      <svg ref={svg} viewBox={`${view.x} ${view.z} ${view.w} ${view.h}`} preserveAspectRatio="none" role="application" aria-label="Interactive Tirana map. Drag to pan, pinch or use plus and minus to zoom. Tap to drop a pin." tabIndex={0}
        onPointerDown={down} onPointerMove={move} onPointerUp={e=>up(e)} onPointerCancel={e=>up(e,true)} onLostPointerCapture={e=>up(e,true)}
        onKeyDown={e=>{const delta=60;let next:View|undefined;if(e.key==='+'||e.key==='='){zoom(1.4);e.preventDefault();}else if(e.key==='-'){zoom(1/1.4);e.preventDefault();}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){const dx=e.key==='ArrowLeft'?-delta:e.key==='ArrowRight'?delta:0,dy=e.key==='ArrowUp'?-delta:e.key==='ArrowDown'?delta:0;next=panView(view,dx,dy,width,width*view.h/view.w,ATLAS_BOUNDS);change(next);e.preventDefault();}}}>
        <Geometry region={region}/>
        {layer==='relief'&&<TerrainMap/>}
        {layer==='satellite'&&!imageryError&&<SatelliteLayer view={view} width={width} onError={()=>setImageryError(true)}/>}
        <AtlasStreets index={streets} roads={visibleRoads} view={view} width={width} selected={activeStreet}
          landmarks={MAP_LANDMARKS} pins={pins} player={player} marker={selected}/>
        {MAP_LANDMARKS.map(p=><g key={p.id}><circle cx={p.x} cy={p.z} r={4*scale} fill="#f49268"/>{view.w<1100&&<text x={p.x+8*scale} y={p.z-7*scale} fontSize={11*scale} fill="#fff">{p.name}</text>}</g>)}
        {favorites.filter(p=>inBounds(p,ATLAS_BOUNDS)).map(p=><text key={p.id} x={p.x} y={p.z} textAnchor="middle" fontSize={17*scale} fill="#ffe19b">★</text>)}
        {!retail.group&&<BankPins pins={cashPins} scale={scale} filter={pinFilter}/>}
        {(retail.group||retail.activePin)&&<ShopPins pins={retail.pins} selected={retail.activePin} scale={scale}/>}
        <Markers {...props} scale={scale}/>
        {selected&&inBounds(selected,ATLAS_BOUNDS)&&<circle cx={selected.x} cy={selected.z} r={11*scale} fill="none" stroke="#fff" strokeWidth={2*scale}/>}
      </svg>
      <span className="ts-map-compass" aria-label="North is up">↑ N</span>
      <div className="ts-map-zoom"><button onClick={()=>zoom(1.5)} aria-label="Zoom in">+</button><button onClick={()=>zoom(1/1.5)} aria-label="Zoom out">−</button><button onClick={()=>{const v=liveView.current;if(player)change(constrainView({...v,x:player.x-v.w/2,z:player.z-v.h/2},ATLAS_BOUNDS));}} disabled={!player} aria-label="Centre on player">◎</button><button onClick={()=>fit(WORLD.bounds)} aria-label="Show whole city">▣</button></div>
      {layer==='relief'&&<TerrainKey/>}
      <span className="ts-map-scale">{Math.round(scale*70)} m<i aria-hidden="true"/></span>
    </div>
    {activeStreet&&selected&&<div className="tr-street-pick">
      <div><strong>{activeStreet.name}</strong><small>Tap the blue line to move your pin.</small></div>
      {onDestination&&player&&selected.available!==false&&<button disabled={!selected.name.trim()} onClick={()=>onDestination(selected)}>Route</button>}
    </div>}
    {layer==='relief'&&<TerrainCredit/>}
    {layer==='satellite'&&<SatelliteCredit failed={imageryError}/>}
    {tab==='nearby'&&<section className="ts-map-nearby" aria-label="Nearby services">
      <div className="ts-map-tabs" role="group" aria-label="Service type">{[['all','All'],['weapon','Weapons'],['bank','Banks'],['atm','ATMs'],['property','Homes']].map(([key,label])=><button key={key} aria-pressed={serviceFilter===key} onClick={()=>setServiceFilter(key)}>{label}</button>)}</div>
      {nearest.map(place=><div key={place.id}><button onClick={()=>select(place)}><strong>{place.name}</strong><small>{formatRouteDistance(place.distance)} away</small></button><button disabled={!onDestination} onClick={()=>{select(place);onDestination?.(place);}} aria-label={`Navigate to ${place.name}`}>Go</button></div>)}
      {!nearest.length&&<p>{player?'No services of this type nearby.':'Enter the city to find nearby services.'}</p>}
    </section>}
    {tab==='jobs'&&<div className="ts-map-jobs" role="tabpanel" aria-label="Jobs">{props.jobs?.map(job=><article key={job.id}><strong>{job.name}</strong><small>{job.active?'In progress':job.completed?'Completed · replay available':job.available?'Available':'Complete earlier jobs to unlock'}</small><p>{job.detail}</p><div><button disabled={!job.point} onClick={()=>job.point&&select({...job.point,name:job.name,id:job.id})}>Show location</button><button disabled={!job.available||job.active||!props.onStartJob||props.jobs?.some(j=>j.active)} onClick={()=>props.onStartJob?.(job.id)}>{job.active?'Active':job.completed?'Replay':'Start job'}</button></div></article>)}{!props.jobs?.length&&<p>Jobs are available in Street Career.</p>}</div>}
    {tab==='tasks'&&<div className="ts-map-jobs" role="tabpanel" aria-label="Tasks">{tasks.length?tasks.map(task=><article key={task.name}><strong>{task.name}</strong><p>{task.detail}</p>{task.point&&<button onClick={()=>task.point&&select({...task.point,name:task.name},task.followStopId)}>Show task</button>}</article>):<p>No active task. Choose a job to get started.</p>}</div>}
    {selected&&<section className="ts-map-selection" aria-label="Selected place">
      {retail.selected&&'lines' in retail.selected&&<PlatformDetails stop={retail.selected} select={select} key={retail.selected.id}/>}
      <ShopDetails shop={retail.byId.get(selected.id||'')}/>
      <input value={selected.name} maxLength={80} aria-label="Place name" onChange={e=>setSelected({...selected,name:e.target.value})}/>
      <div className={activeStreet?'tr-street-save':undefined}>{!activeStreet&&<button disabled={!onDestination||!selected.name.trim()||selected.available===false||selected.id===TOPTANI_PARKING_ID||!player} onClick={()=>onDestination?.(selected,followStopId)}>Set destination</button>}<button disabled={!selected.name.trim()} onClick={save}>★ Save favourite</button></div>
      {selected.id===TOPTANI_PARKING_ID&&<small>Parkim nëntokësor. Pika tregon qendrën Toptani, jo hyrjen për makina.</small>}
      {selected.available===false&&<small>This place is outside the current playable district. You can save it, but directions are unavailable.</small>}
      <small>{unproject(WORLD.origin,selected).latitude.toFixed(7)}° N · {unproject(WORLD.origin,selected).longitude.toFixed(7)}° E</small>
      <TerrainReading point={selected}/>
      <div className="ts-map-references"><a href={referenceLinks(WORLD.origin,selected).satellite} target="_blank" rel="noopener noreferrer">Satellite reference ↗</a><a href={referenceLinks(WORLD.origin,selected).streetView} target="_blank" rel="noopener noreferrer">Street View ↗</a><a href={referenceLinks(WORLD.origin,selected).openMap} target="_blank" rel="noopener noreferrer">OSM ↗</a></div>
      <small>Coordinates follow the game’s source map. Street View opens separately.</small>
    </section>}
    {destination&&<div className="ts-map-route-status"><span>To {destination.name}<small>{props.routeNotice}</small></span><button onClick={clearRoute}>Clear route</button></div>}
    <p className="ts-map-save-status" role="status">{saveMessage||'Drag to pan · Pinch to zoom · Tap a place or drop a pin'}</p>
    <div className="ts-map-place-list" hidden={tab!=='places'&&tab!=='favorites'} role="tabpanel">{found.map(p=><div key={p.id}><button onClick={()=>select(p)}>{p.name}{retail.group&&<small className="tr-shop-address">{p.bus?p.group:retail.byId.get(p.id||'')?.street}</small>}{p.available===false&&' · Outside district'}</button>{tab==='favorites'&&<button aria-label={`Remove ${p.name} from favourites`} onClick={()=>remove(p)}>×</button>}</div>)}{!found.length&&<p>{retail.group?'No matches in view. Move the map or zoom out.':'No places found.'}</p>}</div>
  </div>;
}

import {useMemo} from 'react';
import {streetLabel,type Road,type StreetIndex} from '../../tirana-city-source/streetAtlas.mjs';
import {mapCellWindow} from '../../tirana-city-source/viewportGeometry.mjs';
import {compassHeading,nearbyStreet,STREET_RANGE} from './playerLocation.mjs';
import {formatRouteDistance} from './navigationGuidance.mjs';
import type {Point} from './mapCore.mjs';
import './playerLocation.css';

type Props={
  player:Point&{heading:number};
  streets:StreetIndex;
  roads:(cells:ReturnType<typeof mapCellWindow>)=>Road[];
  following:boolean;
  toggle:()=>void;
};

export function PlayerLocation({player,streets,roads,following,toggle}:Props){
  // Query around the player even while browsing another part of the map.
  // The grid includes private, unnamed and out-of-bounds segments. Keep
  // only the exact rows retained by the atlas, including at cell borders.
  const cells=mapCellWindow({x:player.x-STREET_RANGE,z:player.z-STREET_RANGE,
    w:2*STREET_RANGE,h:2*STREET_RANGE}).join(',');
  const segments=useMemo(()=>roads(cells.split(',').map(Number) as ReturnType<typeof mapCellWindow>)
    .filter(r=>streets.keys.get(streetLabel(r))?.segments.includes(r)),[cells,roads,streets]);
  const nearest=useMemo(()=>nearbyStreet(segments,player),[segments,player.x,player.z]);
  const heading=compassHeading(player.heading);
  return <section className="ts-player-location" aria-label="Your location">
    {heading&&<svg width="30" height="30" viewBox="-15 -15 30 30" aria-hidden="true">
      <circle r="14" fill="#102c30" stroke="#658f77"/>
      <path d="M0 -10L7 8L0 5L-7 8Z" fill="#d8fa69" transform={`rotate(${-player.heading*180/Math.PI})`}/>
    </svg>}
    <div>
      <strong>{nearest?nearest.name:'Your position'}</strong>
      <small>{nearest?`Nearest street · ${formatRouteDistance(nearest.distance)}`:'No named street nearby'}
        {heading&&` · Facing ${heading}`}</small>
    </div>
    <button type="button" aria-label="Follow me" aria-pressed={following} onClick={toggle}>
      {following?'Following':'Follow me'}
    </button>
  </section>;
}

export function FollowMarker({player,scale}:{player:Point;scale:number}){
  return <g aria-label="Following player" pointerEvents="none" transform={`translate(${player.x} ${player.z}) scale(${scale})`}>
    <circle r="17" fill="#102c30" fillOpacity=".75" stroke="#102c30" strokeWidth="3"/>
    <circle r="16" fill="none" stroke="#d8fa69" strokeWidth="2"/>
  </g>;
}

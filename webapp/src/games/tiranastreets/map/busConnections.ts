import {platformDirectory,type Platform} from '../../tirana-street-life/platformDirectory';

type Point={x:number;z:number};
type Near={stop:Platform;distance:number};
export type Link={
  board:Near;
  exit:Near;
  ref:string;
  to:string;
  relation:number;
  mappedStops:number;
};

export type BusJourney={
  ref:string;
  to:string;
  stops:Platform[];
  start:Point;
  target:Point;
};

// The directory retains only known platforms in travel order. Slice the
// exact service we matched, stopping at this exit even on loop services.
export function busJourney({board,exit,ref,to,relation,mappedStops}:Link,start:Point,target:Point):BusJourney{
  const {byNode}=platformDirectory();
  const service=board.stop.lines.find(line=>line.relation===relation)!;
  const between=service.onward.slice(0,mappedStops-1).map(node=>byNode.get(node)!);
  return {ref,to,stops:[board.stop,...between,exit.stop],start:{x:start.x,z:start.z},target};
}

export const BUS_ACCESS_METRES=450;
const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
const access=(p:Link)=>p.board.distance+p.exit.distance;
const compare=(a:Link,b:Link)=>access(a)-access(b)||a.mappedStops-b.mappedStops||
  a.relation-b.relation||a.board.stop.node-b.board.stop.node||a.exit.stop.node-b.exit.stop.node;

// The stop directory contains ordered relations and membership-only badges.
// Never link platforms using a common badge, a shared name, or a guessed path.
export function busConnections(player:Point,target:Point&{id?:string;name?:string;available?:boolean}){
  const {stops,byId,byNode}=platformDirectory();
  const nearby:Near[]=[];
  const best=new Map<number,Link>();
  const direct=gap(player,target);
  if(!Number.isFinite(direct)||target.available===false)return {links:[],nearby};
  const platform=target.id&&byId.get(target.id);
  const exact=platform&&gap(platform,target)<1?platform:undefined;
  const ends=new Map<number,Near>();
  for(const stop of stops){
    const distance=gap(stop,target);
    if(distance>BUS_ACCESS_METRES)continue;
    const end={stop,distance};
    if(!exact||stop===exact)ends.set(stop.node,end);
    if(stop!==exact)nearby.push(end);
  }
  nearby.sort((a,b)=>a.distance-b.distance||a.stop.node-b.stop.node);
  for(const stop of stops){
    const distance=gap(player,stop);
    if(distance>BUS_ACCESS_METRES||distance>=direct)continue;
    const board={stop,distance};
    for(const {ref,to,relation,onward} of stop.lines){
      if(!relation||!to)continue;
      for(const [i,node] of onward.entries()){
        // A few source relations include extra loop members after a named
        // terminus. Don't suggest travelling past that point on this run.
        if(i&&byNode.get(onward[i-1])?.name===to)break;
        const exit=ends.get(node);
        if(!exit||exit.stop===stop||distance+exit.distance>=direct)continue;
        // The selected side of the road must also list this service.
        if(!exit.stop.lines.some(line=>line.ref===ref&&(!line.relation||line.relation===relation)))continue;
        const link={board,exit,ref,to,relation,mappedStops:i+1};
        const current=best.get(relation);
        if(!current||compare(link,current)<0)best.set(relation,link);
      }
    }
  }
  return {links:[...best.values()].sort(compare),nearby:nearby.slice(0,3)};
}

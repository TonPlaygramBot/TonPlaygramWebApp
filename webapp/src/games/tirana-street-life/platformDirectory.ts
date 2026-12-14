// © OpenStreetMap contributors, ODbL 1.0. The marker follows the actual
// game fixture, including the reviewed pavement offset at narrow streets.
import {STREET_LIFE} from './registry.mjs';
import {TRANSIT_SITES} from './transitSites';
import {CENTRAL_LINES,DESTINATIONS,PLATFORMS,ACCESSIBLE_PLATFORMS} from './transitBoards.mjs';
import {DIAGRAM_LINES} from './transitDiagramData';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';

export type Service={ref:string;to?:string;relation?:number;onward:number[]};
export type Platform={
 id:string;node:number;name:string;x:number;z:number;bus:true;available?:boolean;group:string;keywords:string;
 shelter:boolean;bench:boolean;accessible:boolean;lines:Service[];
};

const compare=new Intl.Collator('en',{numeric:true}).compare;
const ordered=new Map(DIAGRAM_LINES.map(line=>[line[0],line]));
function lineAt(node:number,name:string,ref:string,central:boolean):Service {
 const badge={ref,onward:[]};
 // For central boards we only have the ordered platform lists. An ambiguous
 // direction, a loop terminal, or a membership-only list keeps its badge.
 let relation:number|undefined;
 if(central){
  const candidates=DIAGRAM_LINES.filter(([,line,ids])=>line===ref&&ids.includes(node));
  if(candidates.length!==1)return badge;
  relation=candidates[0][0];
 }else{
  // Reuse the direction already verified for this exact northern board.
  relation=PLATFORMS[node]?.[0].find(id=>DESTINATIONS[id]?.[0]===ref);
 }
 if(!relation)return badge;
 const to=DESTINATIONS[relation]?.[1];
 if(!to||to===name)return badge;
 const ids=ordered.get(relation)?.[2];
 if(!ids)return central?badge:{ref,to,relation,onward:[]};
 const from=ids.lastIndexOf(node);
 if(from<0||from===ids.length-1)return badge;
 return {ref,to,relation,onward:ids.slice(from+1)};
}

function makeDirectory(){
 const stops:Platform[]=[],byId=new Map<string,Platform>(),byNode=new Map<number,Platform>();
 const refs=new Set<string>();
 function add(node:number,x:number,z:number,name:string,routes:string,shelter:boolean,bench:boolean,central=false){
  if(!pointInUrbanBounds({x,z},central?4:0)||byNode.has(node))return;
  const labels=routes.split(' ').filter(Boolean).sort(compare);
  const lines=labels.map(ref=>lineAt(node,name,ref,central));
  for(const ref of labels)refs.add(ref);
  const id='bus:'+node;
  const keywords=['bus autobus urban stacion stacione stacioni autobusi linja',...labels,...lines.map(l=>l.to)].join(' ');
  const group=labels.length?'Bus · '+labels.join(' · '):'Bus stop';
  const p:Platform={id,node,x,z,name,bus:true,group,keywords,shelter,bench,
    accessible:ACCESSIBLE_PLATFORMS.has(node),lines};
  stops.push(p);byId.set(id,p);byNode.set(node,p);
 }
 for(const s of STREET_LIFE.stops){
  const node=Number(s.id.split('/')[1]);
  add(node,s.x,s.z,s.name,CENTRAL_LINES[node]??'',s.shelter,s.bench,true);
 }
 for(const [node,x,z,,type,name,info,seat] of TRANSIT_SITES)if(type!=='rack'){
  add(node,x,z,name,String(info),type==='shelter',type==='shelter'&&!!seat);
 }
 // Preserve ordering, but offer only platforms that can actually be
 // selected in this city. These are later stops, not a road polyline.
 for(const stop of stops)for(const line of stop.lines){
  line.onward=Array.from(new Set(line.onward.filter(id=>byNode.has(id))));
 }
 return {stops,byId,byNode,refs:Array.from(refs).sort(compare)};
}
let archive:ReturnType<typeof makeDirectory>|undefined;
export function platformDirectory(){
 return archive??=makeDirectory();
}

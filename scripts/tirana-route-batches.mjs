/** Plan human street-level comparisons across both game worlds. No imagery fetching. */
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {auditInventory} from './tirana-street-coverage.mjs';

const cmp=(a,b)=>a<b?-1:a>b?1:0;
const clean=x=>x.normalize('NFC').trim().toLocaleLowerCase('sq');
const MATCH='both';
const dispatchSchema=1;

export function buildTiranaRouteBatches(streets,racing,{count=24}={}){
 if(!Number.isInteger(count)||count<1||count>100)throw Error('batch count must be 1–100');
 if(!Array.isArray(streets?.origin)||streets.origin.length!==2||
    !streets.origin.every(Number.isFinite)||JSON.stringify(streets.origin)!==JSON.stringify(racing?.origin)){
  throw Error('World origins must match before classifying routes');
 }
 const first=auditInventory(streets),second=auditInventory(racing);
 const bySegment=new Map();
 for(const [world,inv] of [['streets',first],['racing',second]]){
  for(const s of inv.segments){
   let item=bySegment.get(s.id);
   if(!item){
    item={id:s.id,names:new Set(),sourceIds:new Set(),a:s.a,b:s.b,cell:s.cell,
      meters:s.meters,worlds:new Set()};
    bySegment.set(s.id,item);
   }
   item.worlds.add(world);
   for(const n of s.names)item.names.add(n);
   for(const source of s.sourceIds)item.sourceIds.add(source);
  }
 }
 // Observed aliases on an identical segment stay in one work packet, so
 // the same road is not sent to two reviewers under alternate street labels.
 const parent=new Map();
 function root(label){
  if(!parent.has(label))parent.set(label,label);
  let current=label;
  while(parent.get(current)!==current)current=parent.get(current);
  while(label!==current){const preceding=parent.get(label);parent.set(label,current);label=preceding;}
  return current;
 }
 for(const item of bySegment.values()){
  const aliases=[...item.names].map(clean).sort(cmp);
  for(const alias of aliases.slice(1)){
   const a=root(aliases[0]),b=root(alias);
   if(a!==b)parent.set(a<b?b:a,a<b?a:b);
  }
 }
 const groups=new Map();
 const totals={segments:bySegment.size,both:0,streets:0,racing:0,visualVerified:0,runtimeVerified:0};
 for(const item of bySegment.values()){
  const names=[...item.names].sort(cmp), key=names.length?'named:'+root(clean(names[0])):'unnamed:'+item.cell;
  if(!groups.has(key))groups.set(key,{key,names:new Set(),cells:new Set(),segments:[],meters:0,both:0,streets:0,racing:0});
  const g=groups.get(key), scope=item.worlds.size===2?MATCH:[...item.worlds][0];
  for(const name of names)g.names.add(name);
  g.cells.add(item.cell);g.meters+=item.meters;g[scope]++;totals[scope]++;
  g.segments.push({id:item.id,sourceIds:[...item.sourceIds].sort(cmp),cell:item.cell,a:item.a,b:item.b,
    scope,streetView:{left:'pending',right:'pending'},runtime:'pending'});
 }
 const planar=[...groups.values()].map(g=>({
  ...g,names:[...g.names].sort(cmp),cells:[...g.cells].sort(cmp),
  segments:g.segments.sort((a,b)=>cmp(a.cell,b.cell)||cmp(a.id,b.id))
 }));
 const batches=Array.from({length:count},(_,i)=>({id:i+1,named:0,unnamed:0,segments:0,meters:0,routes:[]}));
 for(const route of planar.sort((a,b)=>b.segments.length-a.segments.length||cmp(a.key,b.key))){
  let target=batches[0];
  for(const other of batches)if(other.segments<target.segments)target=other;
  target.routes.push(route);target.segments+=route.segments.length;target.meters+=route.meters;
  if(route.names.length)target.named++;else target.unnamed++;
 }
 // Verify both disjoint ownership and completeness against the actual source union.
 const assigned=new Set();
 for(const batch of batches){
  for(const route of batch.routes){
   for(const segment of route.segments){
    if(!bySegment.has(segment.id)||assigned.has(segment.id))throw Error('Invalid segment assignment: '+segment.id);
    assigned.add(segment.id);
   }
  }
 }
 if(assigned.size!==bySegment.size)throw Error('Unassigned source segments in dispatch');
 // Hash the entire snapshot, including scope and source IDs, so lanes from
 // different snapshots/counts cannot silently be coordinated together.
 const planId=createHash('sha256').update(JSON.stringify([dispatchSchema,streets.origin,batches])).digest('hex');
 for(const batch of batches)batch.assignmentId=planId+':'+batch.id;
 return {dispatchSchema,planId,origins:streets.origin,totals:{...totals,routeGroups:planar.length,
   namedGroups:planar.filter(g=>g.names.length).length,
   distinctLabels:new Set(planar.flatMap(g=>g.names.map(clean))).size},batches};
}
export function selectTiranaReviewLane(plan,id,expectedPlanId){
 if(expectedPlanId!==undefined&&plan.planId!==expectedPlanId)throw Error('Dispatch snapshot differs from expected plan');
 if(!Number.isInteger(id)||id<1||id>plan.batches.length)throw Error('lane must be 1–'+plan.batches.length);
 return {dispatchSchema:plan.dispatchSchema,planId:plan.planId,origins:plan.origins,lane:plan.batches[id-1]};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2);
 const allowed=/^--(?:summary|batches=\d+|lane=\d+|expect-plan=[a-f0-9]{64})$/;
 const options=new Set(args.map(a=>a.split('=')[0]));
 if(args.some(a=>!allowed.test(a))||options.size!==args.length||
    (options.has('--summary')&&options.has('--lane'))||
    (options.has('--expect-plan')&&!options.has('--lane'))){
  throw Error('Use --batches=N with --summary or --lane=N [--expect-plan=SHA256]');
 }
 const [{WORLD:streets},{WORLD:racing}]=await Promise.all([
  import('../webapp/src/games/tiranastreets-november/shared/world.mjs'),
  import('../webapp/src/games/tiranastreets/shared/world.mjs')
 ]);
 const plan=buildTiranaRouteBatches(streets,racing,{count:Number(args.find(a=>a.startsWith('--batches='))?.split('=')[1]??24)});
 if(options.has('--lane')){
  const id=Number(args.find(a=>a.startsWith('--lane=')).slice('--lane='.length));
  const expected=args.find(a=>a.startsWith('--expect-plan='))?.slice('--expect-plan='.length);
  process.stdout.write(JSON.stringify(selectTiranaReviewLane(plan,id,expected))+'\n');
 }else{
  if(args.includes('--summary'))plan.batches=plan.batches.map(({routes,...rest})=>rest);
  process.stdout.write(JSON.stringify(plan)+'\n');
 }
}

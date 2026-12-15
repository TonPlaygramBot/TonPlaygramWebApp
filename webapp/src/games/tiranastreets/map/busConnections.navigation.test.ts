// @vitest-environment node
import {expect,it,vi} from 'vitest';
import {busConnections,busJourney} from './busConnections';
import {platformDirectory} from '../../tirana-street-life/platformDirectory';
import {DIAGRAM_LINES} from '../../tirana-street-life/transitDiagramData';

// Read the real central stop registry without loading its tree layer.
vi.mock('../../tirana-street-life/registry.mjs',()=>import('../../tirana-street-life/streetLifeData.mjs'));

const {byNode,stops}=platformDirectory();
const piramidaNorth=byNode.get(3983790103)!;
const piramidaSouth=byNode.get(3983794253)!;
const nine=byNode.get(5295459711)!;
const museum=byNode.get(4437431032)!;

it('matches the exact direction on both sides of Piramida even with custom saved names',()=>{
  const player={x:55,z:520};
  const {links}=busConnections(player,{...nine,name:'My appointment'});
  expect(links[0]).toMatchObject({board:{stop:piramidaNorth},exit:{stop:nine},ref:'L2',to:'Barrikadat'});
  expect(links.some(l=>l.board.stop===piramidaSouth)).toBe(false);
  const south=busConnections(museum,piramidaSouth).links.find(l=>l.ref==='L2')!;
  expect(south.to).toContain('TEG');
  expect(south.board.stop).toBe(museum);
  expect(south.exit.stop).toBe(piramidaSouth);
  expect(busConnections(museum,piramidaNorth).links.some(l=>l.ref==='L2')).toBe(false);
});

it('ranks direct options by access gaps for ordinary pins and returns each direction at most once',()=>{
  const start={x:55,z:520},pin={x:218,z:-220};
  const {links}=busConnections(start,pin);
  expect(links.length).toBeGreaterThan(1);
  expect(links[0].board.stop).toBe(piramidaNorth);
  expect(links[0].exit.stop).toBe(nine);
  expect(links[0].exit.distance).toBeCloseTo(Math.hypot(pin.x-nine.x,pin.z-nine.z));
  const access=links.map(l=>l.board.distance+l.exit.distance);
  expect(access).toEqual([...access].sort((a,b)=>a-b));
  expect(new Set(links.map(l=>l.relation)).size).toBe(links.length);
});

it('keeps each option on a single ordered service and respects real mapped stop positions citywide',()=>{
  let checked=0;
  const ordered=new Map(DIAGRAM_LINES.map(([id,,nodes])=>[id,nodes]));
  for(let i=0;i<stops.length;i++){
    const start=stops[i];
    const finish=stops[(i*13+19)%stops.length];
    const {links,nearby}=busConnections(start,{x:finish.x,z:finish.z});
    expect(nearby.length).toBeLessThanOrEqual(3);
    for(const link of links){
      const sequence=ordered.get(link.relation)!;
      const board=link.board.stop,exit=link.exit.stop;
      const first=sequence.lastIndexOf(board.node);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(sequence.indexOf(exit.node,first+1)).toBeGreaterThan(first);
      const journey=busJourney(link,start,finish);
      expect(journey.stops[0]).toBe(board);
      expect(journey.stops.at(-1)).toBe(exit);
      expect(journey.stops).toHaveLength(link.mappedStops+1);
      let cursor=first;
      for(const stop of journey.stops.slice(1)){
        expect(stop).toBe(byNode.get(stop.node));
        const next=sequence.indexOf(stop.node,cursor+1);
        expect(next).toBeGreaterThan(cursor);
        cursor=next;
      }
      expect(board).toBe(byNode.get(board.node));
      expect(exit).toBe(byNode.get(exit.node));
      expect(link.board.distance).toBeLessThanOrEqual(450);
      expect(link.exit.distance).toBeLessThanOrEqual(450);
      expect(link.board.distance+link.exit.distance).toBeLessThan(Math.hypot(start.x-finish.x,start.z-finish.z));
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(30);
});

it('never guesses missing orders, connections past a terminal, or platform alternatives for unavailable pins',()=>{
  const badgeOnly=byNode.get(5291859724)!;
  expect(badgeOnly.lines).toEqual([{ref:'L11',onward:[]}]);
  expect(busConnections(badgeOnly,byNode.get(4316949918)!).links.some(l=>l.board.stop===badgeOnly)).toBe(false);
  const tuneli=byNode.get(14003758156)!;
  expect(busConnections(piramidaNorth,tuneli).links.some(l=>l.ref==='L2')).toBe(false);
  expect(busConnections(nine,nine).links).toEqual([]);
  expect(busConnections(nine,nine).nearby.every(n=>n.stop!==nine)).toBe(true);
  expect(busConnections(nine,{...museum,available:false})).toEqual({links:[],nearby:[]});
  expect(busConnections({x:NaN,z:0},museum)).toEqual({links:[],nearby:[]});
  expect(busConnections(nine,{x:-4950,z:-3400})).toEqual({links:[],nearby:[]});
});

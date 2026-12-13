import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {guideArrow,guideNetwork,guideRoute} from '../webapp/src/games/tirana-street-detail/guideSignsCore.mjs';
import {guideTargets} from '../webapp/src/games/tirana-street-detail/guideSignsTargets.mjs';
import {guideClearance} from '../webapp/src/games/tirana-street-detail/guideSignsCompile.mjs';
import {GUIDE_SIGNS} from '../webapp/src/games/tirana-street-detail/guideSignsData.mjs';
import {STREET_NAMES} from '../webapp/src/games/tirana-street-detail/streetNameData.mjs';
import {JUNCTION_NAMES} from '../webapp/src/games/tirana-street-detail/junctionNameData.mjs';
import {URBAN_SIGNS} from '../webapp/src/games/tirana-street-detail/urbanSignsData.mjs';

const distance=(a,b)=>Math.hypot(a[1]-b[1],a[2]-b[2]);
test('guide directions respect the driver’s right and exclude uncertain forks, reverse, closed and private links',()=>{
  const north={x:0,z:-1};
  assert.equal(guideArrow(north,{x:1,z:0}),1);
  assert.equal(guideArrow(north,{x:-1,z:0}),-1);
  assert.equal(guideArrow(north,north),0);
  assert.equal(guideArrow(north,{x:.6,z:-.8}),null);
  assert.equal(guideArrow(north,{x:0,z:1}),null);
  const nodes=[[0,0],[1,0],[2,0],[3,0],[4,0],[5,0],[6,0],[7,0]];
  const edges=nodes.slice(1).map((_,i)=>[i,i+1]);
  const flags=[{},{},{oneway:-1},{access:'private'},{walk:true},{tags:{motor_vehicle:'no'}},{cycle:true}];
  const roads=edges.map(([i,j])=>({a:nodes[i],b:nodes[j],w:6,...flags[i]}));
  const g=guideNetwork({roads,graph:{nodes,edges,directions:[1,-1,0,0,0,0,0]}});
  assert.deepEqual(g.outgoing.map(links=>links.map(l=>l.to)),[[1],[],[1],[2],[],[],[],[]]);
});

test('each guide faces a legal approach, avoids other street furniture and sits before its decision point',()=>{
  const g=guideNetwork(WORLD),clear=guideClearance();
  const ids=new Set(),regions=new Set(),roads=new Set();
  for(const row of GUIDE_SIGNS){
    const [id,x,z,yaw,a,b]=row,[from,to]=id.split('>').map(Number);
    const approach=g.incoming[to].find(e=>e.from===from);
    assert.ok(approach,id);
    assert.ok(!ids.has(to),id);ids.add(to);
    regions.add(Math.sign(x)+','+Math.sign(z));roads.add(approach.r.name);
    assert.notEqual(a[0],b[0]);assert.notEqual(a[1],b[1]);
    const dx=-Math.sin(yaw),dz=-Math.cos(yaw);
    assert.ok(dx*approach.x+dz*approach.z>.99,id);
    const ex=g.nodes[to][0]-x,ez=g.nodes[to][1]-z;
    const ahead=ex*dx+ez*dz;
    assert.ok(ahead>9&&ahead<33&&ez*dx-ex*dz<0,id);
    assert.ok(clear(x,z),id);
    assert.ok(JUNCTION_NAMES.every(p=>distance(p,row)>=4),id);
    assert.ok(STREET_NAMES.every(p=>distance(p,row)>=4),id);
    assert.ok(URBAN_SIGNS.every(p=>distance(p,row)>=4),id);
    assert.ok(GUIDE_SIGNS.every(p=>p===row||distance(p,row)>=135),id);
  }
  assert.equal(regions.size,4);assert.ok(roads.size>240);
});

test('every arrow leads along a continuous permitted route to its named archived target',()=>{
  const graph=guideNetwork(WORLD);
  const destinations=new Map();
  for(const [id,,,yaw,a,b] of GUIDE_SIGNS){
    const node=Number(id.split('>')[1]),forward={x:-Math.sin(yaw),z:-Math.cos(yaw)};
    for(const [name,direction,kind] of [a,b]){
      const exits=graph.outgoing[node].filter(e=>guideArrow(forward,e)===direction);
      assert.equal(exits.length,1,id+' '+name);
      if(!destinations.has(name))destinations.set(name,[]);
      destinations.get(name).push({node,exit:exits[0].to,kind});
    }
  }
  const targets=guideTargets(WORLD);
  let links=0;
  for(const [name,starts] of destinations){
    const target=targets.find(t=>t.name===name);
    assert.ok(target,name);
    const {next,costs,goals}=guideRoute(graph,target);
    for(const {node,exit,kind} of starts){
      assert.equal(kind,target.kind);
      assert.equal(next[node],exit,name+' '+node);
      let at=node;
      while(next[at]>=0){
        const leg=graph.outgoing[at].find(e=>e.to===next[at]);
        assert.ok(leg,name);
        assert.ok(costs[leg.to]<costs[at],name);
        assert.ok(Math.abs(leg.length+costs[leg.to]-costs[at])<1e-6,name);
        at=leg.to;links++;
      }
      assert.ok(goals.includes(at),name);
      if(target.road)assert.ok(graph.outgoing[at].some(e=>e.r.name===target.road));
      else assert.ok(Math.hypot(graph.nodes[at][0]-target.point[0],graph.nodes[at][1]-target.point[1])<120);
    }
  }
  assert.ok(destinations.size>=40);
  console.log(GUIDE_SIGNS.length,'boards',destinations.size,'destinations',links,'connected edges checked');
});

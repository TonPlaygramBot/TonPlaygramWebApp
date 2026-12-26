import test from 'node:test';import assert from 'node:assert/strict';
import {LANE,PIN_LAYOUT} from '../webapp/src/games/bowling-royale/bowlingCore.mjs';
import {BOWLING_DISPLAY as D,BOWLING_METRIC_PIN_PROFILE as P,displayLaneX as X,displayLaneZ as Z,BOWLING_VENUE as V,sampleBowlingReturn as R} from '../webapp/src/games/bowling-royale/bowlingVenueLayout.mjs';
import {sampleBowlingPinFall} from '../webapp/src/games/bowling-royale/bowlingMotion.mjs';
const eq=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,[a,b]);
test('lanes, pins and ball map metre for metre from solver',()=>{
 eq(D.laneWidth,1.054);eq(D.approachLength,5);eq(D.ballRadius,.108);eq(Math.max(...P.map(p=>p[0])),LANE.pinRadius);eq(Math.max(...P.map(p=>p[1])),.38);
 eq(Z(0)-Z(LANE.pinDeckZ),18.288);eq(X(.527)-X(-.527),1.054);
 for(let i=0;i<PIN_LAYOUT.length;i++)for(let j=i+1;j<PIN_LAYOUT.length;j++){const a=PIN_LAYOUT[i],b=PIN_LAYOUT[j];eq(Math.hypot(X(a.x)-X(b.x),Z(a.z)-Z(b.z)),Math.hypot(a.x-b.x,a.z-b.z));}
});
test('metric fallen pins contact deck without penetration',()=>{
 for(let i=0;i<=100;i++){
  const p=sampleBowlingPinFall({x:1,z:0,axisX:0,axisZ:-1},i,100,P,.15);
  const y=Math.min(...P.map(([r,h])=>p.rise+h*Math.cos(p.angle)-r*Math.sin(p.angle)));
  assert.ok(y>=-1e-9);eq(y,0);assert.ok(p.x<=.15+1e-9);
 }
});
test('return ball reaches metric rack support .4m without sinking',()=>{
 const last=R([0,.108,-16.8],1);eq(last.y-D.ballRadius,.4);eq(last.x,V.returnRack[0]);eq(last.z,V.returnRack[2]);
 for(let i=82;i<96;i++){const q=R([0,.108,-16.8],i/100);assert.ok(q.visible);const z=q.z;const surface=z<4.12?.343+.020/Math.cos(.135)+Math.tan(.135)*(z-3.8):.4;eq(q.y-D.ballRadius,surface);}
});

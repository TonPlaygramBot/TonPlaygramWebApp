// Golf local meters: +Z down the course; a heading of 0 is straight ahead.
// Original fictional hole layouts. Their rendering can be registered to the
// existing Tirana scenery; they are NOT existing public golf courses.
const freeze=v=>Object.freeze(v);
const point=(x,z)=>freeze({x,z});
const ellipse=(x,z,rx,rz)=>freeze({x,z,rx,rz});
const corridor=(x,z,width)=>freeze({x,z,width});
const G=9.81,DT=1/60,BALL_RADIUS=.02135,CUP_RADIUS=.067,CAPTURE_SPEED=1.78;
const MAX_FLIGHT=13,MAX_ROLL=18;
const surfaceFriction=freeze({tee:2.92,fairway:2.75,rough:5.55,sand:8.25,green:1.34});
const lieLaunch=freeze({tee:1,fairway:.96,green:.92,rough:.77,sand:.58});
const rollGain=freeze({tee:.52,fairway:.54,rough:.29,sand:.14,green:.57});
const degrees=n=>n*Math.PI/180;
const limit=(n,a,b)=>Math.min(b,Math.max(a,n));
const number=n=>typeof n==='number'&&Number.isFinite(n);
const round6=n=>Math.round(n*1e6)/1e6;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const H=(id,name,site,par,z,x,config)=>freeze({
  id,name,site,par,tee:point(0,0),cup:point(x,z),
  green:freeze({x,z,radius:config.greenRadius}),
  bounds:freeze({minX:-config.side,maxX:config.side,minZ:-11,maxZ:z+config.greenRadius+11}),
  fairway:freeze(config.fairway),water:freeze(config.water),bunkers:freeze(config.bunkers),
  slope:freeze(config.slope),wind:point(...config.wind)
});
export const GOLF_HOLES=freeze([
  H('farke-approach','Farkë Approach','Farkë',3,94,3,{
    side:40,greenRadius:13,fairway:[corridor(0,0,7),corridor(0,32,12),corridor(2,65,13),corridor(3,94,12)],
    water:[ellipse(-19,44,13,17)],bunkers:[ellipse(11,77,4,5),ellipse(-8,90,3.8,6)],
    slope:{x:.004,z:-.001,ripple:.08},wind:[.032,-.01],
  }),
  H('artificial-lake-edge','Liqeni Edge','Liqeni Artificial',3,119,10,{
    side:46,greenRadius:14,fairway:[corridor(0,0,7),corridor(4,38,11),corridor(10,81,13),corridor(10,119,13)],
    water:[ellipse(-24,58,23,43)],bunkers:[ellipse(21,101,4.8,6.3),ellipse(-.5,111,4,5)],
    slope:{x:-.014,z:.006,ripple:.15},wind:[-.028,.016],
  }),
  H('farke-ridge','Farkë Ridge','Farkë',4,198,-6,{
    side:49,greenRadius:14,fairway:[corridor(0,0,8),corridor(3,37,12),corridor(7,80,15),corridor(-.4,132,13),corridor(-4,168,13),corridor(-6,198,12)],
    water:[ellipse(27,115,10,18)],bunkers:[ellipse(-14,68,5.2,8),ellipse(7,155,5.4,7)],
    slope:{x:.009,z:.016,ripple:.22},wind:[.048,.012],
  }),
]);
const holes=new Map(GOLF_HOLES.map(h=>[h.id,h]));
const Club=(id,name,speed,loft,roll)=>freeze({id,name,speed,loft:degrees(loft),roll});
export const GOLF_CLUBS=freeze({
  driver:Club('driver','Driver',51.5,17,.89),
  iron:Club('iron','7-Iron',39.2,28,.72),
  wedge:Club('wedge','Wedge',27.1,48,.46),
  putter:Club('putter','Putter',7.5,0,1),
});
const validHole=h=>h&&holes.get(h.id)===h;
export function currentGolfHole(round){return holes.get(round?.holeId);}
function requireHole(round){
  const hole=currentGolfHole(round);if(!hole)throw new TypeError('Invalid golf round');return hole;
}
function inEllipse(e,x,z){return ((x-e.x)/e.rx)**2+((z-e.z)/e.rz)**2<=1;}
function zWidth(h,z){
  for(let i=1;i<h.fairway.length;i++){
    const a=h.fairway[i-1],b=h.fairway[i];
    if(z<a.z||z>b.z)continue;
    const t=(z-a.z)/(b.z-a.z);
    return [a.x+(b.x-a.x)*t,a.width+(b.width-a.width)*t];
  }
  return [NaN,0];
}
export function golfSurfaceAt(hole,x,z){
  if(!validHole(hole)||!number(x)||!number(z))throw new TypeError('Invalid golf surface point');
  const {bounds:b,green:g,tee}=hole;
  if(x<b.minX||x>b.maxX||z<b.minZ||z>b.maxZ)return 'out-of-bounds';
  if(hole.water.some(e=>inEllipse(e,x,z)))return 'water';
  if(hole.bunkers.some(e=>inEllipse(e,x,z)))return 'sand';
  if(Math.hypot(x-g.x,z-g.z)<=g.radius)return 'green';
  if(Math.abs(x-tee.x)<=3.2&&Math.abs(z-tee.z)<=3)return 'tee';
  const [mid,width]=zWidth(hole,z);
  return Math.abs(x-mid)<=width?'fairway':'rough';
}
export function golfGroundHeight(hole,x,z){
  if(!validHole(hole)||!number(x)||!number(z))throw new TypeError('Invalid golf ground point');
  const {slope:s}=hole;
  return x*s.x+z*s.z+s.ripple*Math.sin(x/12)*Math.sin(z/22);
}
const height=(h,x,z)=>golfGroundHeight(h,x,z)+BALL_RADIUS;
const groundBall=(h,x,z)=>freeze({x:round6(x),y:round6(height(h,x,z)),z:round6(z)});
const sunkBall=(h)=>groundBall(h,h.cup.x,h.cup.z);
export function aimGolfAt(from,to){
  if(!from||!to||![from.x,from.z,to.x,to.z].every(number))throw new TypeError('Invalid golf aim points');
  return Math.atan2(to.x-from.x,to.z-from.z);
}
/** Touch layer may use this bounded screen-pixel drag; phase and shot authority stay in the engine. */
export function golfTouchAim(heading,deltaPx,viewportPx){
  if(![heading,deltaPx,viewportPx].every(number)||viewportPx<=0)throw new TypeError('Invalid golf aim gesture');
  return wrapHeading(heading+limit(deltaPx/viewportPx,-2,2)*Math.PI);
}
export function golfTouchPower(pullPx,usablePx){
  if(![pullPx,usablePx].every(number)||usablePx<=0)throw new TypeError('Invalid golf power gesture');
  return limit(pullPx/usablePx,0,1);
}
const wrapHeading=n=>Math.atan2(Math.sin(n),Math.cos(n));
const controls=value=>{
  if(!value||!Object.hasOwn(GOLF_CLUBS,value.club)||!number(value.heading)||
    !number(value.power)||value.power<.025||value.power>1)throw new RangeError('Choose a club, aim and power from 2.5% to 100%');
  return freeze({club:value.club,heading:wrapHeading(value.heading),power:value.power});
};
const resetHole=(hole)=>({ball:groundBall(hole,hole.tee.x,hole.tee.z),lie:'tee',phase:'ready',
  holeStrokes:0,holePenalties:0,relief:null,lastShot:null});
export function createGolfRound({holeIds=GOLF_HOLES.map(h=>h.id)}={}){
  if(!Array.isArray(holeIds)||!holeIds.length||holeIds.length>GOLF_HOLES.length||
     new Set(holeIds).size!==holeIds.length||holeIds.some(id=>!holes.has(id)))throw new TypeError('Invalid golf hole order');
  const first=holes.get(holeIds[0]);
  return freeze({holeIds:freeze([...holeIds]),holeIndex:0,holeId:first.id,...resetHole(first),
    revision:0,totalStrokes:0,penalties:0,totalPar:holeIds.reduce((sum,id)=>sum+holes.get(id).par,0),
    toPar:0,scorecard:freeze([])});
}
function hazard(surface){return surface==='water'||surface==='out-of-bounds';}
function cupSegment(h,x0,z0,x1,z1){
  const dx=x1-x0,dz=z1-z0,d=dx*dx+dz*dz;
  const t=d>0?limit(((h.cup.x-x0)*dx+(h.cup.z-z0)*dz)/d,0,1):0;
  return Math.hypot(x0+dx*t-h.cup.x,z0+dz*t-h.cup.z)<=CUP_RADIUS;
}
export function recommendedGolfClub(round){
  const h=requireHole(round),d=distance(round.ball,h.cup);
  if(round.lie==='green'&&d<=24)return 'putter';
  if(round.lie==='sand'||d<65)return 'wedge';
  return d<113?'iron':'driver';
}

/** Pure deterministic simulation. All samples are local meters and seconds.
 * A virtual green uses lower rolling resistance; the cup only catches a slow,
 * rolling ball. Flight may cross the water, but a landing/roll there is relief. */
export function planGolfShot(round,input){
  const h=requireHole(round);
  if(round.phase!=='ready')throw new Error('Golf round is not waiting for a shot');
  const c=controls(input),club=GOLF_CLUBS[c.club],flight=c.club!=='putter';
  const force=club.speed*c.power**(flight?.84:1)*lieLaunch[round.lie];
  const launch=force*Math.cos(club.loft),sin=Math.sin(c.heading),cos=Math.cos(c.heading);
  let x=round.ball.x,y=round.ball.y,z=round.ball.z,vx=sin*launch,vz=cos*launch;
  let vy=force*Math.sin(club.loft),t=0,stage=flight?'flight':'roll';
  let bounces=0,steps=0,rest=null,land=null,outcome='stopped';
  const samples=[];
  function sample(phase=stage){
    const next=freeze({x:round6(x),y:round6(y),z:round6(z),t:round6(t),phase});
    if(samples.at(-1)?.t===next.t){samples[samples.length-1]=next;return;}
    samples.push(next);
  }
  sample();
  for(let i=0;i<Math.round((MAX_FLIGHT+MAX_ROLL)/DT);i++){
    const ox=x,oz=z;
    t+=DT;steps++;
    if(stage==='flight'){
      const drag=1-.013*DT;
      vx=vx*drag+h.wind.x*DT;vz=vz*drag+h.wind.z*DT;
      vy-=G*DT;x+=vx*DT;z+=vz*DT;y+=vy*DT;
      const floor=height(h,x,z);
      if(y<=floor||t>=MAX_FLIGHT){
        y=floor;
        if(!land)land=groundBall(h,x,z);
        const lie=golfSurfaceAt(h,x,z);
        if(hazard(lie)){outcome=lie;sample(lie);break;}
        const impact=Math.abs(vy);
        vx*=rollGain[lie]*club.roll;vz*=rollGain[lie]*club.roll;
        if(bounces===0&&impact>3.5&&Math.hypot(vx,vz)>3.3&&lie!=='sand'){
          bounces++;vy=impact*(lie==='green'?.18:.27);sample('bounce');
          continue;
        }
        stage='roll';vy=0;sample('roll');
      }
    }else{
      const lie=golfSurfaceAt(h,x,z);
      if(hazard(lie)){outcome=lie;sample(lie);break;}
      const speed=Math.hypot(vx,vz),friction=surfaceFriction[lie];
      if(speed<.035){
        if(lie==='green'&&cupSegment(h,x,z,x,z)){outcome='holed';x=h.cup.x;z=h.cup.z;y=height(h,x,z);sample('cup');}
        break;
      }
      const slopeX=(golfGroundHeight(h,x+.2,z)-golfGroundHeight(h,x-.2,z))/.4;
      const slopeZ=(golfGroundHeight(h,x,z+.2)-golfGroundHeight(h,x,z-.2))/.4;
      const keep=Math.max(0,1-friction*DT/speed);
      vx=vx*keep-slopeX*G*DT;vz=vz*keep-slopeZ*G*DT;
      if(keep===0){vx=0;vz=0;}
      x+=vx*DT;z+=vz*DT;y=height(h,x,z);
      const surface=golfSurfaceAt(h,x,z);
      if(hazard(surface)){outcome=surface;sample(surface);break;}
      if(surface==='green'&&Math.hypot(vx,vz)<=CAPTURE_SPEED&&cupSegment(h,ox,oz,x,z)){
        x=h.cup.x;z=h.cup.z;y=height(h,x,z);outcome='holed';sample('cup');break;
      }
    }
    if(steps%3===0)sample();
  }
  rest=outcome==='holed'?sunkBall(h):groundBall(h,x,z);
  const tail=samples.at(-1);
  if(tail.t!==round6(t)||tail.x!==rest.x||tail.z!==rest.z)sample(outcome==='stopped'?'roll':outcome);
  return freeze({revision:round.revision,holeId:h.id,start:round.ball,controls:c,
    samples:freeze(samples),duration:round6(t),land,rest,outcome});
}
const scoreName=(score,par)=>{
  if(score===1)return 'ace';
  const n=score-par;
  return n===-3?'albatross':n===-2?'eagle':n===-1?'birdie':n===0?'par':n===1?'bogey':n===2?'double-bogey':n<0?'under-par':'over-par';
};
function closeHole(round,h,strokes){
  const relative=strokes-h.par,entry=freeze({holeId:h.id,par:h.par,strokes,penalties:round.holePenalties,toPar:relative,mark:scoreName(strokes,h.par)});
  return {scorecard:freeze([...round.scorecard,entry]),toPar:round.toPar+relative,
    phase:round.holeIndex===round.holeIds.length-1?'round-complete':'hole-complete'};
}
/** Commit a simulation plan once. Result is recomputed from canonical controls;
 * a client-edited landing, surface or replay cannot alter its stroke card. */
export function commitGolfShot(round,shot){
  const h=requireHole(round);
  if(round.phase!=='ready'||!shot||shot.revision!==round.revision||shot.holeId!==h.id||
    !shot.start||shot.start.x!==round.ball.x||shot.start.z!==round.ball.z||shot.start.y!==round.ball.y)
    throw new Error('Stale or invalid golf shot');
  const next=planGolfShot(round,shot.controls),strokes=round.holeStrokes+1;
  const update={...round,revision:round.revision+1,holeStrokes:strokes,totalStrokes:round.totalStrokes+1,
    ball:next.rest,lie:golfSurfaceAt(h,next.rest.x,next.rest.z),
    lastShot:freeze({outcome:next.outcome,club:next.controls.club,distance:round6(distance(next.start,next.rest))})};
  if(next.outcome==='holed')return freeze({...update,...closeHole(round,h,strokes)});
  if(hazard(next.outcome))return freeze({...update,lie:next.outcome,phase:'relief',
    relief:freeze({kind:next.outcome,point:round.ball,lie:round.lie,strokes:1})});
  return freeze(update);
}
/** Stroke-and-distance relief simplified to the previous lie. R&A 18.2
 * requires it for out-of-bounds; Rule 17 also allows it for penalty water.
 * Other penalty-area alternatives and formal drop geometry are not modeled. */
export function takeGolfRelief(round){
  requireHole(round);
  if(round.phase!=='relief'||!round.relief)throw new Error('No golf relief pending');
  const r=round.relief;
  return freeze({...round,revision:round.revision+1,phase:'ready',ball:r.point,lie:r.lie,
    relief:null,holeStrokes:round.holeStrokes+r.strokes,holePenalties:round.holePenalties+r.strokes,
    penalties:round.penalties+r.strokes,totalStrokes:round.totalStrokes+r.strokes});
}
export function advanceGolfHole(round){
  requireHole(round);
  if(round.phase!=='hole-complete')throw new Error('Current hole is not ready to advance');
  const holeIndex=round.holeIndex+1, h=holes.get(round.holeIds[holeIndex]);
  return freeze({...round,...resetHole(h),holeIndex,holeId:h.id,revision:round.revision+1});
}

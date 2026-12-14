// Paint uses +Z along the road and +X to the left in the local Three plane.
// The two end slopes are signed metres along the line per metre across it.
export function paintDepth(p) {
  return p.d+p.w*Math.max(Math.abs(p.startSlope||0),Math.abs(p.endSlope||0));
}

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const sourceA=s=>s.sourceA||s.a;
const sourceB=s=>s.sourceB||s.b;
function cycleFrame(s){
  const dx=s.b[0]-s.a[0],dz=s.b[1]-s.a[1],length=Math.hypot(dx,dz);
  const ux=dx/length,uz=dz/length;
  const offset=(s.a[1]-sourceA(s)[1])*ux-(s.a[0]-sourceA(s)[0])*uz;
  return {ux,uz,length,offset,start:0,end:0};
}

// Lane centres are displaced from the OSM way. Meeting the *original*
// endpoint gives two different corners. Intersect the actual offsets and
// apply the same bisector at every transverse position across the strip.
export function cycleBends(segments){
  const caps=new Map(),previous=new Map();
  for(const s of segments){
    const frame=cycleFrame(s);
    caps.set(s,frame);
    if(!s.way||s.nodes?.[0]==null||s.nodes?.[1]==null)continue;
    const key=[s.way,s.side,s.kind,s.oneway].join('/');
    const a=previous.get(key);
    previous.set(key,s);
    if(!a||a.nodes[1]!==s.nodes[0]||!same(sourceB(a),sourceA(s))||a.width!==s.width)continue;
    const last=caps.get(a);
    if(Math.abs(last.offset-frame.offset)>1e-6)continue;
    const dot=last.ux*frame.ux+last.uz*frame.uz;
    if(dot<=0)continue;
    const turn=(last.ux*frame.uz-last.uz*frame.ux)/(1+dot);
    const reach=(Math.abs(frame.offset)+s.width/2)*Math.abs(turn);
    if(reach>Math.min(2,last.length*.4,frame.length*.4))continue;
    frame.start=last.end=turn;
  }
  return caps;
}

export function cycleStrip(s,f,side,index,count){
  const {offset,start,end,ux,uz,length}=f;
  const off=side*(s.width/2-.05);
  const w=side===0?s.width:.08;
  const first=(off+offset)*start,last=length-(off+offset)*end;
  const d=(last-first)/count,along=first+(index+.5)*d;
  const x=s.a[0]+along*ux-off*uz,z=s.a[1]+along*uz+off*ux;
  const p={kind:side===0?'cycle-bed':'cycle-edge',x,z,w,d,yaw:Math.atan2(ux,uz),evidence:s.evidence,source:s.way};
  if(start||end){
    p.startSlope=-start+(start+end)*index/count;
    p.endSlope=-start+(start+end)*(index+1)/count;
  }
  return p;
}

// Match only explicit on-road lanes, using the original pair of endpoints.
// A separate cycle path nearby does not own either shoulder of this road.
export function cycleShoulders(cycles){
  const occupied=new Map();
  for(const s of cycles||[]){
    if(s.kind!=='lane'||!s.sourceA||!s.sourceB||!s.side)continue;
    const put=(a,b,bit)=>{
      const rows=occupied.get(a[0])||[];
      rows.push({a,b,bit});occupied.set(a[0],rows);
    };
    put(s.sourceA,s.sourceB,s.side>0?2:1);
    put(s.sourceB,s.sourceA,s.side>0?1:2);
  }
  return r=>{
    // Retained lane positions were generated from the exact road centre.
    const rows=occupied.get(r.a[0]);
    let mask=0;
    if(rows)for(const row of rows)if(same(r.a,row.a)&&same(r.b,row.b))mask|=row.bit;
    return mask;
  };
}

// Join both existing terminal samples or neither. Never bridge an omitted
// sample, a driveway cut or a protected marking. Joined ends can also
// shorten on the inside of a sharp bend.
export function meetEdges(left,right,turn,offset,blocked){
  if(!left||!right)return false;
  const shift=1-offset*turn;
  if(Math.min(left.d,right.d)+shift<=Math.abs(turn)*left.w+.02)return false;
  const ax=Math.sin(left.yaw),az=Math.cos(left.yaw),bx=Math.sin(right.yaw),bz=Math.cos(right.yaw);
  const x=left.x+ax*(left.d/2+shift),z=left.z+az*(left.d/2+shift);
  if(Math.abs(x-right.x+bx*(right.d/2+shift))>1e-6||
     Math.abs(z-right.z+bz*(right.d/2+shift))>1e-6||blocked(x,z,Math.max(0,shift)+.1))return false;
  left.x+=ax*shift/2;left.z+=az*shift/2;left.d+=shift;left.endSlope=turn;
  right.x-=bx*shift/2;right.z-=bz*shift/2;right.d+=shift;right.startSlope=-turn;
  return true;
}

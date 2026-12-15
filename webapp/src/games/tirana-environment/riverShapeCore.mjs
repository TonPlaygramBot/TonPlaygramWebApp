export const BANK_WIDTH = 6.8;

/** Bounded miter joins maintain a constant channel width through river bends. */
export function offsetRiver(line, offset) {
  return line.map((p, i) => {
    const normal = (a, b) => {
      const dx = b[0]-a[0], dz = b[1]-a[1], length = Math.hypot(dx,dz) || 1;
      return [dz/length, -dx/length];
    };
    const a = normal(line[Math.max(0,i-1)], i ? p : line[1]);
    const b = normal(i < line.length-1 ? p : line[i-1], line[Math.min(line.length-1,i+1)]);
    const nx = a[0]+b[0], nz = a[1]+b[1], length = Math.hypot(nx,nz);
    if (length < .01) return [p[0]+b[0]*offset,p[1]+b[1]*offset];
    const scale = offset / Math.max(.5,(nx*b[0]+nz*b[1])/length);
    return [p[0]+nx/length*scale,p[1]+nz/length*scale];
  });
}
export function riverRing(path, margin = BANK_WIDTH) {
  return contour(path,margin,offsetRiver);
}

function contour(path,margin,offset){
  const reach=path.width/2+margin;
  return [...offset(path.line,reach),...offset(path.line,-reach).reverse()];
}

// Only the display meshes and their terrain cut share these cross-sections.
// Gameplay queries continue to use the original per-way rings above.
export function riverDisplayProfile(paths) {
  const endpoints=new Map(), joins=new WeakMap();
  for(const path of paths){
    if(path.line.length<2)continue;
    for(const end of [false,true]){
      const key=path.line.at(end?-1:0).join(',');
      if(!endpoints.has(key))endpoints.set(key,[]);
      endpoints.get(key).push({path,end});
    }
  }
  for(const pair of endpoints.values()){
    // Keep forks, isolated ends, different widths and other waterways intact.
    if(pair.length!==2 || pair[0].end===pair[1].end)continue;
    const [p,q]=pair[0].end?[pair[0].path,pair[1].path]:[pair[1].path,pair[0].path];
    if(!p.lana||!q.lana||p===q||p.width!==q.width)continue;
    const a=p.line.at(-2),b=p.line.at(-1),c=q.line[1];
    if(!a||!c)continue;
    // Use the same miter as an interior bend. Reject a turn that could
    // fold the outer bank back across either short neighbouring span.
    const u=b[0]-a[0],v=b[1]-a[1],x=c[0]-b[0],z=c[1]-b[1];
    const dot=u*x+v*z;
    if(dot<=0)continue;
    const before=Math.hypot(u,v),after=Math.hypot(x,z);
    const trim=(p.width/2+BANK_WIDTH)*Math.abs(u*z-v*x)/(before*after+dot);
    if(trim>=Math.min(before,after)/2)continue;
    const m=offsetRiver([a,b,c],1)[1];
    const axis=[m[0]-b[0],m[1]-b[1]];
    for(const [line,index] of [[p.line,p.line.length-1],[q.line,0]]){
      if(!joins.has(line))joins.set(line,[]);
      joins.get(line).push({index,axis});
    }
  }
  function offsetLine(line,width){
    const result=offsetRiver(line,width),ends=joins.get(line);
    if(ends)for(const {index,axis} of ends){
      const p=line[index];
      result[index]=[p[0]+width*axis[0],p[1]+width*axis[1]];
    }
    return result;
  }
  return {offsetRiver:offsetLine,riverRing:(path,margin=BANK_WIDTH)=>contour(path,margin,offsetLine)};
}

// Concrete slope run between the mapped bed edge and the planted upper bank.
export const CHANNEL_LINER_RUN = 2.6;
const WATER_SEAM_OVERLAP = .035;
export function channelWaterMargin(level, bed, shoulder) {
  if (!(shoulder > bed) || level <= bed) return 0;
  return Math.min(CHANNEL_LINER_RUN, CHANNEL_LINER_RUN*(level-bed)/(shoulder-bed)+WATER_SEAM_OVERLAP);
}

export function riverFlowOrigins(paths) {
  const key = (v) => v.join(',');
  const length = (p) => p.line.slice(1).reduce((sum,a,i)=>sum+Math.hypot(a[0]-p.line[i][0],a[1]-p.line[i][1]),0);
  const out = new Map(), predecessors = new Map(paths.map(p=>[key(p.line.at(-1)),p]));
  const visit = (path, checking) => {
    if (out.has(path.id)) return out.get(path.id);
    const previous = predecessors.get(key(path.line[0]));
    // Use an east-west phase as a seed at disconnected source reaches.
    let phase = -path.line[0][0];
    if (previous !== undefined && !checking.has(previous)) {
      checking.add(path);
      phase = visit(previous,checking)+length(previous);
      checking.delete(path);
    }
    out.set(path.id,phase);
    return phase;
  };
  for (const p of paths) visit(p,new Set([p]));
  return out;
}

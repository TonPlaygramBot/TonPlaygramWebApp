import {streetLabel} from '../tirana-street-detail/streetLabels.mjs';
export {streetLabel};

// Names and coordinates come from the playable map. Never join parallel
// carriageways, separated parts of a street or different levels with a chord.
const prefix=/^(rruga|bulevardi|sheshi|shëtitorja|shetitorja|rrugica)\s+/i;
export function searchText(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    .replace(/^rr\b/,'rruga').replace(/^(blv|bul|bulevard)\b/,'bulevardi')
    .replace(/^sh\b/,'sheshi').replace(/\bbankomat(e|et)?\b/g,'atm');
}
const keyForStreet=name=>'street:'+searchText(name);
const cached=new WeakMap();
export function streetIndex(world){
  if(cached.has(world))return cached.get(world);
  const [left,top,right,bottom]=world.bounds;
  const inside=([x,z])=>x>=left&&x<=right&&z>=top&&z<=bottom;
  const names=new Map(), keys=new Map(), former=new Map();
  for(const segment of world.roads){
    // The same archived edge may have lettering verified after the map
    // was built. Keep the original row for geometry and node comparisons.
    const {a,b}=segment;
    const name=streetLabel(segment);
    if(!name||!accessible(segment)||!inside(a)||!inside(b)||(a[0]===b[0]&&a[1]===b[1]))continue;
    let street=keys.get(name);
    if(!street){
      const key=keyForStreet(name);
      if(key==='street:')continue;
      street=names.get(key);
      if(!street){
        const text=key.slice(7);
        street={name:name.trim(),key,text,short:text.replace(prefix,''),segments:[]};
        names.set(key,street);
      }
      keys.set(name,street);
    }
    street.segments.push(segment);
    if(segment.name && segment.name!==name){
      const old=keyForStreet(segment.name);
      if(old!==street.key){
        if(!former.has(old))former.set(old,[]);
        former.get(old).push({segment,street});
      }
    }
  }
  const index={names,keys,former};
  cached.set(world,index);
  return index;
}

export function selectedStreet(index,point){
  if(!point?.id?.startsWith('street:'))return;
  const key=point.id.split('@')[0],current=index.names.get(key);
  // A saved pin can still carry the old spelling. Only relink it on the
  // edited edge itself. At a shared endpoint prefer a still-valid key.
  const edits=index.former?.get(key);
  if(edits){
    const matches=road=>onSegment(road,point);
    const edit=edits.find(({segment})=>matches(segment));
    if(edit&&!current?.segments.some(matches))return edit.street;
  }
  return current;
}
function onSegment({a,b},point){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.min(1,Math.max(0,((point.x-a[0])*dx+(point.z-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(point.x-a[0]-dx*t,point.z-a[1]-dz*t)<.0001;
}
function accessible(s){
  return s.access!=='private'&&s.access!=='no' && !s.tunnel &&
    !(s.foot==='no'&&s.motorVehicle==='no');
}
// The nearest actual public point is preferred over an inaccessible courtyard.
// Coordinate suffixes let different saved points share the same street name.
export function streetPoint(street,anchor){
  let best=Infinity,point;
  for(const s of street.segments){
    const [x,z]=s.a,dx=s.b[0]-x,dz=s.b[1]-z;
    const t=Math.max(0,Math.min(1,((anchor.x-x)*dx+(anchor.z-z)*dz)/(dx*dx+dz*dz)));
    const px=x+t*dx,pz=z+t*dz,d=(anchor.x-px)**2+(anchor.z-pz)**2;
    if(d<best){
      best=d;point={x:px,z:pz};
    }
  }
  return {...point,name:street.name,id:street.key+'@'+point.x.toFixed(1)+','+point.z.toFixed(1),available:true};
}
const directoryEntry=p=>!!(p?.retail||p?.bus);
export function placeIndex(places){
  return places.map(point=>{
    const text=searchText(point.name);
    return {point,text,details:directoryEntry(point)?' '+text+' '+searchText(point.keywords||'')+' ':undefined};
  });
}
function rank(text,needle,words){
  if(text===needle)return 0;
  if(text.startsWith(needle))return 1;
  if(text.includes(' '+needle))return 2;
  if(text.includes(needle))return 3;
  if(words.length>1&&words.every(w=>text.includes(w)))return 4;
  return 5;
}

export function atlasResults(index,places,query,anchor,limit=40){
  // Preserve the source name on display and accept the common local variant.
  const input=searchText(query);
  const needle=input.replace(/\bhoxha tahsim\b/g,'hoxha tahsin');
  if(!needle)return places.slice(0,limit).map(row=>row.point);
  const words=needle.split(' ');
  const buckets=[[],[],[],[],[]];
  if(index)for(const street of index.names.values()){
    const priority=Math.min(rank(street.text,needle,words),rank(street.short,needle,words));
    if(priority<5)buckets[priority].push(street);
  }
  for(const row of places){
    const priority=input===needle?rank(row.text,needle,words):Math.min(rank(row.text,needle,words),rank(row.text,input,input.split(' ')));
    if(priority<5)buckets[priority].push(row);
    else if(row.details&&words.every(w=>row.details.includes(' '+w+(row.point.bus&&/^(l\d+[a-z]?|q)$/.test(w)?' ':''))))buckets[4].push(row);
  }
  // Preserve exact street and landmark matches. Order branches within a
  // match rank by the player (or the centre of the browsed map).
  const d=p=>(p.x-anchor.x)**2+(p.z-anchor.z)**2;
  for(const bucket of buckets)if(bucket.some(row=>directoryEntry(row.point))){
    bucket.sort((a,b)=>{
      if(!directoryEntry(a.point))return directoryEntry(b.point)?-1:0;
      return directoryEntry(b.point)?d(a.point)-d(b.point):1;
    });
  }
  const result=[];
  for(const bucket of buckets)for(const row of bucket){
    result.push(row.point??streetPoint(row,anchor));
    if(result.length>=limit)return result;
  }
  return result;
}

export function selectedPath(street){
  return street.segments.map(({a,b})=>'M'+a[0]+','+a[1]+'L'+b[0]+','+b[1]).join('');
}

const overlaps=(a,b)=>a.x0<b.x1&&a.z0<b.z1&&a.x1>b.x0&&a.z1>b.z0;
// Work in CSS pixels. Reserve the zoom controls, compass, scale, landmarks,
// service icons and player marker before choosing readable street labels.
export function streetLabels(index,roads,view,width,occupied=[]){
  const scale=view.w/width;
  if(scale>4.5||!(scale>0))return [];
  const height=view.h/scale;
  const blocked=[
    {x0:width-62,x1:width,z0:0,z1:211},
    {x0:0,x1:48,z0:0,z1:45},
    {x0:0,x1:103,z0:height-54,z1:height},
  ];
  for(const p of occupied){
    const x=(p.x-view.x)/scale,z=(p.z-view.z)/scale;
    if(x<-220||z<-30||x>width+30||z>height+30)continue;
    blocked.push({x0:x-13,z0:z-20,x1:x+(p.label?10+p.label.length*7:13),z1:z+13});
  }
  const candidates=[];
  const chosen=new Set();
  for(const road of roads){
    if(!accessible(road))continue;
    const street=index.keys.get(streetLabel(road));
    if(!street)continue;
    const dx=road.b[0]-road.a[0],dz=road.b[1]-road.a[1];
    const x=(road.a[0]+dx*.5-view.x)/scale,z=(road.a[1]+dz*.5-view.z)/scale;
    if(x<15||x>width-15||z<15||z>height-15)continue;
    const length=Math.hypot(dx,dz)/scale;
    if(length<4)continue;
    const priority=(road.walk?0:Math.min(road.w,14))*6+Math.min(90,length)-.08*Math.hypot(x-width*.5,z-height*.5);
    const label=street.name.replace(/^Rruga /i,'Rr. ').replace(/^Bulevardi /i,'Blv. ');
    // Keep vertical and reversed source edges upright in a north-up view.
    const angle=Math.atan2(dz,dx);
    const rotation=angle>Math.PI/2?angle-Math.PI:angle< -Math.PI/2?angle+Math.PI:angle;
    const half=Math.max(26,label.length*3.35+6);
    const w=half*Math.abs(Math.cos(rotation))+10,h=half*Math.abs(Math.sin(rotation))+10;
    const box={x0:x-w,z0:z-h,x1:x+w,z1:z+h};
    if(box.x0<4||box.z0<5||box.x1>width-4||box.z1>height-5||blocked.some(r=>overlaps(box,r)))continue;
    candidates.push({street,x:view.x+x*scale,z:view.z+z*scale,rotation:rotation*180/Math.PI,
      priority,box,name:street.name,label});
  }
  const labels=[];
  // A second visible segment of the same street may fit even when the best
  // midpoint collided with the name of a higher priority boulevard.
  for(const entry of candidates.sort((a,b)=>b.priority-a.priority)){
    if(chosen.has(entry.street)||blocked.some(r=>overlaps(entry.box,r)))continue;
    chosen.add(entry.street);
    blocked.push(entry.box);
    labels.push(entry);
    if(labels.length>=Math.min(24,Math.ceil(width*height/12600)))break;
  }
  return labels;
}

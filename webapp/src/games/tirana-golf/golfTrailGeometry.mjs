import * as T from 'three';

const PATH_OFFSET=.022;
const EDGE_EPS=1e-8;
const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);

// Clip a road footprint against the very triangles drawn by the near terrain.
// Sampling a smoothed DEM separately disagrees at the dry/wet boundary and
// wherever the actual PlaneGeometry diagonal splits a steep cell.
function clip(poly,a,b,side){
 if(!poly.length)return poly;
 const out=[];
 let p=poly.at(-1),dp=cross(a,b,p)*side;
 for(const q of poly){
  const dq=cross(a,b,q)*side,pIn=dp>=-EDGE_EPS,qIn=dq>=-EDGE_EPS;
  if(pIn!==qIn){
   const t=dp/(dp-dq);
   out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
  }
  if(qIn)out.push(q);
  p=q;dp=dq;
 }
 return out;
}

export function buildGolfTrailGeometry(terrain,roads){
 const pos=terrain.attributes.position,index=terrain.index;
 const {widthSegments:nx,heightSegments:nz}=terrain.parameters;
 const stride=nx+1,ox=pos.getX(0),oz=pos.getZ(0);
 const dx=(pos.getX(nx)-ox)/nx,dz=(pos.getZ(stride*nz)-oz)/nz;
 const result=[];
 const cell=(x,origin,step,count)=>Math.max(0,Math.min(count-1,Math.floor((x-origin)/step)));
 for(const [[ax,az],[bx,bz],width,walk] of roads){
  const x=bx-ax,z=bz-az,len=Math.hypot(x,z),half=Math.min(width,walk?2.6:6)/2;
  if(len<EDGE_EPS||half<=0)continue;
  const px=z/len*half,pz=-x/len*half;
  const skirt=.02,ex=x/len*skirt,ez=z/len*skirt;
  const footprint=[[ax-ex+px,az-ez+pz],[ax-ex-px,az-ez-pz],
   [bx+ex-px,bz+ez-pz],[bx+ex+px,bz+ez+pz]];
  const xs=footprint.map(p=>p[0]),zs=footprint.map(p=>p[1]);
  const left=cell(Math.min(...xs),ox,dx,nx),right=cell(Math.max(...xs),ox,dx,nx);
  const front=cell(Math.min(...zs),oz,dz,nz),back=cell(Math.max(...zs),oz,dz,nz);
  for(let j=front;j<=back;j++)for(let i=left;i<=right;i++){
   const base=(j*nx+i)*6;
   for(let k=base;k<base+6;k+=3){
    const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
    const pa=[pos.getX(a),pos.getZ(a)],pb=[pos.getX(b),pos.getZ(b)],pc=[pos.getX(c),pos.getZ(c)];
    const area=cross(pa,pb,pc),side=Math.sign(area);
    const polygon=clip(clip(clip(footprint,pa,pb,side),pb,pc,side),pc,pa,side);
    if(polygon.length<3)continue;
    const ay=pos.getY(a),by=pos.getY(b),cy=pos.getY(c);
    const add=p=>{
     const u=cross(pa,p,pc)/area,v=cross(pa,pb,p)/area;
     result.push(p[0],ay+(by-ay)*u+(cy-ay)*v+PATH_OFFSET,p[1]);
    };
    for(let l=1;l+1<polygon.length;l++){
     const p=polygon[0],q=polygon[l],r=polygon[l+1],w=cross(p,q,r);
     if(Math.abs(w)<EDGE_EPS)continue;
     // Upward-facing winding; the surface is opaque and not a shadow caster.
     add(p);add(w<0?q:r);add(w<0?r:q);
    }
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(result,3));
 geometry.computeVertexNormals();
 return geometry;
}

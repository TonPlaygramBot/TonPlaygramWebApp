export function createPocketGrainPixels(size,seed=1337){
 let state=seed>>>0;
 const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/0xffffffff);
 const coarseN=Math.max(4,size>>2),fineN=size;
 const makeGrid=n=>Float32Array.from({length:n*n},rnd);
 const coarse=makeGrid(coarseN),fine=makeGrid(fineN);
 const smooth=t=>t*t*(3-2*t);
 function sample(grid,n,x,y){const fx=x*n/size,fy=y*n/size,ix=Math.floor(fx),iy=Math.floor(fy),u=smooth(fx-ix),v=smooth(fy-iy);
 const x0=(ix+n)%n,x1=(ix+1+n)%n,y0=(iy+n)%n,y1=(iy+1+n)%n;
 const a=grid[y0*n+x0]*(1-u)+grid[y0*n+x1]*u,b=grid[y1*n+x0]*(1-u)+grid[y1*n+x1]*u;
 return a*(1-v)+b*v;}
 const height=Float32Array.from({length:size*size},(_,i)=>{const x=i%size,y=Math.floor(i/size);return .76*sample(coarse,coarseN,x,y)+.24*sample(fine,fineN,x,y);});
 const map=new Uint8ClampedArray(size*size*4),normal=new Uint8ClampedArray(map.length),roughness=new Uint8ClampedArray(map.length);
 const at=(x,y)=>height[((y+size)%size)*size+(x+size)%size];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 const i=(y*size+x)*4,h=at(x,y);
 const nx=(at(x-1,y)-at(x+1,y))*.39,ny=(at(x,y+1)-at(x,y-1))*.39,z=1/Math.hypot(nx,ny,1);
 const c=Math.round(31+(h-.5)*22),r=Math.round(180-(h-.5)*54);
 map[i]=map[i+1]=map[i+2]=c;map[i+3]=255;
 normal[i]=Math.round((nx*z*.5+.5)*255);normal[i+1]=Math.round((ny*z*.5+.5)*255);normal[i+2]=Math.round((z*.5+.5)*255);normal[i+3]=255;
 roughness[i]=roughness[i+1]=roughness[i+2]=r;roughness[i+3]=255;
 }
 return {map,normal,roughness};
}

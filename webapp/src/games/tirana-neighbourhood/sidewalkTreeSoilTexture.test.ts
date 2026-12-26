import {expect,it} from 'vitest';
import {earthTexturePixels} from './sidewalkTreeSoil';

it('creates a deterministic natural soil tile with continuous edges and opaque pixels',()=>{
 const {size,data}=earthTexturePixels(),again=earthTexturePixels();
 expect(size).toBe(128);expect(data).toHaveLength(size*size*4);expect(data).toEqual(again.data);
 const total=[0,0,0];let seam=0,inside=0,edges=0,pairs=0;
 const at=(x:number,y:number,k:number)=>data[(y*size+x)*4+k];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  expect(at(x,y,3)).toBe(255);
  for(let k=0;k<3;k++){
   total[k]+=at(x,y,k);
   if(x+1<size){inside+=Math.abs(at(x+1,y,k)-at(x,y,k));pairs++;}else{seam+=Math.abs(at(0,y,k)-at(x,y,k));edges++;}
   if(y+1<size){inside+=Math.abs(at(x,y+1,k)-at(x,y,k));pairs++;}else{seam+=Math.abs(at(x,0,k)-at(x,y,k));edges++;}
  }
 }
 [71,58,43].forEach((mean,i)=>expect(Math.abs(total[i]/(size*size)-mean)).toBeLessThan(3));
 expect(seam/edges).toBeLessThanOrEqual(inside/pairs*1.1);
});

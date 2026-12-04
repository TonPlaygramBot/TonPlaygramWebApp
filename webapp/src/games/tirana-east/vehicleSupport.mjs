import {groundHeight} from './terrainCore.mjs';

/** One signed support normal for the body, dashboard and camera. Zero is only
 * the old datum convention, never a special case in a replacement sampler. */
export function supportNormalAt(x,z,sample=groundHeight){
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 if(sample===groundHeight&&groundHeight(x,z)<=0)return null;
 const [left,right,near,far]=[sample(x-2,z),sample(x+2,z),sample(x,z-2),sample(x,z+2)];
 if(![left,right,near,far].every(Number.isFinite))return null;
 const nx=(left-right)/4,nz=(near-far)/4,length=Math.hypot(nx,1,nz);
 if(length===1&&!nx&&!nz)return null;
 if(!Number.isFinite(length))return null;
 return {x:nx/length,y:1/length,z:nz/length};
}

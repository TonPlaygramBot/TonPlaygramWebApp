import * as T from 'three';

// Normalized to the clipped bay. Two adjacent half-posts form one pier,
// including across streamed cells that select different levels of detail.
export const POST_WIDTH=.055;
export const POST_TOP=.991;
export const postCenter=(side,width)=>side*(.5-width*.5);

// [x, y, z, width, height, depth]. Both meshes keep the load-bearing
// rails in place while fine pickets, trim and wirework change with LOD.
export const FENCE_RAILS={
  'metal-rail':[[0,.173,0,.92,.048,.37],[0,.706,-.133,.92,.035,.182]],
  'wire-mesh':[[0,.17,0,.92,.031,.42],[0,.896,0,.92,.034,.48]],
  'wood-rail':[[0,.248,-.121,.92,.079,.36],[0,.755,-.121,.92,.079,.36]]
};

// Thin, double-faced criss-cross wire strips clipped *inside* the supports.
// Solid cubes per diamond would multiply the triangle budget on long runs.
// Keep alternate full-length strands at distance so the pattern never
// flips between a rectangular grid and diamonds when crossing LOD cells.
export function wireLattice(detail){
  const positions=[],indices=[];
  const half=detail?.004:.006;
  for(const dir of [-1,1])for(let i=0;i<15;i+=detail?1:2){
    const intercept=-.531+.151*i;
    const left=Math.max(-.45,(.176-intercept)/1.22);
    const right=Math.min(.45,(.894-intercept)/1.22);
    if(left>=right)continue;
    const index=positions.length/3;
    for(const face of [-1,1]){
      for(const x of [left,right])for(const offset of [-half,half])
        positions.push(dir*x,intercept+1.22*x+offset,dir*.047+face*.002);
      const n=face===-1 ? index : index+4;
      if(dir===face)indices.push(n,n+2,n+1,n+2,n+3,n+1);
      else indices.push(n,n+1,n+2,n+2,n+1,n+3);
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('uv',new T.BufferAttribute(new Float32Array(positions.length/3*2),2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

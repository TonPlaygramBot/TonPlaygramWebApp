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
export function wireLattice(detail,rise=0){
  const positions=[],indices=[];
  const half=detail?.004:.006;
  for(const dir of [-1,1])for(let i=0;i<15;i+=detail?1:2){
    const intercept=-.531+.151*i;
    const left=Math.max(-.45,(.176-intercept)/1.22);
    const right=Math.min(.45,(.894-intercept)/1.22);
    if(left>=right)continue;
    const index=positions.length/3;
    for(const face of [-1,1]){
      for(const x of [left,right])for(const offset of [-half,half]){
        const y=intercept+1.22*x;
        // Re-tension the mesh between the raised sill and the fixed
        // upper beam. Preserve strand width and the end welds.
        positions.push(dir*x,y+rise*(.894-y)/(.894-.176)+offset,dir*.047+face*.002);
      }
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

// The post foot is below grade and the ends of both rails are fully
// inside the posts. Their twelve triangles pay for the sixth far picket.
export function fencePost(side,height){
  const post=new T.BoxGeometry(POST_WIDTH,height,.73).translate(postCenter(side,POST_WIDTH),height/2,0);
  post.setIndex(Array.from(post.index.array).filter(i=>post.attributes.normal.getY(i)!==-1));
  post.clearGroups();
  return post;
}

export function fenceBeam([x,y,z,w,h,d],rise=0){
  const beam=new T.BoxGeometry(w,h,d).translate(x,y+rise,z);
  beam.setIndex(Array.from(beam.index.array).filter(i=>beam.attributes.normal.getX(i)===0));
  beam.clearGroups();
  return beam;
}

// Folded finials on four flat facets. The lower end is buried in the
// crossbar so its two hidden triangles can go towards the peak instead.
// Split the normals at each crease without creating any extra draw calls.
function ironPicket(x,tip,rise){
  const positions=[],indices=[];
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];
  const foot=FENCE_RAILS['metal-rail'][0][1]+rise, shoulder=tip-.068;
  for(let i=0;i<4;i++){
    const [a,b]=corners[i], [c,d]=corners[(i+1)%4];
    const j=positions.length/3;
    positions.push(x+.006*a,foot,.104*b, x+.006*c,foot,.104*d,
      x+.010*a,shoulder,.117*b, x+.010*c,shoulder,.117*d,
      x+.010*a,shoulder,.117*b, x,tip,0, x+.010*c,shoulder,.117*d);
    indices.push(j,j+2,j+1,j+2,j+3,j+1,j+4,j+5,j+6);
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('uv',new T.BufferAttribute(new Float32Array(positions.length/3*2),2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

// At distance keep the mirrored pairs of taller bars, including their
// finials. Re-spacing the bars would move them sideways at the LOD seam.
export function ironPickets(detail,rise=0){
  const bars=[];
  for(let i=0;i<10;i++){
    const short=Math.min(i,9-i)%2;
    if(short&&!detail)continue;
    const x=-.39+i*.78/9;
    bars.push(ironPicket(x,.96-.2*x*x-.048*short,rise));
  }
  return bars;
}

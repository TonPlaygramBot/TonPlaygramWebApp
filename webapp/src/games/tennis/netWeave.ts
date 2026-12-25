import * as THREE from 'three';

// Rendering-only dimensions. These are the same sag and bounds as the
// existing line mesh; no simulation/contact values are changed.
const HALF_WIDTH = 5.6;
const BASE = .055;
const HEIGHT = (x: number) => .84 + .12 * (x / HALF_WIDTH) ** 2;
const COLUMNS = Math.round(2 * HALF_WIDTH / .045);
const ROWS = 20;
const FIBRE = .0048;
const SECTIONS = 20;

export function createTennisNetWeave(filtered = false) {
  if (!filtered) {
    const netPts: number[] = [];
    const strand=(x:number,ratio:number)=>BASE+HEIGHT(x)*ratio;
    for(let col=0;col<=100;col++) {
      const x=col*.112-5.6;
      netPts.push(x,BASE,0,x,strand(x,1),0);
    }
    for(let row=0;row<10;row++){
      for(let col=0;col<20;col++){
        const x=col*.56-5.6;
        netPts.push(x,strand(x,row/10),0,x+.56,strand(x+.56,row/10),0);
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(netPts,3));
    const mesh=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({
      color:0x04101e,transparent:true,depthWrite:false,opacity:.41
    }));
    mesh.name='Tennis competition net weave';
    return mesh;
  }
  // Preserve the original 20-section sag profile. The thin woven fibres
  // are analytically area-filtered instead of screen-pixel lines, so they
  // remain transparent and stable when the camera moves across the court.
  const vertices:number[]=[],uvs:number[]=[],indices:number[]=[];
  for(let col=0;col<=SECTIONS;col++){
    const x=-HALF_WIDTH+2*HALF_WIDTH*col/SECTIONS,u=col/SECTIONS;
    vertices.push(x,BASE,0,x,BASE+HEIGHT(x),0);
    uvs.push(u,0,u,1);
    if(col<SECTIONS){const i=2*col;indices.push(i,i+2,i+1,i+1,i+2,i+3);}
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new THREE.MeshBasicMaterial({
    color:0x04101e,transparent:true,depthWrite:false,side:THREE.DoubleSide,opacity:.95
  });
  material.forceSinglePass=true;
  material.customProgramCacheKey=()=> 'tennis-net-area-weave-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.tennisNetCells={value:new THREE.Vector2(COLUMNS,ROWS)};
    shader.uniforms.tennisNetFibre={value:FIBRE};
    shader.vertexShader='varying vec2 vTennisNetUv;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\n vTennisNetUv=uv;');
    shader.fragmentShader=`
      varying vec2 vTennisNetUv;
      uniform vec2 tennisNetCells;
      uniform float tennisNetFibre;
      float tennisNetIntegral(float t,float w){
        float s=t+.5*w;
        return floor(s)*w+min(fract(s),w);
      }
      float tennisNetHem(float t,float footprint,float width){
        float span=max(footprint,.0001);
        return clamp((min(t+.5*span,width)-max(t-.5*span,0.))/span,0.,1.);
      }
      float tennisNetCoverage(float t,float footprint,float w){
        float span=max(footprint,.0001);
        return clamp((tennisNetIntegral(t+.5*span,w)-tennisNetIntegral(t-.5*span,w))/span,0.,1.);
      }
    `+shader.fragmentShader.replace('#include <alphamap_fragment>',`
      #include <alphamap_fragment>
      vec2 cell=vTennisNetUv*tennisNetCells;
      vec2 span=fwidth(cell);
      float x=vTennisNetUv.x*2.-1.;
      float localHeight=.84+.12*x*x;
      float ax=tennisNetCoverage(cell.x,span.x,tennisNetFibre*tennisNetCells.x/11.2);
      float ay=tennisNetCoverage(cell.y,span.y,tennisNetFibre*tennisNetCells.y/localHeight);
      // Preserve the old bottom and side strand definition as a narrow
      // authored reinforced edge, inside the exact same curved envelope.
      vec2 uvSpan=fwidth(vTennisNetUv);
      float bottom=tennisNetHem(vTennisNetUv.y,uvSpan.y,.018/localHeight);
      float side=tennisNetHem(min(vTennisNetUv.x,1.-vTennisNetUv.x),uvSpan.x,.02/11.2);
      float weave=ax+ay-ax*ay;
      float edge=bottom+side-bottom*side;
      diffuseColor.a*=weave+edge-weave*edge;
    `);
  };
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Tennis competition net weave';
  return mesh;
}

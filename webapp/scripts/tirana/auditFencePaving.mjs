// Offline only. Run with --write after changing pavement geometry. Capture a
// small fit table so streaming never depends on the order of road/wall loads.
import {build} from 'esbuild';
import {writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
const dir=new URL('../../src/games/tirana-environment/',import.meta.url);

async function city(){
  const bundle=await build({
    stdin:{resolveDir:fileURLToPath(dir),contents:`
      export {Group} from 'three';
      export {UrbanRoadCells} from '../tirana-neighbourhood/UrbanRoadCells';
      export {WORLD} from '../tiranastreets-november/shared/world.mjs';
      export {mappedPerimeterCells} from './mappedPerimeterPlan.mjs';
      export {fenceVisualBays,isFenceStyle} from './fenceVisualArt';
      export {groundHeight} from '../tirana-east/terrainCore.mjs';
      export {FENCE_RAILS} from './fenceProfile.mjs';
      export {generatedPavingRing,staticRoadBends,clipRingToBounds,signedArea} from './roadSurfaceCore.mjs';
    `},platform:'node',format:'cjs',bundle:true,write:false,define:{'import.meta.env.BASE_URL':'"/"'}
  });
  const mod={exports:{}};
  new Function('module',bundle.outputFiles[0].text)(mod);
  return mod.exports;
}

// Rotate the walk triangles into the exact frame of the crossbar. Positive
// area distinguishes clipping from a legitimate shared edge. Interpolate
// heights at the contact polygon so ramps never inherit the full kerb rise.
function touches({clipRingToBounds,signedArea},geometry,bay,box,foot){
  const p=geometry?.getAttribute('position'),style=geometry?.getAttribute('corridorMaterial');
  if(!p||!style)return false;
  const {x,z,yaw,width}=bay,c=Math.cos(yaw),s=Math.sin(yaw),pad=width/2+.2;
  const point=i=>[(p.getX(i)-x)*c-(p.getZ(i)-z)*s,(p.getX(i)-x)*s+(p.getZ(i)-z)*c];
  for(let i=0;i<p.count;i+=3){
    if(style.getX(i)<32||style.getX(i)>=64)continue;
    if(Math.min(p.getX(i),p.getX(i+1),p.getX(i+2))>x+pad||
       Math.max(p.getX(i),p.getX(i+1),p.getX(i+2))<x-pad||
       Math.min(p.getZ(i),p.getZ(i+1),p.getZ(i+2))>z+pad||
       Math.max(p.getZ(i),p.getZ(i+1),p.getZ(i+2))<z-pad)continue;
    const triangle=[point(i),point(i+1),point(i+2)];
    const cut=clipRingToBounds(triangle,box);
    if(cut.length<3||Math.abs(signedArea(cut))<1e-8)continue;
    const [a,b,d]=triangle,area=signedArea(triangle);
    for(const q of cut){
      const u=signedArea([a,q,d])/area,v=signedArea([a,b,q])/area;
      if((1-u-v)*p.getY(i)+u*p.getY(i+1)+v*p.getY(i+2)>foot+1e-5)return true;
    }
  }
  return false;
}

export async function auditFencePaving(){
  const api=await city();
  const {WORLD,Group,UrbanRoadCells,mappedPerimeterCells,fenceVisualBays,isFenceStyle,
    FENCE_RAILS,groundHeight,generatedPavingRing,staticRoadBends,clipRingToBounds,signedArea}=api;
  const roads=new UrbanRoadCells(false),bends=staticRoadBends(WORLD.roads);
  const rings=new Map();
  const rows=[...mappedPerimeterCells(WORLD).values()].flat();
  const cuts=[],counts={panels:rows.length,donors:0,affected:0,bays:0};
  try{
    for(const p of rows){
      const dx=(p.b[0]-p.a[0])/p.len,dz=(p.b[1]-p.a[1])/p.len;
      const half=(isFenceStyle(p.style)?Math.min(.2,p.depth):p.depth+.055)/2;
      const xs=[Math.min(p.a[0],p.b[0])-half*Math.abs(dz),Math.max(p.a[0],p.b[0])+half*Math.abs(dz)];
      const zs=[Math.min(p.a[1],p.b[1])-half*Math.abs(dx),Math.max(p.a[1],p.b[1])+half*Math.abs(dx)];
      const cells=[];
      for(let x=Math.floor(Math.min(...xs)/240);x<=Math.floor(Math.max(...xs)/240);x++)
        for(let z=Math.floor(Math.min(...zs)/240);z<=Math.floor(Math.max(...zs)/240);z++){
          const cell=roads.cells.get(x+':'+z);
          if(cell)cells.push(cell);
        }
      // Discard fully separated donors before paying for the merged street mesh.
      const box=[-p.len/2,-half,p.len/2,half];
      if(!cells.some(cell=>cell.roads.some(road=>{
        if(!rings.has(road))rings.set(road,generatedPavingRing(road,bends));
        const ring=rings.get(road);
        if(!ring)return false;
        const local=ring.map(([x,z])=>[(x-p.x)*dx+(z-p.z)*dz,(z-p.z)*dx-(x-p.x)*dz]);
        const part=clipRingToBounds(local,box);
        return part.length>=3&&Math.abs(signedArea(part))>1e-8;
      })))continue;
      counts.donors++;
      if(!isFenceStyle(p.style))continue;
      for(const cell of cells)if(!cell.root){
        // Only the walk triangles are needed. Skip building asphalt,
        // lane marks and other batches but retain normal cache disposal.
        cell.root=new Group();
        roads.cache.add(cell);
        for(const _ of roads.buildPaving(cell)){}
      }
      const [,y,z,length,h,d]=FENCE_RAILS[p.style][0];
      let mask=0;
      for(const [index,bay] of fenceVisualBays(p,groundHeight).entries()){
        const w=length*bay.width/2,bounds=[-w,half*(2*z-d),w,half*(2*z+d)];
        const foot=bay.y+(y-h/2)*bay.height;
        if(!cells.some(c=>touches(api,c.paving?.geometry,bay,bounds,foot)))continue;
        mask|=1<<index;
        counts.bays++;
      }
      if(mask){
        cuts.push([p.id,...p.a,...p.b,p.height,p.depth,p.style,mask]);
        counts.affected++;
      }
    }
  }finally{roads.dispose();}
  return {cuts,counts};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {cuts,counts}=await auditFencePaving();
  if(process.argv.includes('--write')){
    const header='// Generated by webapp/scripts/tirana/auditFencePaving.mjs --write.\n'+
      '// Map data © OpenStreetMap contributors, ODbL 1.0. No surveyed heights changed.\n'+
      '// Way, clipped endpoints, height, depth, style, mask of intersecting lower rails.\n';
    writeFileSync(new URL('fencePavingData.mjs',dir),header+'export const FENCE_PAVING=[\n'+
      cuts.map(row=>'  '+JSON.stringify(row)).join(',\n')+'\n];\n');
  }
  console.log(counts);
}

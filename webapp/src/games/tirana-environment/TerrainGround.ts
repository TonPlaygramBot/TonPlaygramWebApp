import * as T from 'three';
import {CITY_GRID} from '../tirana-east/cityTerrain.mjs';
import {URBAN_DATUM_BOUNDS} from '../tirana-east/terrainCore.mjs';
import {CHANNEL_STEP as step,channelCells} from './channelCells.mjs';

const side=32, size=side*step;
const key=(x:number,z:number)=>Math.floor(x/size)+128*Math.floor(z/size);

// Each uncut patch shares one indexed grid. For the small number of patches
// containing a river, substitute only the intersected triangles. Vertices on
// either side of the shore stay on the same plane, including in steep areas.
function patch(cuts?:number[][]){
  const positions:number[]=[],uv:number[]=[],indices:number[]=[];
  function vertex(x:number,z:number){
    const index=positions.length/3;
    positions.push(x,-.045,z);uv.push(x/3,z/3);
    return index;
  }
  for(let j=0;j<=side;j++)for(let i=0;i<=side;i++)vertex(i*step,j*step);
  const changed=new Set<number>();
  if(cuts)for(const row of cuts){
    const x=row[0]-Math.floor(row[0]/size)*size,z=row[1]-Math.floor(row[1]/size)*size;
    changed.add((z/step)*(side+1)+x/step);
    for(let n=2;n<row.length;n+=2)indices.push(vertex(x+row[n]*.001,z+row[n+1]*.001));
  }
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const a=j*(side+1)+i,c=a+side+1;
    if(!changed.has(a))indices.push(a,c,a+1,a+1,c,c+1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Raycasts use the same ground-relative coordinates as gameplay. Keep the
 * original non-recursive pick contract, with tile bounds for early rejection. */
export class TerrainGround extends T.Group {
  constructor(material:T.Material){
    super();
    this.name='Terrain with open watercourses';
    if(step!==CITY_GRID.step)throw Error('Recompile Tirana channels for this relief grid');
    const cuts=new Map<number,number[][]>();
    for(const row of channelCells()){
      const k=key(row[0],row[1]);
      let list=cuts.get(k);
      if(!list){list=[];cuts.set(k,list);}
      list.push(row);
    }
    const plain=patch();
    const [x0,z0,x1,z1]=URBAN_DATUM_BOUNDS;
    for(let x=Math.floor((x0-80)/size)*size;x<x1+80;x+=size){
      for(let z=Math.floor((z0-80)/size)*size;z<z1+80;z+=size){
        const rows=cuts.get(key(x,z));
        const mesh=new T.Mesh(rows?patch(rows):plain,material);
        mesh.position.set(x,0,z);
        mesh.receiveShadow=true;
        mesh.raycast=skipChildPick;
        this.add(mesh);
      }
    }
  }
  raycast(ray:T.Raycaster,hits:T.Intersection[]){
    for(const child of this.children)T.Mesh.prototype.raycast.call(child,ray,hits);
  }
  dispose(){
    const geometries=new Set(this.children.map(child=>(child as T.Mesh).geometry));
    geometries.forEach(geometry=>geometry.dispose());
    this.clear();this.removeFromParent();
  }
}
function skipChildPick(){}

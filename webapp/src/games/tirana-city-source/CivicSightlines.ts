import * as T from 'three';
import { CITY_GRID, cityAltitude, cityHeightField } from '../tirana-east/cityTerrain.mjs';

// Only the solid, uncut ExtrudeGeometry shells in ReferenceFacades. No
// open colonnades, interior sites, canopy, transparent or replacement meshes.
const shells = new Set([
  '460696070','462244352','460695962', // Agriculture, Infrastructure, Finance wing
  '410277122','387444374','410277109','410277110','410277119','410277120','470298324' // Arts & Polytechnic
]);
const identity = new T.Matrix4();
const seam = .02;
type Edge = { x:number; z:number; bx:number; bz:number; h:number };
type Wall = Edge & {
  ux:number; uz:number; width:number; bottom:number; top:number;
  depth:number; along:number;
};

// Read only complete front-facing quad pairs (A B D, B C D). This follows
// the rendered contour, including returns, rather than closing a bounding box.
function walls(geometry:T.BufferGeometry): Wall[] {
  const p = geometry.attributes.position;
  const edges:Edge[] = [], result:Wall[] = [];
  const same = (i:number,j:number) => p.getX(i)===p.getX(j) && p.getZ(i)===p.getZ(j);
  for(let i=0;i+5<p.count;i+=6){
    const h=p.getY(i+2);
    if(h<7 || Math.abs(p.getY(i))>1e-5 || Math.abs(p.getY(i+1))>1e-5 ||
      p.getY(i+3)!==p.getY(i+1) || p.getY(i+4)!==h || p.getY(i+5)!==h ||
      !same(i,i+2) || !same(i+2,i+5) || !same(i+1,i+3) || !same(i+1,i+4)) continue;
    edges.push({x:p.getX(i),z:p.getZ(i),bx:p.getX(i+1),bz:p.getZ(i+1),h});
  }
  for(const a of edges){
    const low=cityAltitude(a.x,a.z), high=cityAltitude(a.bx,a.bz);
    // The Agriculture entry node splits a straight wall in two. Join
    // only touching pairs, retaining the middle vertex's terrain height.
    const b=edges.find(e=>e.x===a.bx && e.z===a.bz && e.h===a.h);
    let bx=a.bx, bz=a.bz;
    if(b){
      const dx=b.bx-a.x,dz=b.bz-a.z;
      const u=a.bx-a.x,v=a.bz-a.z;
      if(Math.abs(u*dz-v*dx)<seam*Math.hypot(dx,dz) && u*(dx-u)+v*(dz-v)>0){
        bx=b.bx; bz=b.bz;
      }
    }
    const width=Math.hypot(bx-a.x,bz-a.z);
    if(width<8)continue;
    const end=cityAltitude(bx,bz);
    result.push({...a,bx,bz,width,ux:(bx-a.x)/width,uz:(bz-a.z)/width,
      bottom:Math.max(low,high,end)+.2,top:Math.min(low,high,end)+a.h-.2,depth:0,along:0});
  }
  return result;
}

/** Conservative main-camera visibility for small, fully bounded vehicle
 * groups. Input sphere is world-space before CityRelief's vertical lift. */
export class CivicSightlines {
  private readonly cache = new WeakMap<T.BufferGeometry,Wall[]>();
  private readonly active:Wall[]=[];
  private readonly eye=new T.Vector3();
  private readonly frustum=new T.Frustum();
  private readonly projection=new T.Matrix4();
  private datum=0;

  begin(camera:T.Camera,reference:T.Group):boolean {
    this.active.length=0;
    if(!(camera instanceof T.PerspectiveCamera))return false;
    for(let o:T.Object3D|null=reference;o;o=o.parent)if(!o.visible)return false;
    camera.getWorldPosition(this.eye);
    this.datum=cityAltitude(this.eye.x,this.eye.z);
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    reference.updateWorldMatrix(true,false);
    for(const group of reference.children){
      if(!group.visible || !shells.has(group.userData.osmWay))continue;
      const mesh=group.children[0]; // shell is the first batch, never infer it from a wall colour
      if(!(mesh instanceof T.Mesh) || !mesh.visible || !mesh.layers.test(camera.layers))continue;
      const m=mesh.material, g=mesh.geometry;
      if(!(m instanceof T.MeshStandardMaterial) || !m.visible || m.transparent || m.opacity!==1 ||
         m.side!==T.FrontSide || !m.depthWrite || !m.colorWrite || m.alphaTest || m.alphaHash ||
         m.clippingPlanes?.length || m.displacementMap || m.wireframe || m.userData.tiranaAbsolute ||
         !/^tirana-finance-finish-v1:(plaster|limestone)$/.test(m.customProgramCacheKey()) ||
         g.index || g.drawRange.start || g.drawRange.count<g.attributes.position.count)continue;
      mesh.updateWorldMatrix(true,false);
      if(!mesh.matrixWorld.equals(identity) || (mesh.frustumCulled && !this.frustum.intersectsObject(mesh)))continue;
      let list=this.cache.get(g);
      if(!list){list=walls(g);this.cache.set(g,list);}
      for(const w of list){
        const x=this.eye.x-w.x,z=this.eye.z-w.z;
        w.depth=z*w.ux-x*w.uz;
        if(w.depth<=1 || w.depth>180)continue;
        w.along=x*w.ux+z*w.uz;
        // No clipped walls. A ray can only be blocked by geometry between
        // the camera's near and far planes, including the terrain shift.
        const view=camera.matrixWorldInverse.elements;
        const d=w.depth*(view[10]*w.ux-view[2]*w.uz);
        const u=view[2]*w.ux+view[10]*w.uz;
        const y=this.eye.y+this.datum;
        const d0=d+w.along*u, d1=d0-w.width*u;
        const y0=(y-w.bottom)*view[6], y1=(y-w.top)*view[6];
        if(Math.min(d0,d1)+Math.min(y0,y1)>camera.near+.1 &&
           Math.max(d0,d1)+Math.max(y0,y1)<camera.far-.1)this.active.push(w);
      }
    }
    return this.active.length>0;
  }

  hides(center:T.Vector3,radius:number):boolean {
    if(!this.active.length || !(radius>0 && radius<=10))return false;
    const x=center.x-this.eye.x,z=center.z-this.eye.z;
    let lower=0,upper=0,measured=false;
    for(const w of this.active){
      const depth=x*w.uz-z*w.ux;
      if(!(depth>w.depth+radius+.2))continue;
      // Bound every ray to the sphere by ratios across a circumscribed
      // box. Test both extremes of wall depth even at an OSM split node.
      const near=(w.depth-seam)/(depth+radius),far=(w.depth+seam)/(depth-radius);
      const u=x*w.ux+z*w.uz;
      if(w.along+Math.min(u*near,u*far)-radius*far<.25 ||
         w.along+Math.max(u*near,u*far)+radius*far>w.width-.25)continue;
      if(!measured){
        // CityRelief interpolates the grid triangles. Bound all vertices
        // touching this vehicle's XZ footprint, not just its origin.
        const g=CITY_GRID, field=cityHeightField();
        const x0=Math.floor((center.x-radius-g.x)/g.step),x1=Math.ceil((center.x+radius-g.x)/g.step);
        const z0=Math.floor((center.z-radius-g.z)/g.step),z1=Math.ceil((center.z+radius-g.z)/g.step);
        if(x0<0 || z0<0 || x1>=g.nx || z1>=g.nz)return false;
        let lo=this.datum,hi=this.datum;
        for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
          const h=field[j*g.nx+i];lo=Math.min(lo,h);hi=Math.max(hi,h);
        }
        lower=center.y-radius+lo;upper=center.y+radius+hi;measured=true;
      }
      const eye=this.eye.y+this.datum;
      if(eye+(lower-eye)*(lower<eye?far:near)>w.bottom &&
         eye+(upper-eye)*(upper>eye?far:near)<w.top)return true;
    }
    return false;
  }
}

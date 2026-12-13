import * as T from 'three';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {buildingGround,groundHeight} from '../tirana-east/terrainCore.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import {GARDEN_BUILDING,ZOGU_I_ZI,karlTopiaIsland} from './junctionLandmarks.mjs';

const tau = Math.PI * 2;
type Vertex = [number, number, number];
const polar = (radius:number, y:number, angle:number): Vertex =>
  [radius*Math.cos(angle), y, radius*Math.sin(angle)];

/** Pack the stone, paving and low planting into opaque, vertex-coloured batches. */
export class GardenSurface {
  private positions:number[] = [];
  private colors:number[] = [];
  private ink = new T.Color();
  triangle(a:Vertex, b:Vertex, c:Vertex, color:number, tip=color) {
    this.positions.push(...a, ...b, ...c);
    const shade = this.ink.setHex(color);
    this.colors.push(shade.r, shade.g, shade.b, shade.r, shade.g, shade.b);
    shade.setHex(tip);
    this.colors.push(shade.r, shade.g, shade.b);
  }
  face(a:Vertex, b:Vertex, c:Vertex, d:Vertex, color:number) {
    this.triangle(a,b,c,color); this.triangle(c,d,a,color);
  }
  band(r1:number, y1:number, r2:number, y2:number, color:number, n=64) {
    for (let i=0; i<n; i++) {
      const a=i*tau/n, b=(i+1)*tau/n;
      this.face(polar(r1,y1,a),polar(r1,y1,b),polar(r2,y2,b),polar(r2,y2,a),color);
    }
  }
  build(name:string, roughness=.89) {
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness});
    const mesh = new T.Mesh(g,m);
    mesh.name = name;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** Continuous curved ribbons, moving spray flecks and landing rings share
 * one allocation. The caller supplies simulation time, including on resume. */
export class GardenJets {
  readonly mesh:T.Mesh;
  private readonly positions:T.BufferAttribute;
  private last=-Infinity;

  constructor(private count:number, private radius:number, private y:number, private narrowSpan?:number) {
    // 12 ribbon spans, 10 spray flecks, one 10-sided landing ripple per jet.
    const triangles = count * (24+10+20);
    this.positions = new T.BufferAttribute(new Float32Array(triangles*9),3).setUsage(T.DynamicDrawUsage);
    const g = new T.BufferGeometry().setAttribute('position',this.positions);
    this.mesh = new T.Mesh(g, new T.MeshBasicMaterial({
      color:0xd4f5ff,transparent:true,opacity:.78,side:T.DoubleSide,depthWrite:false,forceSinglePass:true
    }));
    this.mesh.name='Fountain:streams-and-spray';
    this.update(0,0,false);
    g.computeVertexNormals();
    g.boundingSphere = new T.Sphere(new T.Vector3(0,y+1,0),radius+1.5);
  }

  update(seconds:number, distance:number, battery:boolean) {
    this.mesh.visible = distance < (battery ? 99 : 214);
    if (!this.mesh.visible || !Number.isFinite(seconds) ||
        (seconds>=this.last && seconds-this.last < (battery ? .125 : .05))) return;
    this.last = seconds;
    const {positions:p, count, radius, y} = this;
    const scale = Math.min(1,radius/7);
    let next = 0;
    for (let j=0; j<count; j++) {
      const a=tau*j/count, dx=Math.cos(a), dz=Math.sin(a);
      // Alternating heights leave the centre of each mapped basin clear.
      const phase=seconds*.93+j*.31;
      const height=scale*((j%2 ? 2.05 : 3.35)+.29*Math.sin(phase));
      const span=radius*(this.narrowSpan ?? (j%2 ? .245 : .338));
      const start=radius*.836;
      let px=dx*start, py=y, pz=dz*start, pw=.069*scale;
      for (let i=1;i<=12;i++) {
        const t=i/12, r=start-span*t;
        const x=dx*r, z=dz*r, h=y+4*height*t*(1-t);
        const width=scale*(.068-.024*t+.054*t*t*t);
        // Twist the section so that streams stay visible on the approach.
        const u=dx*.57-dz*.82, v=dz*.57+dx*.82;
        p.setXYZ(next++,px-u*pw,py,pz-v*pw);
        p.setXYZ(next++,px+u*pw,py,pz+v*pw);
        p.setXYZ(next++,x-u*width,h,z-v*width);
        p.setXYZ(next++,x-u*width,h,z-v*width);
        p.setXYZ(next++,px+u*pw,py,pz+v*pw);
        p.setXYZ(next++,x+u*width,h,z+v*width);
        px=x;py=h;pz=z;pw=width;
      }
      for (let i=0;i<10;i++) {
        const t=((phase+i*.1)%1+1)%1, angle=i*2.4+a;
        const scatter=scale*(.04+t*.32), rad=start-span*t;
        const x=dx*rad+scatter*Math.cos(angle), z=dz*rad+scatter*Math.sin(angle);
        const h=y+4*height*t*(1-t)*(1+.095*Math.cos(angle)), width=.061*scale;
        p.setXYZ(next++,x-width,h,z);
        p.setXYZ(next++,x+width,h,z+width);
        p.setXYZ(next++,x,h+width*2.2,z-width);
      }
      // Keep the smaller basin's ripple band outside its memorial pad.
      const rippleSpan=this.narrowSpan===undefined ? .59 : .27;
      const outer=scale*(.16+rippleSpan*((phase%1+1)%1)), inner=outer-.054*scale;
      for (let i=0;i<10;i++) {
        const u=tau*i/10,v=tau*(i+1)/10;
        const x1=Math.cos(u),z1=Math.sin(u),x2=Math.cos(v),z2=Math.sin(v);
        p.setXYZ(next++,px+x1*inner,y+.018,pz+z1*inner);
        p.setXYZ(next++,px+x1*outer,y+.018,pz+z1*outer);
        p.setXYZ(next++,px+x2*outer,y+.018,pz+z2*outer);
        p.setXYZ(next++,px+x1*inner,y+.018,pz+z1*inner);
        p.setXYZ(next++,px+x2*outer,y+.018,pz+z2*outer);
        p.setXYZ(next++,px+x2*inner,y+.018,pz+z2*inner);
      }
    }
    p.needsUpdate=true;
  }
}

const material=(color:number,roughness:number,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
type Track=Parameters<typeof ribbonExclusion>[0];

export class UrbanJunctionDetails {
  readonly group=new T.Group();
  private sites:{object:T.Group;x:number;z:number;reach:number;build:()=>void}[]=[];
  private disposed=false;
  private jets?:GardenJets;
  constructor(track?:Track,world:Parameters<typeof karlTopiaIsland>[0]=NEIGHBOURHOOD){
    this.group.name='Tirana:source-backed-west-junctions';
    const fountain=new T.Group(), garden=new T.Group();
    fountain.name='Zogu i Zi · landscaped fountain';
    garden.name='21 Dhjetori · Tirana Garden Building';
    const site=karlTopiaIsland(world);
    const excludes=track?ribbonExclusion(track):null;
    if(site&&!excludes?.(site.x,site.z,site.radius)){
      fountain.position.set(site.x,groundHeight(site.x,site.z),site.z);
      fountain.userData={source:ZOGU_I_ZI.source,grass:'way/457941832',design:'estimated landscaping within mapped lawn'};
      this.sites.push({object:fountain,x:site.x,z:site.z,reach:470,build:()=>this.buildFountain(fountain)});
      this.group.add(fountain);
    }
    this.sites.push({object:garden,x:GARDEN_BUILDING.x,z:GARDEN_BUILDING.z,reach:770,build:()=>this.buildGarden(garden)});
    this.group.add(garden);
  }
  private buildFountain(root:T.Group) {
    const {radius:r,poolRadius:p}=ZOGU_I_ZI;
    // Low stone edging, staggered setts, sloping sod and a raised pool lip.
    const apron=new GardenSurface();
    apron.band(r,.04,r,.255,0x928c80);
    apron.band(r-1.5,.255,r,.255,0x695f53);
    const stone=[0xb1ab9f,0x968f81,0xc1bcae,0xaca69d,0xb6a998];
    for (let row=0;row<3;row++) for (let i=0;i<112;i++) {
      const a=(i+.5*row+.016)*tau/112,b=a+.968*tau/112;
      const d=r-1.495+row*.49,e=d+.47;
      apron.face(polar(d,.273,a),polar(d,.273,b),polar(e,.273,b),polar(e,.273,a),stone[(i*7+row*11)%stone.length]);
    }
    apron.band(r-4.4,.43,r-1.5,.26,0x627d40);
    apron.band(p+2,.46,r-4.4,.43,0x537336);
    apron.band(p+.55,.375,p+2,.46,0x485f30);
    apron.band(p+.55,.375,p+.55,.718,0x948f7f);
    apron.band(p,.718,p+.55,.718,0xd1c7ad);
    apron.band(p,.56,p,.718,0x817f72);
    root.add(apron.build('Karl Topia:cobbled-apron'));
    const planting=new GardenSurface();
    // Low, scalloped planting in concentric arcs keeps the basin visible.
    for (let i=0;i<120;i++) {
      const a=i*tau/120, b=a+tau/120;
      const y=.67+.12*Math.cos(8*a), h=.67+.12*Math.cos(8*b);
      const color=[0x36582d,0x416836,0x456d38,0x496936][(i*7)%4];
      planting.face(polar(15.5,.412,a),polar(15.5,.412,b),polar(16,h,b),polar(16,y,a),color);
      planting.face(polar(16,y,a),polar(16,h,b),polar(16.7,.413,b),polar(16.7,.413,a),color);
      const rad=19.4+.42*Math.sin(a*8), x=rad*Math.cos(a), z=rad*Math.sin(a);
      for (let j=0;j<4;j++) {
        const phi=j*2.4+i,dx=Math.cos(phi),dz=Math.sin(phi);
        planting.triangle([x-.21*dz,.345,z+.21*dx],[x+.21*dz,.345,z-.21*dx],
          [x+.31*dx,.578+(j%2)*.15,z+.31*dz],0x3b5b25,j===2 ? 0xe6ae65 : 0x9cab54);
      }
    }
    root.add(planting.build('Karl Topia:planting'));
    const basin=new GardenSurface();
    for(let i=0;i<64;i++){
      basin.triangle([0,.587,0],polar(p*.62,.587,(i+1)*tau/64),polar(p*.62,.587,i*tau/64),0x337477);
    }
    basin.band(p*.62,.587,p*.95,.587,0x428d8a);
    basin.band(p*.95,.587,p,.587,0x336c6b);
    root.add(basin.build('Karl Topia:water',.24));
    this.jets = new GardenJets(16,p,.587);
    root.add(this.jets.mesh);
  }
  private buildGarden(root:T.Group){
    type Stamp=[x:number,y:number,z:number,w:number,h:number,d:number,ry:number,tone?:number];
    const depth=.58, matte:Stamp[]=[],glass:Stamp[]=[],plants:Stamp[]=[];
    const placed=new Set<string>();
    for(const building of NEIGHBOURHOOD.buildings){
      const levels=GARDEN_BUILDING.levels[building.id];if(!levels)continue;
      const first=buildingGround(building),roof=building.h+first;
      const floor=(roof-first)/levels;
      for(const edge of facadeEdges(building.p)){
        if(edge.length<3.1)continue;
        const {a,ux,uz,nx,nz,x,z,length}=edge;
        // The two flat podium source parts share edges. Paint each one once.
        const key=[edge.a.join(':'),edge.b.join(':')].sort().join('|')+':'+roof;
        if(placed.has(key))continue;placed.add(key);
        const rot=-Math.atan2(uz,ux);
        // Orange-red ledges and uprights sit proud of the original glazing.
        // Measured footprint and heights remain owned by existing OSM shells.
        const bays=Math.max(1,Math.round(length/3.7)), span=length/bays;
        glass.push([x+nx*.086,(roof+first)/2+.012,z+nz*.086,length-.10,roof-first-.09,1,Math.atan2(nx,nz)]);
        for(let row=0;row<=levels;row++){
          const y=first+row*floor+.07,beam=row===levels?.15:.21;
          matte.push([x+nx*depth/2,y,z+nz*depth/2,length,beam,depth,rot]);
        }
        for(let column=0;column<=bays;column++){
          const u=column*span,px=a[0]+ux*u,pz=a[1]+uz*u;
          matte.push([px+nx*depth/2,(roof+first)/2,pz+nz*depth/2,.14,roof-first,depth,rot]);
        }
        for(let row=levels===4?1:4;row<levels;row++){
          for(let column=0;column<bays;column++){
            if((column*7+row*3+Math.round(length))%8>=2)continue;
            const u=(column+.63)*span,px=a[0]+ux*u,pz=a[1]+uz*u,y=first+row*floor;
            matte.push([px+nx*.31,y+.22,pz+nz*.31,span*.53,.35,.31,rot]);
            for(let j=-1;j<=1;j++){
              const size=.36+((row+column+j+1)%3)*.045;
              plants.push([px+nx*.32+ux*j*.36,y+.55,pz+nz*.32+uz*j*.36,size,.79*size,size,j,.8+((row+j+1)%3)*.1]);
            }
          }
        }
      }
    }
    const stamp=new T.Object3D(),shade=new T.Color();
    const add=(geometry:T.BufferGeometry,finish:T.MeshStandardMaterial,stamps:Stamp[])=>{
      if(!stamps.length){geometry.dispose();finish.dispose();return;}
      geometry.computeBoundingSphere();
      const mesh=new T.InstancedMesh(geometry,finish,stamps.length);
      stamps.forEach(([x,y,z,w,h,d,ry,tone],i)=>{
        stamp.position.set(x,y,z);stamp.rotation.y=ry;stamp.scale.set(w,h,d);stamp.updateMatrix();
        mesh.setMatrixAt(i,stamp.matrix);
        if(tone!==undefined)mesh.setColorAt(i,shade.setRGB(tone,tone,tone));
      });
      mesh.computeBoundingSphere();mesh.receiveShadow=true;root.add(mesh);
    };
    add(new T.BoxGeometry(),material(0xab4328,.73,.14),matte);
    add(new T.PlaneGeometry(),material(0x3e4d4b,.4,.2),glass);
    add(new T.IcosahedronGeometry(1,0),material(0x4e6538,.92),plants);
  }
  update(viewer?:{x:number;z:number},battery=false,seconds=0){
    if(!viewer||this.disposed)return;
    for(const site of this.sites){
      const distance=Math.hypot(site.x-viewer.x,site.z-viewer.z);
      site.object.visible=distance<site.reach*(battery?.76:1);
      if(site.object.visible&&!site.object.children.length)site.build();
      if(site.object===this.jets?.mesh.parent)this.jets.update(seconds,distance,battery);
    }
  }
  dispose(){
    this.disposed=true;
    this.group.traverse(o=>{if(o instanceof T.Mesh){if(o instanceof T.InstancedMesh)o.dispose();o.geometry.dispose();(o.material as T.Material).dispose();}});
    this.group.clear();this.group.removeFromParent();this.sites=[];this.jets=undefined;
  }
}

import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {Exterior,face,type Face} from './CentralArchitecture';
import {facadeEdges} from './sourceCore.mjs';

// OSM 459085867 v15 (2024-06-17), entrance 11178555838 (2023-09-09).
// The way was labelled Urban Development in 2017–18. No tenant inferred
// from the old photographs. InstitutionLayer retains the source name/flag.
// Visual references only, Andrew Milligan sumo, 2019-08-20, CC BY 2.0:
// https://commons.wikimedia.org/wiki/File:Ministry_of_Urban_Development,_Tirana_(49605672888).jpg
// https://commons.wikimedia.org/wiki/File:Ministry_of_Urban_Development,_Tirana_(49606177646).jpg
const plaster=-1, glass=0x354555, stone=0xcbbfb1, ivory=0xece6d9, slate=0x645f60;
type Building={id:string;p:number[][];h:number};

// Original painted trellis. One repeat per bay in metres. Leave the first
// rows white for vertex-tinted stone, joinery and shutters on this draw.
function trellis(){
  const w=128,h=256, pixels=new Uint8Array(w*h*4);
  const delta=(t:number)=>Math.abs(t-Math.round(t));
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
    const u=(x+.5)/w,v=(y+.5)/h;
    if(v<.125){pixels.fill(255,k,k+4);continue;}
    const height=3+(v-.18)*12.25;
    const t=(height-3)/3.81;
    const across=Math.min(delta(t-u),delta(t+u));
    const along=delta(13*u)/13;
    const lattice=across<.031 && (across<.014 || along<.019);
    const dx=4*delta(u),dy=height-11.56;
    const rosette=Math.hypot(dx,dy)<.38+.097*Math.cos(8*Math.atan2(dy,dx));
    const gold=height<10.62?lattice:rosette;
    const grain=(((x*2654435761 ^ y*197897)>>>11)%11)-5;
    pixels[k]=(gold?238:200)+grain;
    pixels[k+1]=(gold?186:61)+grain;
    pixels[k+2]=(gold?98:43)+grain;
    pixels[k+3]=255;
  }
  const tile=new T.DataTexture(pixels,w,h);
  tile.name='Tirana:Abdi:floral-lattice';
  tile.colorSpace=T.SRGBColorSpace;
  tile.wrapS=T.RepeatWrapping;
  tile.minFilter=T.LinearMipmapLinearFilter;
  tile.magFilter=T.LinearFilter;
  tile.generateMipmaps=true;
  tile.needsUpdate=true;
  return tile;
}

/** Shallow facing on the two retained street segments. The paired bays,
 * dimensions and relief are interpretations, not measurements. */
export function abdiMinistry(b:Building|undefined):T.Group|undefined {
  if(!b || b.id!=='459085867' || b.h!==12.8 || b.p.length!==14)return;
  const anchors=[[84.1,41.73],[103.42,39.47],[129.28,36.46],[131.63,56.53]];
  if(!anchors.every(([x,z],i)=>Math.hypot(b.p[i][0]-x,b.p[i][1]-z)<.03))return;
  const edges=facadeEdges(b.p);
  if(edges.length!==14 || edges[0].nz>-.99 || edges[1].nz>-.99)return;
  const w=edges[0].length,e=edges[1].length;
  const west=face(edges[0]),east=face(edges[1]);
  const f:Face=(u,y,d)=>u<0?east(u+e/2,y,d):west(u-w/2,y,d);
  const o=new Exterior();
  const group=new T.Group();
  group.name='Tirana:Abdi:459085867';
  group.userData.osmWay=b.id;

  // Central shell glazing protrudes .08 m, the civic base/crown .178 m.
  // Preserve the existing plaque at .30 m and the pole attachment at .31 m.
  for(const [x,width] of [[-e/2,e],[w/2,w]]){
    o.pane(f,slate,x,1.51,width,3.02,.199);
    o.pane(f,stone,x,.285,width,.57,.214);
    o.pane(f,plaster,x,7.9,width,9.8,.196);
    o.pane(f,stone,x,2.928,width,.189,.228);
    o.ledge(f,ivory,x,10.64,width,.198,.393,.178);
    o.pane(f,stone,x,10.475,width,.135,.264);
    o.pane(f,ivory,x,12.04,width,.118,.232);
    o.ledge(f,ivory,x,12.661,width,.242,.417,.156);
  }
  for(const [x,dx] of [[-e,.0],[w,.197]]){
    o.quad(stone,f(x,0,dx),f(x,0,.197-dx),f(x,12.8,.197-dx),f(x,12.8,dx));
  }

  // A pointed arch with a projecting, angled stone reveal. The backing
  // colour is visible in the lunette above each rectangular window.
  function arch(x:number,y:number,r:number,rise:number,depth:number,c:number){
    const point=(i:number,border:number,d:number)=>{
      const u=(i-4)/4;
      return f(x+u*(r+border),y+(rise+border)*Math.sqrt(1-Math.abs(u)),d);
    };
    for(let i=0;i<8;i++){
      const a=point(i,0,depth),z=point(i+1,0,depth);
      o.triangle(c,f(x,y,depth),z,a);
      o.quad(stone,a,z,point(i+1,.072,depth+.048),point(i,.072,depth+.048));
    }
  }

  function opening(x:number,entry:boolean){
    const trim=entry?ivory:stone;
    o.pane(f,trim,x,1.82,2.82,3.64,.231);
    o.pane(f,ivory,x,3.62,2.93,.088,.278);
    o.pane(f,ivory,x,1.191,2.085,2.366,.243);
    o.pane(f,entry?slate:glass,x,1.237,1.832,2.014,.249);
    o.pane(f,ivory,x,1.23,.073,2.081,.274);
    arch(x,2.355,.971,.538,.244,glass);
    if(entry){
      for(const side of [-1,1]){
        o.pane(f,ivory,side*.484,1.224,.82,2.239,.261);
        for(const y of [.526,1.231,1.936]){
          o.pane(f,stone,side*.484,y,.658,.522,.275);
          o.pane(f,ivory,side*.484,y,.602,.465,.294);
        }
        o.ledge(f,slate,side*.161,1.12,.036,.297,.368,.267);
      }
      o.ledge(f,stone,x,.052,2.276,.104,.437,.185);
    }else{
      for(const y of [.674,1.866])o.pane(f,ivory,x,y,1.831,.061,.268);
    }
  }

  for(let i=-6;i<=4;i++){
    const x=i*(i<0?e/6.5:w/4.5);
    opening(x,i===0);
    for(const y of [4.258,7.494]){
      o.pane(f,ivory,x,y+1.108,1.412,2.19,.222);
      o.pane(f,ivory,x,y+2.344,1.874,.994,.221);
      o.pane(f,glass,x,y+1.012,1.184,1.81,.252);
      o.pane(f,ivory,x,y+1.01,.064,1.83,.288);
      for(const v of [.553,1.537])o.pane(f,ivory,x,y+v,1.202,.047,.276);
      o.ledge(f,ivory,x,y,1.612,.101,.379,.207);
      arch(x,y+1.969,.633,.696,.251,0x993826);
    }
    o.pane(f,ivory,x,11.413,.977,1.343,.239);
    o.pane(f,glass,x,11.385,.798,1.166,.252);
    o.pane(f,ivory,x,11.408,.047,1.261,.27);
    o.pane(f,ivory,x,11.747,.81,.048,.274);
  }

  const parts:T.BufferGeometry[]=[];
  const tile=trellis();
  const masonry=new T.MeshStandardMaterial({vertexColors:true,map:tile,roughness:.82});
  masonry.addEventListener('dispose',()=>tile.dispose());
  function mount(g:T.BufferGeometry,m:T.MeshStandardMaterial){
    const mesh=new T.Mesh(g,m);
    mesh.name=group.name+(m===masonry?':stone':':panes');
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  o.finish((colour,g)=>{
    if(colour===glass){
      mount(g,new T.MeshStandardMaterial({color:glass,roughness:.24,metalness:.26}));
      return;
    }
    const p=g.attributes.position,uv=g.attributes.uv;
    const color=new T.Color(colour===plaster?0xffffff:colour);
    const rgb=new Uint8Array(3*p.count);
    for(let i=0;i<p.count;i++){
      rgb[i*3]=Math.round(color.r*255);
      rgb[i*3+1]=Math.round(color.g*255);
      rgb[i*3+2]=Math.round(color.b*255);
      if(colour!==plaster)continue;
      const dx=p.getX(i)-b.p[1][0],dz=p.getZ(i)-b.p[1][1];
      const a=dx>0?edges[1]:edges[0];
      const u=dx*a.nz-dz*a.nx;
      uv.setXY(i,.5+u*(u<0?6.5/e:4.5/w),.18+(p.getY(i)-3)/12.25);
    }
    parts.push(g.setAttribute('color',new T.Uint8BufferAttribute(rgb,3,true)));
  });
  const merged=mergeGeometries(parts,false);
  for(const g of parts)g.dispose();
  if(!merged){masonry.dispose();return;}
  mount(merged,masonry);
  return group;
}

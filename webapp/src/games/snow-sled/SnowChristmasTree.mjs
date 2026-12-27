import * as T from 'three';
// Tree geometry and instance placement extracted exactly from TPG-authored
// FestivalVenue.mjs at ec87941, blob def4f3a85bae0a7d52ddb9ec8b3575e81cb8fb51.
// Original Festival route, layout, games and plazas deliberately absent.
const PALETTE={navy:0x152738,cream:0xe0d5bb,brass:0xc89e54,wood:0x7d4d2c,stone:0x8f8c83,steel:0x444e56,glass:0x879baa,green:0x1f5e42,red:0xa63d35,white:0xe9e7da,black:0x151a20,blue:0x34658a,amber:0xffbd66,leaf:0x235c39,leaf2:0x316b45,pine:0xffffff,treeGold:0xd7a84e,treeRuby:0xa92730,earth:0x594d3a};
const V=new T.Vector3(),Q=new T.Quaternion(),E=new T.Euler(),S=new T.Vector3(),M=new T.Matrix4();
function matrix(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){V.set(x,y,z);E.set(rx,ry,rz);Q.setFromEuler(E);S.set(sx,sy,sz);return M.compose(V,Q,S).clone()}
function makeMaterials(){const result={};for(const [name,color] of Object.entries(PALETTE))result[name]=new T.MeshStandardMaterial({color,roughness:name==='brass'?.31:name==='treeGold'?.27:name==='treeRuby'?.34:name==='glass'?.19:name==='wood'?.65:.82,metalness:name==='brass'?.75:name==='treeGold'?.72:name==='treeRuby'?.19:name==='steel'?.65:0,vertexColors:name==='pine',side:name==='pine'?T.DoubleSide:T.FrontSide,emissive:name==='amber'?0xffa943:0x000000,emissiveIntensity:name==='amber'?1.5:0});return result;}

export class SnowChristmasTree {
 constructor(){
  this.group=new T.Group();this.group.name='Snow Sled Christmas tree';
  this.materials=makeMaterials();
  // Create exactly the former tree's geometry, excluding all pavilion meshes.
  this.geometries={cylinder:new T.CylinderGeometry(.5,.5,1,12),branch:this.makeBranch(),pineBough:this.makePineBough(),treeLamp:new T.OctahedronGeometry(.5,0),treeBauble:new T.SphereGeometry(.5,8,5),treeStar:this.makeTreeStar()};
  this.batches=new Map();this.buildTree();this.disposed=false;
  for(const {geo,mat,matrices} of this.batches.values()){
   const mesh=new T.InstancedMesh(this.geometries[geo],this.materials[mat],matrices.length);mesh.name=`Christmas tree ${geo}/${mat}`;matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=false;mesh.receiveShadow=true;this.group.add(mesh);
  }
  this.batches.clear();
 }
 add(geo,mat,parent,...args){const key=geo+':'+mat;let bucket=this.batches.get(key);if(!bucket){bucket={geo,mat,matrices:[]};this.batches.set(key,bucket);}const m=matrix(...args);if(parent)m.premultiply(parent);bucket.matrices.push(m);}
   makeBranch(){// Layered irregular conifer canopy. Variable radial outline retains a dense serrated silhouette.
    const n=32,v=[],idx=[];for(let row=0;row<3;row++)for(let i=0;i<n;i++){let a=i*Math.PI*2/n;const r=[.51,.34,.045][row]*(1+.10*Math.sin(i*9.2+row*3)+.055*Math.sin(i*4.3));v.push(Math.cos(a)*r,[0,.50,1][row]+(row===0?.09*Math.sin(i*2.8):0),Math.sin(a)*r);}
    for(let row=0;row<2;row++)for(let i=0;i<n;i++){let a=row*n+i,b=row*n+(i+1)%n;idx.push(a,b+n,b,a,a+n,b+n)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();return g;
  }
  // One small original bough mesh: tapered, staggered side shoots, dark lower surfaces.
  // Vertex tint is baked in; no texture, alpha cards or per-needle draw call.
  makePineBough(){
    const positions=[],colors=[],indices=[],n=8;
    const greens=[new T.Color(0x173e2a),new T.Color(0x2f6941),new T.Color(0x1d5234),new T.Color(0x102f22)];
    const widths=[.09,.29,.42,.38,.34,.27,.15,.015];
    for(let i=0;i<n;i++){
      const t=i/(n-1),w=widths[i],y=.22-.32*t+.10*Math.sin(t*Math.PI);
      const skew=.055*Math.sin(i*2.7),zz=i===0?0:t;
      const verts=[[-w,y-.035,zz+.025*Math.sin(i*2.1)],[skew,y+.11*(1-t)+.025,zz],[w,y-.045,zz+.025*Math.cos(i*2.8)],[skew,y-.11*(1-t)-.018,zz]];
      for(let j=0;j<4;j++){positions.push(...verts[j]);const c=greens[j].clone().multiplyScalar(.9+.11*Math.sin(i*3.9+j*5.8));colors.push(c.r,c.g,c.b);}
      if(i>0)for(let j=0;j<4;j++){const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4,c=i*4+(j+1)%4,d=i*4+j;indices.push(a,c,b,a,d,c);}
    }
    indices.push(0,1,2,0,2,3,28,30,29,28,31,30);
    // Two slender triangular shoots on each outward edge, using the same solid geometry batch.
    for(let i=1;i<7;i++)for(const side of [-1,1]){
      const t=i/(n-1),w=widths[i],y=.22-.32*t+.10*Math.sin(t*Math.PI),k=positions.length/3;
      positions.push(side*w*.65,y+.005,t-.065,side*(w+.10*(1-t)),y-.065,t+.05,side*w*.73,y+.035,t+.12);
      const c=new T.Color(0x285f3a).multiplyScalar(.88+.10*Math.sin(i*2.3+side));for(let j=0;j<3;j++)colors.push(c.r,c.g,c.b);
      if(side<0)indices.push(k,k+1,k+2);else indices.push(k,k+2,k+1);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
  }
  makeTreeStar(){
    const path=new T.Shape();
    for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.21:.50,x=Math.cos(a)*r,y=Math.sin(a)*r;if(i===0)path.moveTo(x,y);else path.lineTo(x,y);}
    path.closePath();const g=new T.ExtrudeGeometry(path,{depth:.055,bevelEnabled:false});g.translate(0,0,-.0275);return g;
  }
  buildTree(){const B=(g,m,...a)=>this.add(g,m,null,...a);B('cylinder','stone',0,.13,0,8.4,.26,8.4);B('cylinder','earth',0,.28,0,7.65,.16,7.65);B('cylinder','wood',0,3.4,0,.65,6.6,.65);
    // Dense darker inner needles are kept inside the layered, radially staggered boughs.
    // All foliage, ornaments and bulbs remain inside the existing 4.2 m tree bed.
    for(let row=0;row<14;row++){
      const y=1.10+row*1.02,R=3.52*(1-row/15),phase=row*2.39996323;
      B('branch',row%2?'leaf':'leaf2',0,y,0,R*1.04,2.22,R*1.04,0,phase,0);
      const n=Math.max(5,12-Math.floor(row/2));
      for(let i=0;i<n;i++){
        const a=phase+i*Math.PI*2/n+.07*Math.sin(i*3.1+row*2.7),r=R*(.14+.02*Math.sin(i+row)),length=R*(.86+.035*Math.cos(i*2.1+row));
        B('pineBough','pine',Math.sin(a)*r,y+.48+.14*Math.sin(i*2.1+row),Math.cos(a)*r,R*(.91+.09*Math.cos(i*4.7+row)),.95+R*.27,length,0,a,.035*Math.sin(i*2.4));
        if(i%2===0){const b=a+Math.PI/n;B('pineBough','pine',Math.sin(b)*R*.16,y+.98,Math.cos(b)*R*.16,R*.66,.82+R*.16,R*.67,0,b,.04*Math.cos(i*2.7));}
      }
      // Seeded (no random global state), irregular tiny warm lamps and larger reflective baubles.
      const bulbs=Math.max(8,Math.round(R*8));
      for(let i=0;i<bulbs;i++){
        const a=phase+i*Math.PI*2/bulbs+.10*Math.sin(i*2.13+row),rad=R*(.87+.065*Math.sin(i*4.27+row)),yy=y+.32+.25*(.5+.5*Math.cos(i*2.7+row));
        B('treeLamp','amber',Math.sin(a)*rad,yy,Math.cos(a)*rad,.105,.145,.105,0,a,.17);
        if(i%4===1){const k=a+.12,rr=rad*.94,d=.19+.025*Math.sin(i*1.7+row);B('treeBauble',(i+row)%3===0?'treeGold':'treeRuby',Math.sin(k)*rr,yy-.17,Math.cos(k)*rr,d,d,d);}
      }
    }
    // Two true five-point star silhouettes retain visibility from around the ring.
    B('treeStar','treeGold',0,16.43,0,1,1,1);B('treeStar','treeGold',0,16.43,0,1,1,1,0,Math.PI/2,0);
    B('treeLamp','amber',0,16.43,0,.22,.22,.22);
  }

 dispose(){if(this.disposed)return;this.disposed=true;this.group.removeFromParent();for(const mesh of this.group.children)mesh.dispose();Object.values(this.geometries).forEach(g=>g.dispose());Object.values(this.materials).forEach(m=>m.dispose());this.group.clear();}
}
export const CHRISTMAS_TREE_RADIUS=4.2;


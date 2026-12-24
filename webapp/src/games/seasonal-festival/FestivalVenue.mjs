import * as T from 'three';
import {FESTIVAL,createFestivalLayout,walkableFestival,nearbyPavilion,createFestivalNavigator} from './festivalLayout.mjs';
const PALETTE={navy:0x152738,cream:0xe0d5bb,brass:0xc89e54,wood:0x7d4d2c,stone:0x8f8c83,steel:0x444e56,glass:0x879baa,green:0x1f5e42,red:0xa63d35,white:0xe9e7da,black:0x151a20,blue:0x34658a,amber:0xffbd66,leaf:0x235c39,leaf2:0x316b45,pine:0xffffff,treeGold:0xd7a84e,treeRuby:0xa92730,earth:0x594d3a};
const V=new T.Vector3(),Q=new T.Quaternion(),E=new T.Euler(),S=new T.Vector3(),M=new T.Matrix4();
function matrix(x,y,z,sx,sy,sz,rx=0,ry=0,rz=0){V.set(x,y,z);E.set(rx,ry,rz);Q.setFromEuler(E);S.set(sx,sy,sz);return M.compose(V,Q,S).clone()}
function makeMaterials(){const result={};for(const [name,color] of Object.entries(PALETTE))result[name]=new T.MeshStandardMaterial({color,roughness:name==='brass'?.31:name==='treeGold'?.27:name==='treeRuby'?.34:name==='glass'?.19:name==='wood'?.65:.82,metalness:name==='brass'?.75:name==='treeGold'?.72:name==='treeRuby'?.19:name==='steel'?.65:0,vertexColors:name==='pine',side:name==='pine'?T.DoubleSide:T.FrontSide,emissive:name==='amber'?0xffa943:0x000000,emissiveIntensity:name==='amber'?1.5:0});return result;}
// Original bitmap icons are optional local-only, obtained from the exact live catalog.
// No URL construction or external lookups. Signs have readable textual fallback.
export function makeFestivalLabel(p,canvasFactory=()=>document.createElement('canvas')){
  const canvas=canvasFactory();canvas.width=1024;canvas.height=256;const ctx=canvas.getContext('2d');if(!ctx)return null;
  ctx.fillStyle='#152738';ctx.fillRect(0,0,1024,256);ctx.strokeStyle='#c89e54';ctx.lineWidth=12;ctx.strokeRect(8,8,1008,240);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#d8bc85';ctx.font='bold 42px sans-serif';ctx.fillText('TONPLAYGRAM',512,65,920);
  ctx.fillStyle='#f6f2e6';ctx.font='bold 66px sans-serif';ctx.fillText(p.name,512,155,920);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;
}
// Original scene-model equipment can be mounted by a host-owned asynchronous
// factory. This module includes a free, original geometry display for every title.
// All equipment is visual only; actual play routes through the catalog lobby.
export class FestivalVenue {
  constructor(catalog,{labelFactory=typeof document!=='undefined'?makeFestivalLabel:null,loadLogo=null,openLobby,returnToCity}={}){
    this.layout=createFestivalLayout(catalog);this.navigator=createFestivalNavigator(this.layout,{openLobby,returnToCity});this.group=new T.Group();this.group.name='TonPlayGram: fictional seasonal pavilion venue';
    this.dead=false;this.ownedTextures=new Set();this.ownedMaterials=new Set();this.ownedGeometries=new Set();this.materials=makeMaterials();
    Object.values(this.materials).forEach(m=>this.ownedMaterials.add(m));this.geometries={circle:new T.CircleGeometry(.5,144),ring:new T.RingGeometry(.477,.5,144),box:new T.BoxGeometry(1,1,1),cylinder:new T.CylinderGeometry(.5,.5,1,12),sphere:new T.SphereGeometry(.5,10,6),torus:new T.TorusGeometry(.5,.10,6,18),roof:this.makeRoof(),branch:this.makeBranch(),pineBough:this.makePineBough(),treeLamp:new T.OctahedronGeometry(.5,0),treeBauble:new T.SphereGeometry(.5,8,5),treeStar:this.makeTreeStar()};Object.values(this.geometries).forEach(g=>this.ownedGeometries.add(g));
    this.batches=new Map();this.pavilionRoots=[];this.logoMeshes=[];this.buildTree();this.buildPlaza();this.buildStrings();
    const w=FESTIVAL.pavilionWidth,d=FESTIVAL.pavilionDepth;
    for(const p of this.layout){const local=new T.Group();local.name=`Festival pavilion: ${p.slug}`;local.position.set(p.x,0,p.z);local.rotation.y=p.yaw;local.updateMatrix();this.group.add(local);this.pavilionRoots.push(local);const B=(g,m,...args)=>this.add(g,m,local.matrix,...args);
      B('box','stone',0,-.09,0,w,.18,d);
      // Open front, real pillars, wall cladding and inset structure.
      for(const x of [-w/2+.17,w/2-.17])for(const z of [-d/2+.17,d/2-.17]){B('box','navy',x,2.05,z,.34,3.92,.34);B('box','brass',x,.32,z,.44,.22,.44);B('box','brass',x,3.72,z,.43,.16,.43);}
      B('box','wood',0,1.64,-d/2+.16,w-.48,2.92,.24);
      for(let x=-w/2+.45;x<w/2-.3;x+=.40)B('box','navy',x,1.64,-d/2+.31,.055,2.9,.045);
      for(const side of [-1,1]){B('box','navy',side*(w/2-.17),3.73,0,.42,.36,d);B('box','brass',side*(w/2-.17),3.48,0,.45,.055,d);B('box','wood',side*(w/2-.18),.65,-1.35,.15,.92,3.5);}
      B('box','navy',0,3.78,d/2-.13,w+.20,.78,.44);B('box','brass',0,3.35,d/2+.13,w+.19,.055,.08);
      B('roof','cream',0,4.13,0,w+.56,1.04,d+.7);B('box','brass',0,5.18,0,.075,.08,d+.76);
      for(let i=0;i<13;i++){const x=-w/2+.32+i*(w-.64)/12;B('sphere','amber',x,3.28,d/2+.22,.095,.15,.095);}
      this.buildEquipment(p,B);
      const signGeo=new T.PlaneGeometry(w-.7,.65);this.ownedGeometries.add(signGeo);
      const label=labelFactory?.(p)??null;if(label)this.ownedTextures.add(label);
      const signMat=new T.MeshStandardMaterial({color:label?0xffffff:PALETTE.navy,map:label,roughness:.85,emissive:0x806c4d,emissiveIntensity:.16,emissiveMap:label});this.ownedMaterials.add(signMat);
      const sign=new T.Mesh(signGeo,signMat);sign.name=`Catalog sign: ${p.name}`;sign.position.set(0,3.79,d/2+.102);sign.userData={slug:p.slug,route:p.route};local.add(sign);
      const logoGeo=new T.PlaneGeometry(1.2,1.2),logoMat=new T.MeshStandardMaterial({color:0xeee4ca,roughness:.83});this.ownedGeometries.add(logoGeo);this.ownedMaterials.add(logoMat);const logo=new T.Mesh(logoGeo,logoMat);logo.position.set(-w/2+.95,2.65,-d/2+.33);logo.name=`Original catalog logo: ${p.slug}`;logo.visible=false;local.add(logo);this.logoMeshes.push(logo);
      if(loadLogo){Promise.resolve().then(()=>this.dead?null:loadLogo(p.image)).then(texture=>{if(!texture)return;if(this.dead){texture.dispose();return;}this.ownedTextures.add(texture);texture.colorSpace=T.SRGBColorSpace;logoMat.map=texture;logoMat.color.set(0xffffff);logoMat.needsUpdate=true;logo.visible=true;}).catch(()=>{});}
    }
    for(const {geo,mat,matrices} of this.batches.values()){const mesh=new T.InstancedMesh(this.geometries[geo],this.materials[mat],matrices.length);mesh.name=`Festival ${geo}/${mat}`;matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=false;mesh.receiveShadow=true;this.group.add(mesh);}
    this.batches.clear();
  }
  add(geo,mat,parent,...args){const key=geo+':'+mat;let bucket=this.batches.get(key);if(!bucket){bucket={geo,mat,matrices:[]};this.batches.set(key,bucket);}const m=matrix(...args);if(parent)m.premultiply(parent);bucket.matrices.push(m);}
  makeRoof(){// Gabled roof shell: unit x/z, rise +Y, two pitched faces plus fascia.
    const verts=new Float32Array([-.5,0,-.5, .5,0,-.5, 0,1,-.5, -.5,0,.5, .5,0,.5, 0,1,.5]);const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(verts,3));g.setIndex([0,5,2,0,3,5,2,4,1,2,5,4,0,2,1,3,4,5]);const flat=g.toNonIndexed();flat.computeVertexNormals();g.dispose();return flat;
  }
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
  buildPlaza(){const B=(g,m,...a)=>this.add(g,m,null,...a);const r=FESTIVAL.outerRadius;
    B('circle','stone',0,-.025,0,2*r,2*r,1,-Math.PI/2,0,0);
    // Broad concentric pedestrian bands without a costly separate tile mesh per stone.
    B('ring','cream',0,-.008,0,50,50,1,-Math.PI/2,0,0);B('ring','cream',0,-.008,0,87,87,1,-Math.PI/2,0,0);
    for(const p of this.layout){const rad=17.3;B('box','cream',Math.sin(p.angle)*rad,-.017,Math.cos(p.angle)*rad,2.3,.012,25.2,0,p.angle,0);}
  }
  buildStrings(){// One bounded cable mesh; bulbs are instanced emissive geometry, not extra dynamic lights.
    const pos=[];for(let i=0;i<this.layout.length;i++){const p=this.layout[i],q=this.layout[(i+1)%this.layout.length],r=FESTIVAL.ringRadius-FESTIVAL.pavilionDepth/2-.1;
      const ax=Math.sin(p.angle)*r,az=Math.cos(p.angle)*r,bx=Math.sin(q.angle)*r,bz=Math.cos(q.angle)*r;
      const pt=t=>[ax+(bx-ax)*t,3.56-.25*Math.sin(Math.PI*t),az+(bz-az)*t];
      for(let j=0;j<12;j++){const a=pt(j/12),b=pt((j+1)/12);pos.push(...a,...b);if(j>0)this.add('sphere','amber',null,a[0],a[1]-.07,a[2],.105,.165,.105);}
    }const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));const m=new T.LineBasicMaterial({color:0x454139});
    this.ownedGeometries.add(g);this.ownedMaterials.add(m);const cable=new T.LineSegments(g,m);cable.name='Warm festoon lighting cables';this.group.add(cable);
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
  buildEquipment(p,B){
    const table=(surface='green',w=3.2,d=1.55,y=.9)=>{for(let x of [-w/2+.18,w/2-.18])for(let z of [-d/2+.18,d/2-.18])B('box','wood',x,y/2,-1.83+z,.20,y,.20);B('box','navy',0,y-.13,-1.83,w+.1,.26,d+.1);B('box',surface,0,y+.03,-1.83,w,.08,d);B('box','brass',0,y-.13,-1.83+d/2+.08,w,.045,.045);};
    const chip=(m,x,z,y=.99,r=.12)=>B('cylinder',m,x,y,z,r,.07,r);
    if(p.slug==='poolroyale'||p.slug==='snookerroyale'){table('green',3.7,1.65);for(const side of [-1,1]){B('box','wood',side*1.83,1.03,-1.83,.17,.2,1.7);B('box','wood',0,1.03,-1.83+side*.8,3.7,.2,.17);}for(let i=0;i<10;i++)B('sphere',p.slug==='poolroyale'?(i%2?'red':'amber'):'red',(i%4-.8)*.17,.99,-1.83+Math.floor(i/4)*.17,.15,.15,.15);B('sphere','white',-.95,.99,-1.94,.15,.15,.15);}
    else if(p.slug==='tabletennisroyal'||p.slug==='airhockey'){table(p.slug==='airhockey'?'white':'blue',3.2,1.65);B('box','white',0,.985,-1.83,.04,.03,1.65);if(p.slug==='tabletennisroyal'){B('box','navy',0,1.14,-1.83,.035,.25,1.65);for(const z of [-2.65,-1.01])B('box','steel',0,1.11,z,.10,.35,.10);B('sphere','white',.4,1.02,-1.9,.06,.06,.06);}else for(const [x,m] of [[-.95,'red'],[.95,'blue']])B('cylinder',m,x,1.05,-1.83,.33,.16,.33);}
    else if(p.slug==='tennisroyal'){table('green',3.6,1.7,.7);for(const z of [-2.59,-1.07])B('box','white',0,.78,z,3.52,.018,.034);for(const x of [-1.72,1.72])B('box','white',x,.78,-1.83,.034,.018,1.54);B('box','navy',0,.97,-1.83,.035,.32,1.7);B('sphere','amber',.65,.84,-1.75,.11,.11,.11);}
    else if(p.slug==='kartroyale'){B('box','steel',0,.32,-1.85,2.9,.64,1.45);B('box','navy',0,.72,-1.85,1.7,.24,.84);B('box','red',.05,1.02,-1.95,.57,.56,.58,0,.12,0);B('torus','black',.77,1.25,-1.85,.44,.44,.44,0,Math.PI/2,0);for(const x of [-1.18,1.18])for(const z of [-2.50,-1.20])B('cylinder','black',x,.31,z,.63,.22,.63,Math.PI/2,0,0);B('box','navy',0,1.65,-2.85,2.4,1.12,.16);}
    else if(p.slug==='tiranastreets'){table('stone',3.4,1.65);for(let i=0;i<5;i++){const h=.16+(i%3)*.12;B('box',i%2?'cream':'stone',(i-2)*.56,1.01+h/2,-2.05,.44,h,.45);for(let j=0;j<3;j++)B('box','glass',(i-2)*.56-.14+j*.14,1.04,-1.815,.08,.12,.025);}B('cylinder','brass',0,1.1,-1.24,.16,.34,.16);}
    else if(p.slug==='texasholdem'||p.slug==='murlanroyale'){table('green',3.25,1.65);for(let i=0;i<5;i++)B('box','white',(i-2)*.25,1.0,-1.83,.18,.026,.28,0,.09*(i-2),0);for(let i=0;i<4;i++)for(let j=0;j<3;j++)chip(i%2?'red':'blue',-1+i*.19,-1.22,1.0+j*.06,.15);}
    else if(p.slug==='domino-royal'){table('wood',3.2,1.65);for(let i=0;i<7;i++){B('box','white',(i-3)*.26,1.0,-1.83,.24,.07,.13);B('box','black',(i-3)*.26,1.04,-1.83,.025,.012,.11);}}
    else if(p.slug==='fourinrowroyale'){table('wood',2.6,1.28);B('box','blue',0,1.47,-1.83,1.45,.95,.14);for(let x=0;x<7;x++)for(let y=0;y<6;y++)B('cylinder',x+y<5?((x+y)%2?'red':'amber'):'navy',(x-3)*.18,1.09+y*.145,-1.74,.125,.03,.125,Math.PI/2,0,0);}
    else {table('wood',3.0,1.66);let n=p.slug==='snake'?10:8;let s=1.48/n;for(let x=0;x<n;x++)for(let z=0;z<n;z++)B('box',p.slug==='ludobattleroyal'?(x<3&&z<3?'red':x>4&&z<3?'blue':x<3&&z>4?'green':x>4&&z>4?'amber':'white'):(x+z)%2?'cream':'navy',(x-(n-1)/2)*s,.99,-1.83+(z-(n-1)/2)*s,s-.004,.018,s-.004);for(let i=0;i<8;i++){let x=(i-3.5)*s;chip(i%2?'white':'black',x,-1.83+.46,1.025,.13);if(p.slug==='chessbattleroyal'||p.slug==='ludobattleroyal')B('sphere',i%2?'white':'black',x,1.11,-1.83+.46,.11,.16,.11);}}
  }
  walkable(x,z,radius=.28){return !this.dead&&walkableFestival(this.layout,x,z,radius)}
  nearby(x,z){return this.dead?null:nearbyPavilion(this.layout,x,z)}
  enter(slug,x,z){return this.dead?null:this.navigator.enter(slug,x,z)}
  returnFromLobby(ticket){return !this.dead&&this.navigator.returned(ticket)}
  leave(){return !this.dead&&this.navigator.leave()}
  dispose(){if(this.dead)return;this.dead=true;this.navigator.dispose();this.group.removeFromParent();this.group.traverse(o=>{if(o.isInstancedMesh)o.dispose()});for(const t of this.ownedTextures)t.dispose();for(const m of this.ownedMaterials)m.dispose();for(const g of this.ownedGeometries)g.dispose();this.ownedTextures.clear();this.ownedMaterials.clear();this.ownedGeometries.clear();this.group.clear();}
}

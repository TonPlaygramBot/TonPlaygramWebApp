import * as T from 'three';
import { WORLD } from '../shared/centralWorld.mjs';
import { facadeEdges, type FacadeEdge } from '../../tirana-city-source/sourceCore.mjs';

// © OpenStreetMap contributors (ODbL). The three small mounts follow the
// commercialFrontagesData03/05/07 projections. Keep this subset local so
// scenery-only mode doesn't need the city-wide shop index or its textures.
const shops = [
  { id:'6841226789', host:'409325635', edge:18, x:368.264, z:6.736, width:4.8, name:'Hanover' },
  { id:'12104235543', host:'409325635', edge:14, x:381.776, z:14.453, width:3.742, name:'Cartolandia' },
  { id:'3878115691', host:'660616285', edge:4, x:411.418, z:24.234, width:4.8, name:'London Hotel' }
];
const mallId = '177186612';
const glass = 0xffffff, aluminium = 0x485559, limestone = 0xece9df, reveal = 0x29383b;
const signNames = [...shops.map(s=>s.name),'Toptani'];

// A single static atlas. Reflections, display contents and lettering are
// drawn once, without photo assets, transparent blending or interior lights.
function frontageAtlas() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d');
  if (!c) return null;
  const rect=(x:number,y:number,w:number,h:number,fill:string|CanvasGradient)=>{
    c.fillStyle=fill;
    c.fillRect(x,y,w,h);
  };
  rect(0,0,1024,1024,'#fff');
  for(let tile=0;tile<8;tile++){
    c.save();
    c.translate(tile%4*256,Math.floor(tile/4)*256);
    c.beginPath(); c.rect(0,0,256,256); c.clip();
    if(tile===0){
      // Satin glass spandrel with faint reflections and point fixings.
      const frost=c.createLinearGradient(0,0,62,256);
      frost.addColorStop(0,'#c6dfda');
      frost.addColorStop(.55,'#aacac8');
      frost.addColorStop(1,'#97b4b3');
      rect(0,0,256,256,frost);
      for(let j=0;j<14;j++){
        const x=6+j*20;
        rect(x,40+Math.sin(j)*22,15,190,'rgba(91,126,134,.038)');
      }
      for(const x of [27,229])for(const y of [42,214]){
        rect(x,y,2.8,2.8,'#729193');
        rect(x,y,2,1,'#e4eddf');
      }
      c.restore();
      continue;
    }
    const sky=c.createLinearGradient(0,0,0,256);
    sky.addColorStop(0,tile<4?'#293238':'#8dbdd9');
    sky.addColorStop(.34,tile<4?'#725d46':'#548fb8');
    sky.addColorStop(.73,tile<4?'#363938':'#325974');
    sky.addColorStop(1,'#172932');
    rect(0,0,256,256,sky);
    if(tile<4){
      // Lit coves and changing window displays behind the glass.
      for(let j=0;j<4;j++){
        rect(0,j*17,256,4,'#282b29');
        for(let k=0;k<3;k++) rect(14+k*82+j*5,j*17+5,45,2,'#ffe7ae');
      }
      if(tile===1){ // stationery shelves
        for(let j=0;j<5;j++){
          for(let k=0;k<26;k++){
            const h=11+(k*17+j*3)%10;
            rect(12+k*9,89+j*28-h,8,h,['#f0d8ac','#af5642','#658a86','#bda476','#ddcfad'][(k+j*3)%5]);
          }
          rect(5,89+j*28,246,4,'#c2a77c');
        }
      }else if(tile===2){
        for(let i=0;i<4;i++){
          rect(12+i*63,28,2,53,'#252329');
          rect(6+i*63,81,15,9,'#f8d48e');
          rect(5+i*64,152,54,6,'#dcaa77');
          rect(30+i*64,158,4,57,'#272b2c');
          rect(5+i*64,142,12,52,'#79533e');
        }
      }else{
        rect(39,71,178,135,'#202c2d');
        for(let j=0;j<7;j++) rect(60+j*23,70,3,134,'#846e55');
      }
      rect(0,216,256,40,'#252e31');
    }else{
      for(let i=0;i<11;i++){
        const h=29+(i*37+tile*41)%86;
        rect(24*i,256-h,24,h,'rgba(30,52,62,.34)');
      }
      if(tile===7) for(let i=0;i<20;i++)rect(0,i*10,256,7,'rgba(224,214,196,.48)');
    }
    // A broken reflection of the opposite tree line, beneath sky glare.
    for(let j=0;j<30;j++){
      c.fillStyle='rgba(24,51,46,.13)';
      c.beginPath();
      c.arc((j*43+tile*17)%266,184+Math.sin(j*2+tile)*29,15+j%10,0,Math.PI*2);
      c.fill();
    }
    const glare=c.createLinearGradient(0,0,120,256);
    glare.addColorStop(0,'rgba(185,221,242,.24)');
    glare.addColorStop(.6,'rgba(144,193,222,.08)');
    glare.addColorStop(1,'rgba(116,146,165,.2)');
    rect(0,0,256,256,glare);
    c.transform(1,0,-.39,1,0,0);
    for(const x of [53,130,142,268])rect(x,0,x===142?37:5,256,'rgba(218,238,249,.08)');
    c.restore();
  }
  signNames.forEach((name,i)=>{
    const x=i%2*512,y=512+Math.floor(i/2)*256;
    rect(x,y,512,225,['#362b27','#134039','#212f35','#191c22'][i]);
    c.fillStyle=i===3?'#ff7564':'#fff3d7';
    c.font=i===3?'bold 77px sans-serif':i===1?'bold 73px sans-serif':'bold 69px serif';
    c.textAlign='center';
    c.textBaseline='middle';
    c.fillText(i===3||i===0?name.toUpperCase():name,x+256,y+112,i===3?294:446);
  });
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

type Point=[number,number,number];

// Quads in the local frame of an OSM edge: along the frontage, up, out.
// The single indexed mesh uses the same material for trim, signs and glass.
class FrontageBatch {
  positions:number[]=[];
  colours:number[]=[];
  uv:number[]=[];
  index:number[]=[];
  tint=new T.Color();
  quad(e:FacadeEdge,points:Point[],colour:number,tile=-1){
    const first=this.positions.length/3;
    this.tint.setHex(colour);
    const sign=tile>=8;
    const left=sign?(tile%2)*512+6:tile%4*256+5;
    const top=sign?512+Math.floor((tile-8)/2)*256+64:Math.floor(tile/4)*256+5;
    for(let i=0;i<4;i++){
      const [u,y,d]=points[i];
      this.positions.push(e.a[0]+e.ux*u+e.nx*d,y,e.a[1]+e.uz*u+e.nz*d);
      this.colours.push(this.tint.r,this.tint.g,this.tint.b);
      const x=left+((i===1||i===2)?(sign?500:246):0),v=top+(i<2?(sign?96:246):0);
      if(tile<0)this.uv.push(.5,.014);
      else this.uv.push(x/1024,1-v/1024);
    }
    this.index.push(first,first+1,first+2,first,first+2,first+3);
  }
  face(e:FacadeEdge,a:number,b:number,bottom:number,top:number,d:number,colour:number,tile=-1){
    this.quad(e,[[a,bottom,d],[b,bottom,d],[b,top,d],[a,top,d]],colour,tile);
  }
  ledge(e:FacadeEdge,a:number,b:number,y:number,back:number,front:number,colour:number){
    this.quad(e,[[a,y,front],[b,y,front],[b,y,back],[a,y,back]],colour);
  }
  geometry(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colours,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    return geometry;
  }
}

// Angular panels and tall glazed openings from the operator reference in
// landmarkCatalog. The first 20 edges run from Murat Toptani around the
// curved corner to Xhorxh Bush. Mitre adjacent surfaces at their real turns.
function shoppingCentre(batch:FrontageBatch,edges:FacadeEdge[],height:number){
  for(let i=0;i<20;i++){
    const e=edges[i],prev=edges[(i+edges.length-1)%edges.length],next=edges[i+1];
    const join=(f:FacadeEdge)=>(f.nx*e.ux+f.nz*e.uz)/(1+e.nx*f.nx+e.nz*f.nz);
    const from=(d:number)=>join(prev)*d, to=(d:number)=>e.length+join(next)*d;
    const strip=(y:number,h:number,d:number,c:number)=>batch.face(e,from(d),to(d),y,y+h,d,c);
    const cap=(y:number,d:number,c:number)=>batch.quad(e,[[from(d),y,d],[to(d),y,d],[e.length,y,0],[0,y,0]],c);
    // Existing landmark sills project 0.80 m. Fit glass just beyond them,
    // seal both returns and step the pale outer panels back at the doors.
    const depth=.84,left=from(depth),right=to(depth);
    const count=Math.max(1,Math.round((right-left)/3.65));
    // Short stone threshold at the same walk level as the district. Each
    // joint follows the curve, leaving the promenade's centreline untouched.
    const lip=1.68;
    const slabs=Math.max(1,Math.round((right-left)/1.4));
    const at=(d:number,t:number)=>from(d)+(to(d)-from(d))*t;
    for(let j=0;j<slabs;j++){
      const a=j/slabs,b=(j+1)/slabs;
      batch.quad(e,[[at(lip,a),.11,lip],[at(lip,b),.11,lip],[at(depth,b),.11,depth],[at(depth,a),.11,depth]],
        [0xc2b9a8,0xcac3b3,0xbdb5a6][(i+j)%3]);
    }
    strip(.01,.10,lip,0x797670);
    const portal=i===6;
    const post=0x1a2831;
    const paneCount=count*2,pane=(right-left)/paneCount;
    const centre=(left+right)/2;
    strip(.02,.19,.89,reveal);
    for(let j=0;j<paneCount;j++){
      const a=left+j*pane,b=a+pane,x=(a+b)/2;
      const door=portal&&Math.abs(x-centre)<4.7;
      const display=(i>=2&&i<=4)||(i>=8&&i<=13);
      if(door||display){
        batch.face(e,a,b,.21,5.26,depth,glass,door?3:5);
        batch.face(e,a,a+.058,.21,5.26,.89,post);
        batch.face(e,a,b,3.2,3.27,.88,door?limestone:post);
        if(door){
          const u=j%2===0?b-.18:a+.18;
          batch.face(e,u-.019,u+.019,.94,1.69,.93,0xe5e4d7);
          batch.face(e,a,b,1.26,1.29,.87,0xa7beba);
        }
      }else{
        batch.face(e,a,b,.21,.79,depth,0xbdb7ab);
        batch.face(e,a,b,.79,.95,.91,0x505155);
        batch.face(e,a,b,.95,5.26,depth,glass,0);
        batch.face(e,a,a+.016,.95,5.26,.85,0x819d9f);
      }
    }
    if(portal){
      const a=centre-5,b=centre+5;
      batch.ledge(e,a,b,3.33,.84,1.6,0xb4c5c2);
      batch.face(e,a,b,3.23,3.33,1.6,0xe0e5e0);
      // Narrow promenade furniture stays inside the threshold.
      for(const side of [-1,1]){
        const x=centre+side*6.8;
        const box=(l:number,r:number,y:number,h:number,d:number,q:number,tint:number)=>{
          batch.face(e,l,r,y,y+h,q,tint);
          batch.face(e,l,r,y,y+h,d,tint);
          batch.ledge(e,l,r,y+h,d,q,tint);
          for(const u of [l,r])batch.quad(e,[[u,y,d],[u,y,q],[u,y+h,q],[u,y+h,d]],tint);
        };
        box(x-1.14,x+1.14,.11,.39,1,1.53,0xf0eee4);
        box(x-1.06,x+1.06,.5,.035,1.04,1.49,0x554b3d);
        const leaves=(k:number):Point=>{
          const t=k/11;
          return [x-1+2*t,.54+.28*Math.sin(t*Math.PI)+.055*Math.sin(4*k),1.31+.05*Math.cos(3*k)];
        };
        for(let k=0;k<11;k++){
          const a=leaves(k),b=leaves(k+1);
          for(const d of [1.05,1.54])batch.quad(e,[[a[0],.51,d],[b[0],.51,d],b,a],k%2?0x486038:0x617644);
        }
        const pole=x-side*1.49;
        box(pole-.042,pole+.042,.11,1.13,1.5,1.58,post);
        box(pole-.044,pole+.044,1.11,.034,1.495,1.585,limestone);
      }
    }
    // Enclose the shared 14 x 2 m sign at y=7 and its raised lettering.
    // Side closures keep the backing hidden even on oblique approaches.
    if(portal){
      const a=e.length/2-7.1,b=e.length/2+7.1;
      batch.face(e,a,b,5.88,8.12,1.62,glass,11);
      for(const y of [5.88,8.12])batch.ledge(e,a,b,y,depth,1.62,post);
      for(const x of [a,b])batch.quad(e,[[x,5.88,depth],[x,5.88,1.62],[x,8.12,1.62],[x,8.12,depth]],post);
    }
    // The 2023 promenade photograph shows alternating blue ribbon
    // windows and taller seafoam bands behind narrow, dark mullions.
    for(let y=5.26,level=0;y<height-.1;y+=6,level++){
      const top=Math.min(y+6,height),head=Math.min(y+2.65,top);
      strip(y,.105,.93,limestone);
      for(let j=0;j<paneCount;j++){
        const a=left+j*pane,b=a+pane;
        const offset=Math.abs((a+b)/2-centre);
        const opening=portal&&level<3&&offset<4.2+level*1.4;
        const panel=(i===0&&j>4)||(i===6&&!opening&&offset>7+level*.5)||i===1||i===18;
        if(panel){
          batch.face(e,a,b,y+.105,top,depth,glass,0);
          batch.face(e,a,a+.018,y+.105,top,.86,0x899fa0);
        }else{
          batch.face(e,a,b,y+.105,head,depth,opening?glass:0xc0d0ce,opening?4:0);
          if(head<top){
            batch.face(e,a,b,head,top,depth,glass,4+(i+level+j)%3);
            batch.face(e,a,b,head,head+.044,.86,post);
          }
          batch.face(e,a,a+.043,y+.105,top,.885,post);
        }
        if(portal&&level<3&&Math.abs(offset-(4.2+level*1.4))<pane/2){
          const u=(a+b)/2<centre?b:a;
          batch.quad(e,[[u,y,depth],[u,y,1.1],[u,top,1.1],[u,top,depth]],0xccd9d8);
          batch.face(e,u-.06,u+.06,y,top,1.1,limestone);
        }
      }
    }
    cap(height,.85,0xbabfb9);
    if(i===0||i===19){
      const x=i===0?0:e.length,t=i===0?left:right;
      batch.quad(e,[[x,.02,0],[t,.02,depth],[t,height,depth],[x,height,0]],limestone);
    }
  }
}

// Only the outward road elevations. Skip shared party walls, hotel rear
// courtyard, residential sidestreets and the closed returns between hosts.
const streetFaces = [
  { id:'409325635', edges:[13,14,16,18], plaster:0xf2e9e1 },
  { id:'409325655', edges:[6,8,10], plaster:0xc9b6a4 },
  { id:'660616285', edges:[1,4], plaster:0xe5dbbf },
  { id:'409325663', edges:[14,16], plaster:0xd1cab5 }
];

// IrdiIs, Panoramax, 13 February 2026. The western part of 409325635
// has dark barrel awnings, pale arches and a continuous upper cornice.
function hanoverBay(batch:FrontageBatch,e:FacadeEdge,x:number,half:number){
  const cream=0xfff5e9,stone=0xcbb9a7;
  const arc=(step:number,r:number,d:number):Point=>{
    const theta=step*Math.PI/10;
    return [x-r*Math.cos(theta),6.55+r*Math.sin(theta),d];
  };
  const shade=(step:number,side:number):Point=>{
    const theta=step*Math.PI/10;
    return [x+side*half,3.04+.82*Math.sin(theta),.19+.84*Math.cos(theta)];
  };
  for(let i=0;i<5;i++){
    batch.quad(e,[shade(i,-1),shade(i,1),shade(i+1,1),shade(i+1,-1)],0x423533);
  }
  batch.face(e,x-half,x+half,2.93,3.04,1.03,0x302828);
  const r=Math.min(1.03,half-.1);
  for(let i=0;i<10;i++){
    batch.quad(e,[arc(i,r,.2),arc(i+1,r,.2),arc(i+1,r+.10,.26),arc(i,r+.10,.26)],cream);
    batch.quad(e,[arc(i,r-.05,.18),arc(i+1,r-.05,.18),arc(i+1,r,.2),arc(i,r,.2)],stone);
  }
  batch.face(e,x-.62,x+.62,4.16,6.53,.15,glass,5);
  batch.face(e,x-.04,x+.04,4.16,6.53,.19,cream);
  for(const side of [-1,1]){
    const u=x+side*r;
    batch.face(e,u-.09,u+.09,4,6.57,.22,cream);
    batch.face(e,u-.16,u+.16,6.49,6.62,.26,stone);
  }
  batch.ledge(e,x-r,x+r,4.1,.12,.49,cream);
  for(let i=-4;i<=4;i++){
    const u=x+i*r*.225;
    batch.face(e,u-.043,u+.043,4.1,4.78,.42,stone);
  }
  batch.face(e,x-r,x+r,4.72,4.84,.46,cream);
  batch.face(e,x-r,x+r,4,4.12,.49,stone);
  batch.face(e,x-r,x+r,8.36,11.61,.17,glass,6);
  batch.face(e,x-.045,x+.045,8.36,11.61,.2,reveal);
}

function streetElevation(batch:FrontageBatch,edge:FacadeEdge,height:number,plaster:number,tenant:number,arches:boolean){
  // Both winding orders occur in this block. Keep shop lettering readable.
  const e=edge.ux*edge.nz-edge.uz*edge.nx>0?edge:{
    ...edge,a:edge.b,b:edge.a,ux:-edge.ux,uz:-edge.uz
  };
  const w=e.length,n=Math.max(1,Math.round(w/3.2)),pitch=w/n;
  const floors=Math.max(1,Math.round((height-3.6)/3)),dy=(height-3.6)/floors;
  batch.face(e,0,w,.02,height,.11,plaster);
  batch.face(e,0,w,.02,.26,.15,0x786e63);
  batch.face(e,0,w,.26,3.38,.14,0xbcad96);
  for(let i=0;i<n;i++){
    const x=(i+.5)*pitch,half=Math.min(1.24,pitch*.38);
    const left=x-half,right=x+half;
    batch.face(e,left,right,.29,2.79,.17,reveal);
    batch.face(e,left+.07,right-.07,.38,2.72,.18,glass,tenant<0?5:tenant===1?1:tenant===0?2:3);
    batch.face(e,x-.034,x+.034,.36,2.77,.21,aluminium);
    batch.face(e,left,right,2.21,2.28,.21,aluminium);
    if(arches){
      hanoverBay(batch,e,x,half);
      continue;
    }
    for(let j=0;j<floors;j++){
      const y=3.6+j*dy+dy*.42,bay=Math.min(.76,pitch*.31);
      batch.face(e,x-bay-.1,x+bay+.1,y-.91,y+.92,.132,limestone);
      batch.face(e,x-bay,x+bay,y-.84,y+.84,.15,reveal);
      batch.face(e,x-bay+.05,x+bay-.05,y-.8,y+.8,.16,glass,(i+j)%4===1?7:5);
      batch.face(e,x-.04,x+.04,y-.8,y+.8,.18,limestone);
      batch.face(e,x-bay,x+bay,y+.38,y+.43,.18,limestone);
      batch.ledge(e,x-bay-.12,x+bay+.12,y-.84,.11,.27,limestone);
      batch.face(e,x-bay-.12,x+bay+.12,y-.92,y-.84,.27,0xa49b8d);
    }
  }
  for(const y of arches?[3.87,7.91,8.13,height-.16]:[3.47,height-.16]){
    batch.ledge(e,0,w,y+.12,0,.29,limestone);
    batch.face(e,0,w,y,y+.12,.29,limestone);
    batch.ledge(e,0,w,y,0,.29,0x9a8e7b);
  }
  if(tenant<0)return;
  const shop=shops[tenant],centre=(shop.x-e.a[0])*e.ux+(shop.z-e.a[1])*e.uz;
  const a=centre-shop.width/2,b=centre+shop.width/2;
  batch.ledge(e,a,b,.11,.11,.93,0xc4bba8);
  batch.face(e,a,b,.01,.11,.93,0x716d65);
  if(arches){
    batch.face(e,a,b,2.29,2.91,.23,glass,8+tenant);
    return;
  }
  batch.face(e,a,b,2.8,3.45,.23,glass,8+tenant);
  batch.ledge(e,a,b,3.46,.11,.29,0x635e58);
  const shade=tenant===0?0x675649:tenant===1?0x28514d:0x41484b;
  const end=tenant===2?.52:.77;
  batch.quad(e,[[a,2.56,end],[b,2.56,end],[b,2.79,.18],[a,2.79,.18]],shade);
  batch.face(e,a,b,2.47,2.56,end,shade);
  for(const u of [a+.04,b-.04])batch.quad(e,[[u,2.48,end],[u+.03,2.48,end],[u+.03,2.38,.18],[u,2.38,.18]],reveal);
}

export function createToptaniFrontages(){
  const group=new T.Group(),batch=new FrontageBatch();
  group.name='Toptani · Murat Toptani and Xhorxh Bush';
  const mall=WORLD.buildings.find(b=>b.id===mallId);
  if(mall)shoppingCentre(batch,facadeEdges(mall.p),mall.h);
  for(const host of streetFaces){
    const building=WORLD.buildings.find(b=>b.id===host.id);
    if(!building)continue;
    const edges=facadeEdges(building.p);
    for(const i of host.edges){
      const tenant=shops.findIndex(s=>s.host===host.id&&s.edge===i);
      streetElevation(batch,edges[i],building.h,host.plaster,tenant,host.id==='409325635'&&i>=16);
    }
  }
  const map=frontageAtlas(),geometry=batch.geometry();
  const material=new T.MeshLambertMaterial({map,vertexColors:true,side:T.DoubleSide});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Toptani · shop windows and cladding';
  mesh.receiveShadow=true;
  mesh.matrixAutoUpdate=false;
  group.add(mesh);
  let disposed=false;
  return {group,dispose(){
    if(disposed)return;
    disposed=true;
    group.removeFromParent();
    geometry.dispose();
    material.dispose();
    map?.dispose();
  }};
}

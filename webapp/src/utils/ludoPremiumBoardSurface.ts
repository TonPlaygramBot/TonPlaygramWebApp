import * as THREE from 'three';

/** Shared ceramic tile mesh. Preserve the original tile's footprint and top
 * height: the chamfer removes material rather than thickening the board. */
export function createLudoPremiumTileGeometry(size: number, height: number) {
  const half = size / 2, h = height / 2;
  const bevel = Math.min(size * .023, height * .105);
  const rings = [
    {extent: half-bevel, y:-h, shade:.78},
    {extent: half, y:-h+bevel, shade:.86},
    {extent: half, y:h-bevel, shade:.95},
    {extent: half-bevel, y:h, shade:1}
  ].map(({extent,y,shade}) => {
    const corner = bevel*.55;
    return [
      [-extent+corner,y,-extent], [extent-corner,y,-extent],
      [extent,y,-extent+corner], [extent,y,extent-corner],
      [extent-corner,y,extent], [-extent+corner,y,extent],
      [-extent,y,extent-corner], [-extent,y,-extent+corner]
    ].map(p=>({p,shade}));
  });
  type Vertex = { p: number[]; shade: number };
  const positions:number[]=[], colors:number[]=[], uv:number[]=[];
  const tri=(a:Vertex,b:Vertex,c:Vertex,sideU?:number[])=>{
    for(const [i,v] of [a,b,c].entries()){
      positions.push(...v.p);
      colors.push(v.shade,v.shade,v.shade);
      uv.push(sideU?.[i]??(v.p[0]/size+.5), sideU ? (v.p[1]+h)/height : .5-v.p[2]/size);
    }
  };
  for(let i=0;i<8;i++){
    const j=(i+1)%8;
    tri({p:[0,-h,0],shade:.78},rings[0][i],rings[0][j]);
    tri({p:[0,h,0],shade:1},rings[3][j],rings[3][i]);
    for(let k=0;k<3;k++){
      const lo=rings[k],hi=rings[k+1];
      tri(lo[i],hi[i],hi[j],[0,0,1]);tri(lo[i],hi[j],lo[j],[0,1,1]);
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  mesh.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  mesh.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  mesh.computeVertexNormals();
  mesh.computeBoundingBox();mesh.computeBoundingSphere();
  return mesh;
}

/** Existing board-scoped normal map is reused; no additional fetch, map or
 * material slot. Keep exact logical colours for all players and safe tiles. */
export function applyLudoPremiumTileMaterial(mat: THREE.MeshStandardMaterial, normalMap?: THREE.Texture|null) {
  mat.roughness=.44;
  mat.metalness=.015;
  mat.normalMap=normalMap??mat.normalMap;
  mat.normalScale.set(.28,.28);
  mat.vertexColors=true;
  mat.envMapIntensity=.48;
  mat.needsUpdate=true;
  return mat;
}

/** Planar UVs for the existing home triangles, with no added depth or faces. */
export function applyLudoCenterUV(geometry: THREE.BufferGeometry,size: number) {
  const pos=geometry.getAttribute('position'), uv=new Float32Array(pos.count*2);
  for(let i=0;i<pos.count;i++){uv[i*2]=pos.getX(i)/size+.5;uv[i*2+1]=.5-pos.getZ(i)/size;}
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
}

/** A recessed visual cross carrier fills the original 6 mm gaps between
 * ceramic cells. No new playable surface: it sits below the tile tops and
 * does not participate in picking. The exterior stays inside the grid. */
export function createLudoPremiumBoardCarrier(grid: number, tile: number) {
  const half=grid*tile/2-.0015, arm=tile*1.5-.0015;
  const cross=[
    [-arm,-half],[arm,-half],[arm,-arm],[half,-arm],[half,arm],[arm,arm],
    [arm,half],[-arm,half],[-arm,arm],[-half,arm],[-half,-arm],[-arm,-arm]
  ];
  const shape=new THREE.Shape();
  cross.forEach(([x,y],i)=>{if(i)shape.lineTo(x,y);else shape.moveTo(x,y);});shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:.002,steps:1,bevelEnabled:true,bevelSegments:1,bevelSize:.0012,bevelThickness:.0008});
  geometry.rotateX(-Math.PI/2);
  geometry.computeBoundingBox();
  geometry.translate(0,.0042-geometry.boundingBox!.max.y,0);
  const material=[
    new THREE.MeshStandardMaterial({color:0x201712,roughness:.47,metalness:.08}),
    new THREE.MeshStandardMaterial({color:0xb88b51,roughness:.36,metalness:.42})
  ];
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Ludo ceramic board recessed carrier';
  mesh.raycast=()=>{};
  mesh.receiveShadow=true;
  return mesh;
}

const glazeMaps=new WeakMap<THREE.Object3D,THREE.DataTexture>();
function hash2(x:number,y:number) {
  let n=Math.imul(x,374761393)+Math.imul(y,668265263);
  n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
}
function smoothNoise(x:number,y:number){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
  const a=u*u*(3-2*u),b=v*v*(3-2*v);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash2(i,j),hash2(i+1,j),a),THREE.MathUtils.lerp(hash2(i,j+1),hash2(i+1,j+1),a),b);
}
/** Original board-local 512px ivory glaze. Tiny irregular mineral mottling and
 * sparse fine inclusions, no external texture, no baked shadows or fake text. */
export function acquireLudoGlaze(board:THREE.Object3D) {
  const existing=glazeMaps.get(board);if(existing)return existing;
  const size=512,bytes=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,cloud=smoothNoise(u*9,v*9),fine=smoothNoise(u*47+.21,v*47+.67);
    const speck=hash2(x+917,y+413),p=(y*size+x)*4;
    const light=Math.round(178+(cloud-.5)*7+(fine-.5)*5-(speck>.997?11:0));
    bytes[p]=Math.min(255,light+2);bytes[p+1]=light;bytes[p+2]=Math.max(0,light-2);bytes[p+3]=255;
  }
  const map=new THREE.DataTexture(bytes,size,size);
  map.name='Ludo hand-fired ivory enamel';map.colorSpace=THREE.SRGBColorSpace;
  map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;map.userData.ludoSharedGlaze=true;
  glazeMaps.set(board,map);return map;
}
export function releaseLudoGlaze(board:THREE.Object3D) {
  const map=glazeMaps.get(board);if(!map)return;
  glazeMaps.delete(board);map.dispose();
}

/** Gold inlay is one instanced decoration for all the original visible cells.
 * It is inset within the tile edges, cannot be picked, and casts no shadows. */
export function createLudoGoldCellInlay(positions:THREE.Vector3[],tileSize:number,tileHeight:number) {
  const outer=tileSize*.455,inner=outer-tileSize*.026,corner=tileSize*.025;
  const createLoop=(r:number)=>[
    [-r+corner,-r],[r-corner,-r],[r,-r+corner],[r,r-corner],
    [r-corner,r],[-r+corner,r],[-r,r-corner],[-r,-r+corner]
  ];
  const outline=createLoop(outer),hole=createLoop(inner).reverse(),shape=new THREE.Shape(),path=new THREE.Path();
  outline.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  hole.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));path.closePath();shape.holes.push(path);
  const geo=new THREE.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);
  const material=new THREE.MeshStandardMaterial({color:0xa87936,roughness:.35,metalness:.46,envMapIntensity:.55,side:THREE.FrontSide});
  const mesh=new THREE.InstancedMesh(geo,material,positions.length),matrix=new THREE.Matrix4();
  positions.forEach((pos,i)=>mesh.setMatrixAt(i,matrix.makeTranslation(pos.x,pos.y+tileHeight/2+.00028,pos.z)));
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();
  mesh.name='Ludo ceramic gold cell inlay';mesh.raycast=()=>{};mesh.receiveShadow=true;
  return mesh;
}

function brassGradient(ctx:CanvasRenderingContext2D,size:number) {
  const g=ctx.createLinearGradient(0,0,size,size);
  g.addColorStop(0,'#69411e');g.addColorStop(.23,'#e9ca89');g.addColorStop(.49,'#ac7638');g.addColorStop(.73,'#f5dda2');g.addColorStop(1,'#80542a');
  return g;
}
function enamelDisk(ctx:CanvasRenderingContext2D,size:number) {
  const h=size/2,g=ctx.createRadialGradient(h*.76,h*.70,size*.04,h,h,size*.48);
  g.addColorStop(0,'#fffef7');g.addColorStop(.8,'#e9ddc0');g.addColorStop(1,'#ab814f');
  ctx.clearRect(0,0,size,size);ctx.beginPath();ctx.arc(h,h,size*.465,0,Math.PI*2);
  ctx.fillStyle=brassGradient(ctx,size);ctx.fill();
  ctx.beginPath();ctx.arc(h,h,size*.407,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();
  ctx.strokeStyle='#f6e7bd';ctx.lineWidth=size*.012;ctx.stroke();
}
/** Printed/pressed medallion using the existing home label canvas. */
export function paintLudoHomeEmblem(ctx:CanvasRenderingContext2D,size:number){
  const h=size/2;enamelDisk(ctx,size);
  ctx.strokeStyle='#74512b';ctx.lineWidth=size*.009;
  ctx.beginPath();ctx.arc(h,h,size*.335,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,r1=size*(i%6===0?.35:.36),r2=size*.39;
    ctx.lineWidth=size*(i%6===0?.015:.007);ctx.beginPath();ctx.moveTo(h+Math.sin(a)*r1,h+Math.cos(a)*r1);ctx.lineTo(h+Math.sin(a)*r2,h+Math.cos(a)*r2);ctx.stroke();
  }
  for(let i=0;i<4;i++){
    ctx.save();ctx.translate(h,h);ctx.rotate(i*Math.PI/2);ctx.beginPath();
    ctx.moveTo(0,-size*.30);ctx.lineTo(size*.047,-size*.18);ctx.lineTo(0,-size*.105);ctx.lineTo(-size*.047,-size*.18);ctx.closePath();
    ctx.fillStyle=i%2===0?'#9f763b':'#d0b16c';ctx.fill();ctx.restore();
  }
  ctx.fillStyle='#faf3df';ctx.fillRect(size*.175,size*.38,size*.65,size*.24);
  ctx.strokeStyle='#ae8750';ctx.lineWidth=size*.012;ctx.strokeRect(size*.175,size*.38,size*.65,size*.24);
  ctx.fillStyle='#3b2920';ctx.font=`bold ${size*.175}px Georgia, serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('HOME',h,h);
}
/** Safe cells retain their team-colored five-point star, with a struck gold rim. */
export function paintLudoSafeSeal(ctx:CanvasRenderingContext2D,size:number,color:THREE.ColorRepresentation){
  const h=size/2;enamelDisk(ctx,size);
  ctx.beginPath();ctx.arc(h,h,size*.334,0,Math.PI*2);ctx.strokeStyle='#9e7747';ctx.lineWidth=size*.012;ctx.stroke();
  ctx.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,r=size*(i%2===0?.28:.117),x=h+Math.cos(a)*r,y=h+Math.sin(a)*r;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);}ctx.closePath();
  ctx.fillStyle=new THREE.Color(color).getStyle();ctx.fill();ctx.strokeStyle='#795330';ctx.lineWidth=size*.011;ctx.stroke();
}
/** Inset GO backing; the original arrow and label are drawn over it. */
export function paintLudoGoBacking(ctx:CanvasRenderingContext2D,size:number){
  const rounded=(x:number,y:number,w:number,h:number,r:number)=>{
    ctx.beginPath();ctx.moveTo(x+r,y);
    ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
  };
  ctx.clearRect(0,0,size,size);
  ctx.fillStyle=brassGradient(ctx,size);rounded(size*.04,size*.04,size*.92,size*.92,size*.15);ctx.fill();
  const g=ctx.createLinearGradient(0,0,size,size);g.addColorStop(0,'#fffdf1');g.addColorStop(1,'#e6d5ae');
  ctx.fillStyle=g;rounded(size*.085,size*.085,size*.83,size*.83,size*.115);ctx.fill();
}

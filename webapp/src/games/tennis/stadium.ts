import * as THREE from 'three';
import { createArenaSpectators } from '../shared/arenaSpectators.js';
import { pointLabels, type MatchState, type Surface } from './engine';

/** Small, deterministic textures: no network requests or large stadium assets. */
export function courtTexture(surface: Surface, surround = false, bakedBaselineWear = true) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle =
    surface === 'clay'
      ? surround
        ? '#a55636'
        : '#c77b50'
      : surface === 'grass'
        ? surround
          ? '#395e3d'
          : '#4d793c'
        : surround
          ? '#123455'
          : '#226db2';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 8423;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  if (surface === 'grass') {
    for (let y = 0; y < 512; y += 128) {
      ctx.fillStyle = '#bdd38518';
      ctx.fillRect(0, y, 512, 64);
    }
  }
  for (let i = 0; i < 26000; i++) {
    ctx.fillStyle = random() > 0.5 ? '#f3e4bd11' : '#15281d10';
    ctx.fillRect(
      random() * 512,
      random() * 512,
      surface === 'clay' ? 2 : 1,
      surface === 'grass' ? 3 : 1
    );
  }
  if (surface === 'clay') {
    ctx.strokeStyle = '#efc19f16';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.ellipse(
        random() * 512,
        random() * 512,
        28 + random() * 30,
        4,
        random() * 3,
        0,
        Math.PI
      );
      ctx.stroke();
    }
  }
  // Faint scuffs where players brake and turn, repeated at both baselines.
  if (!surround && bakedBaselineWear) {
    ctx.lineWidth=1.4;
    for(let i=0;i<560;i++) {
      const x=256+(random()-random())*216;
      const y=Math.pow(random(),2)*53;
      ctx.strokeStyle=i%2?'#ffffee0b':'#0b204212';
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x+random()*11-5,y+random()*3);
      ctx.moveTo(x,512-y);
      ctx.lineTo(x+random()*12-6,512-y-random()*3);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(surround ? 3 : 1, surround ? 5 : 2);
  texture.anisotropy = 4;
  return texture;
}

/** An original, continuous foothill panorama behind the open stands.
 * Keep it local and unlit, without a reflection panorama or external fetch. */
// A tall phone can see above the cylindrical skyline in POV. Close the
// zenith in the same draw, sampling the solid top row instead of wrapping
// the city onto the ceiling. Keep the side UVs and horizon height intact.
export function stadiumSkyGeometry() {
  const geometry=new THREE.CylinderGeometry(72,72,66,80,1,false);
  const uv=geometry.getAttribute('uv'), normal=geometry.getAttribute('normal');
  for(let i=0;i<uv.count;i++){
    if(normal.getY(i)>.99)uv.setXY(i,.5,1);
  }
  const bottom=geometry.groups.find(group=>group.materialIndex===2)!;
  geometry.setDrawRange(0,bottom.start);
  return geometry;
}

function horizon() {
  const canvas=document.createElement('canvas');
  canvas.width=2048;canvas.height=512;
  const g=canvas.getContext('2d');
  if(!g?.createLinearGradient)return;
  // Original compact panoramic matte: layered blue-hour atmosphere,
  // feathered cirrus/haze and distant architecture. All artwork is generated
  // once in the existing 2048×512 canvas, with wrap-safe cloud edges.
  const sky=g.createLinearGradient(0,0,0,420);
  sky.addColorStop(0,'#14243f');
  sky.addColorStop(.30,'#486580');
  sky.addColorStop(.56,'#93a9b8');
  sky.addColorStop(.74,'#d9c3b6');
  sky.addColorStop(.91,'#e6b79d');
  sky.addColorStop(1,'#a8a5ab');
  g.fillStyle=sky;g.fillRect(0,0,2048,512);
  let seed=24852;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const cloud=(x:number,y:number,rx:number,ry:number,color:string,alpha:number)=>{
    // Radial cloud opacity feathered at both panorama ends.
    for(const shift of [-2048,0,2048]){
      if(x+shift+rx<0||x+shift-rx>2048)continue;
      g.save();g.translate(x+shift,y);g.scale(rx,ry);
      const falloff=g.createRadialGradient(0,0,0,0,0,1);
      falloff.addColorStop(0,color);falloff.addColorStop(.48,color);
      falloff.addColorStop(1,'#ffffff00');
      g.globalAlpha=alpha;g.fillStyle=falloff;
      g.fillRect(-1,-1,2,2);g.restore();
    }
  };
  for(let band=0;band<5;band++){
    const base=110+band*35;
    for(let i=0;i<17;i++){
      const x=random()*2048,y=base+random()*23-11,rx=45+random()*128,ry=2.8+random()*7;
      cloud(x,y,rx,ry,band>2?'#efe2da':'#aeb9c9',.10+random()*.16);
      cloud(x+rx*.08,y+ry*.58,rx*.83,ry*.54,'#62798f',.06+random()*.08);
      cloud(x-rx*.24,y-ry*.45,rx*.51,ry*.42,'#e8d7cd',.02+random()*.10);
    }
  }
  // Layered ridgelines with atmospheric perspective, continuous at seam.
  const ranges=[['#9b96a5','#bcb3b8'],['#778292','#a3a4aa'],['#536678','#86919b']];
  for(let layer=0;layer<3;layer++){
    g.beginPath();g.moveTo(0,512);
    for(let x=0;x<=2048;x++){
      const a=x*Math.PI/1024+layer*1.11;
      const y=258+layer*30+22*Math.cos(5*a)+11*Math.sin(9*a)+6*Math.cos(17*a)+
        2.8*Math.sin(31*a)+.9*Math.cos(73*a);
      g.lineTo(x,y);
    }
    g.lineTo(2048,512);
    const haze=g.createLinearGradient(0,225+layer*30,0,505);
    haze.addColorStop(0,ranges[layer][0]);haze.addColorStop(1,ranges[layer][1]);
    g.fillStyle=haze;g.fill();
  }
  // Distant original skyline: varying setbacks, stepped rooftop services,
  // contrasting facade planes and sparse warm windows beneath atmospheric haze.
  for(let layer=0;layer<2;layer++){
    for(let x=0;x<2048;){
      const w=Math.floor(7+random()*22),base=349+layer*24;
      const y=Math.floor(279+random()*56-(layer?0:12));
      const color=layer?'#3c4e61':'#657283',shade=layer?'#324257':'#586574';
      const lit=layer?'#657080':'#89929b',depth=Math.max(1.5,w*.24);
      g.fillStyle=color;g.fillRect(x,y,w,base-y);
      g.fillStyle=shade;g.fillRect(x+w-depth,y,depth,base-y);
      g.fillStyle=lit;g.fillRect(x,y,w-depth,1.2);
      if(w>16){g.fillStyle=shade;g.fillRect(x+w*.27,y-2.5,w*.42,2.5);}
      if(w>22){g.fillStyle=color;g.fillRect(x+w*.54,y-5,1.3,4);}
      for(let v=y+4;v<base-2;v+=4.4)for(let u=x+1.9;u<x+w-depth-1;u+=3.8){
        g.fillStyle=random()<.24?(random()<.72?'#e5c69caa':'#b5c7d599'):'#1c35402c';
        g.fillRect(u,v,1.35,1.65);
      }
      x+=w+Math.floor(1+random()*4);
    }
  }
  const mist=g.createLinearGradient(0,291,0,405);
  mist.addColorStop(0,'#cfced000');mist.addColorStop(.5,'#c1c1c236');mist.addColorStop(1,'#a7b4bd73');
  g.fillStyle=mist;g.fillRect(0,291,2048,221);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const hills=new THREE.Mesh(stadiumSkyGeometry(),
    new THREE.MeshBasicMaterial({map,side:THREE.BackSide,depthWrite:false,toneMapped:false,fog:false}));
  hills.position.y=17;hills.renderOrder=-200;hills.name='Distant foothills';
  return hills;
}

// Each stand can be cut away independently. Keep rails and tiers in a small
// number of batches per root, including the light clusters and umpire's chair.
function batchStructure(root:THREE.Group,unit:THREE.BoxGeometry){
  const byMaterial=new Map<THREE.Material,THREE.Mesh[]>();
  for(const obj of root.children){
    if(!(obj instanceof THREE.Mesh)||obj instanceof THREE.InstancedMesh||obj.geometry!==unit)continue;
    const list=byMaterial.get(obj.material)??[];
    list.push(obj);byMaterial.set(obj.material,list);
  }
  for(const [material,parts] of byMaterial){
    if(parts.length<2)continue;
    const batch=new THREE.InstancedMesh(unit,material,parts.length);
    batch.receiveShadow=true;
    parts.forEach((part,i)=>{
      part.updateMatrix();batch.setMatrixAt(i,part.matrix);part.removeFromParent();
    });
    root.add(batch);
  }
}

// One shared scoreboard texture for both back walls. Update only on a change
// to visible fields, independently of React HUD updates and replay speed.
function matchBoard() {
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=256;
  const g=canvas.getContext('2d');
  if (!g) return null;
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const panel=new THREE.MeshBasicMaterial({map:texture,toneMapped:false});
  let previous='';
  function draw(state:MatchState){
    if (!g) return;
    const {score}=state;
    const key=score.totalPoints+':'+score.server+':'+score.points[0]+':'+score.points[1]+':'+
      score.games[0]+':'+score.games[1]+':'+score.sets[0]+':'+score.sets[1]+':'+score.tie;
    if(previous===key)return;
    previous=key;
    const labels=pointLabels(score);
    g.fillStyle='#061628';g.fillRect(0,0,1024,256);
    g.fillStyle='#dfff4f';g.fillRect(0,0,299,256);
    g.textAlign='center';g.fillStyle='#092141';g.font='900 italic 112px Arial';
    g.fillText('TPG',147,135);
    g.font='bold 34px Arial';g.fillText('CENTRE COURT',148,192);
    for(let i=0;i<2;i++){
      const y=96+i*118;
      g.fillStyle=i===0?'#ffffff':'#d0e6ff';
      g.textAlign='left';g.font='bold 63px Arial';
      g.fillText('PLAYER '+(i+1),356,y);
      g.textAlign='center';g.font='bold 78px Arial';
      g.fillText(String(score.sets[i]),731,y);
      g.fillText(String(score.games[i]),808,y);
      g.fillStyle='#dfff4f';g.fillText(labels[i],928,y);
      if(score.server===i){g.beginPath();g.arc(329,y-24,11,0,Math.PI*2);g.fill();}
    }
    g.fillStyle='#92abcb';g.fillRect(318,128,680,2);
    texture.needsUpdate=true;
  }
  return {panel,draw};
}

export function buildStadium(parent: THREE.Group, low = false) {
  const stadium = new THREE.Group();
  stadium.name = 'Tennis stadium';
  parent.add(stadium);
  const hills=!low && horizon();
  if(hills)stadium.add(hills);
  const audience: {x:number;y:number;z:number;yaw:number}[]=[];
  const material = (color: number, roughness = 0.85, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const board=low ? null : matchBoard();
  const concrete = material(0x747b81, .94),
    steel = material(0x60747a, 0.43, 0.52),
    wall = material(0x102b36, .72),
    trim = material(0xe6e8d6),
    dark = material(0x121e36);
  // High-detail pavilion finishes are opaque: no transparent overdraw,
  // no environment fetch, no extra lights, and no changes to court geometry.
  const champagne = material(0x9a805d,.48,.47);
  const smokedGlass = new THREE.MeshStandardMaterial({color:0x385a62,roughness:.24,metalness:0,emissive:0x203b42,emissiveIntensity:.42});
  const warmGlass = new THREE.MeshStandardMaterial({color:0x7a6752,roughness:.29,metalness:0,emissive:0x654822,emissiveIntensity:.48});
  const lamp = new THREE.MeshStandardMaterial({
    color: 0xf5f8ff, emissive: 0xd9edff, emissiveIntensity: 2.4, roughness: 0.3
  });
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const box = (
    root: THREE.Group,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number
  ) => {
    const mesh = new THREE.Mesh(unitBox, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  // Drainage and unobstructed run-off surround a regulation-size court.
  box(stadium, 36, 0.18, 50, dark, 0, -0.28, 0);
  for (const x of [-10.7, 10.7]) {
    box(stadium, 0.14, 0.015, 37, steel, x, -0.025, 0);
    box(stadium, 0.2, 1, 36, wall, x * 1.06, 0.5, 0);
  }
  for (const z of [-18.4, 18.4])
    box(stadium, 22.8, 1.15, 0.16, wall, 0, 0.575, z);

  const ends: THREE.Group[] = [];
  const makeStand = (
    width: number,
    x: number,
    z: number,
    rotation: number,
    end = false
  ) => {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    root.rotation.y = rotation;
    stadium.add(root);
    if (end) ends.push(root);
    const rows = low ? 3 : 5;
    const positions: THREE.Vector3[] = [];
    for (let row = 0; row < rows; row++) {
      const y = 0.38 + row * 0.54,
        depth = row * 0.95;
      box(root, width, 0.18, 1.08, concrete, 0, y, depth);
      box(root, width, 0.42, 0.12, concrete, 0, y - 0.23, depth - 0.49);
      for (
        let column = -width / 2 + 0.6;
        column < width / 2 - 0.3;
        column += 0.65
      ) {
        // Two visible aisles through each stand.
        if (
          Math.abs(column - width / 4) < 0.55 ||
          Math.abs(column + width / 4) < 0.55
        )
          continue;
        positions.push(new THREE.Vector3(column, y + 0.4, depth));
      }
    }
    const seats = new THREE.InstancedMesh(
      unitBox,
      material(0xffffff),
      positions.length
    );
    const backs = new THREE.InstancedMesh(
      unitBox,
      material(0xffffff),
      positions.length
    );
    const pose = new THREE.Object3D();
    positions.forEach((p, i) => {
      pose.position.copy(p);
      pose.scale.set(0.45, 0.1, 0.42);
      pose.updateMatrix();
      seats.setMatrixAt(i, pose.matrix);
      pose.position.set(p.x, p.y + 0.23, p.z + 0.18);
      pose.scale.set(0.45, 0.45, 0.08);
      pose.updateMatrix();
      backs.setMatrixAt(i, pose.matrix);
      const c = new THREE.Color(i % 11 < 2 ? 0x7294bd : i % 3 ? 0x234471 : 0x15305d);
      seats.setColorAt(i, c);
      backs.setColorAt(i, c);
    });
    root.add(seats, backs);
    // The near end has no visible seats. Reuse one far stand, rotated
    // for the other camera seat. Populate the lower side rows more sparsely.
    if (!low && (!end || z<0)) positions.forEach((p,i)=>{
      if(end ? (i%3===1) : ((i*31+Math.floor(i/7))%8>1))return;
      const absolute=p.clone().applyAxisAngle(new THREE.Vector3(0,1,0),rotation);
      audience.push({x:absolute.x+x,y:p.y+.05,z:absolute.z+z,yaw:rotation+Math.PI});
    });
    const railY = rows * 0.54 + 0.8;
    box(root, width, 0.06, 0.06, steel, 0, railY, rows * 0.95 - 0.4);
    for (let x = -width / 2; x <= width / 2; x += 2.4)
      box(root, 0.055, 1.1, 0.055, steel, x, railY - 0.55, rows * 0.95 - 0.4);
    if(!low){
      // Aisles, staggered suite windows and the cantilevered roof all use
      // the existing instancing pass. Depth grows away from the court.
      for(const x of [-width/4,width/4]) {
        for(let i=0;i<rows;i++)
          box(root,.92,.27,.48,concrete,x,.605+i*.54,i*.95+.22);
        for(const edge of [-.46,.46]){
          box(root,.045,.045,5.43,steel,x+edge,2.33,1.93).rotation.x=-.515;
          for(const i of [0,2,4])
            box(root,.04,.91,.04,steel,x+edge,.88+i*.54,i*.95);
        }
      }
      box(root,width,.72,2.6,wall,0,3.62,5.6);
      box(root,width,.15,3,steel,0,4.03,5.6);
      box(root,width,2.65,.32,wall,0,5.37,6.4);
      // Opaque tinted suite panels, each behind the existing mullion and
      // spandrel. Their color variation represents softly lit rooms rather
      // than an artificial bright reflection; no new lighting/shadow pass.
      let bay=0;
      for(let x=-width/2+.48;x<width/2;x+=.95,bay++){
        box(root,.085,2.65,.1,steel,x,5.37,5.28);
        box(root,.72,.075,.18,lamp,x,6.27,5.87);
        box(root,.84,.4,.2,steel,x,4.68,5.32);
        const paneWidth=Math.min(.86,width/2-x-.06);
        if(paneWidth>.14)box(root,paneWidth,1.51,.035,bay%7===2||bay%11===4?warmGlass:smokedGlass,
          x+paneWidth/2+.044,5.65,5.39);
      }
      box(root,width,.085,.18,champagne,0,6.43,5.23);
      box(root,width,.075,.20,champagne,0,4.95,5.22);
      // Roof lip and lower ribs are sloped together. Keep both above the
      // camera cutaway plane so the near grandstand can still disappear.
      box(root,width+.4,.24,8.2,concrete,0,7.38,2.62).rotation.x=.115;
      box(root,width+.5,.55,.18,wall,0,7.68,-1.43);
      box(root,width+.48,.055,.03,champagne,0,7.85,-1.535);
      box(root,width+.5,.06,.22,lamp,0,7.48,-1.48);
      for(let x=-width/2+.6;x<width/2;x+=2.8){
        box(root,.13,.21,8.1,steel,x,7.12,2.62).rotation.x=.115;
        box(root,.19,.21,4.2,steel,x,6.17,4.4).rotation.x=.49;
        for(let i=0;i<5;i++)
          box(root,.28,.13,.32,lamp,x+.55+i*.39,7.08,-.94).rotation.x=.4;
      }
      if(end && board){
        box(root,10.42,2.79,.25,wall,0,5.36,4.77);
        const display=new THREE.Mesh(new THREE.PlaneGeometry(10,2.5),board.panel);
        display.rotation.y=Math.PI;
        display.position.set(0,5.36,4.62);
        root.add(display);
      }
    }
    batchStructure(root,unitBox);
    return root;
  };
  makeStand(34, -12.2, 0, -Math.PI / 2);
  makeStand(34, 12.2, 0, Math.PI / 2);
  makeStand(23.5, 0, -20, Math.PI, true);
  makeStand(23.5, 0, 20, 0, true);

  // End enclosures can be hidden when the player camera sits behind them.
  const enclosures = [new THREE.Group(), new THREE.Group()];
  stadium.add(...enclosures);
  // Courtside windscreen branding and a slim chain-link enclosure.
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0d2343';
    ctx.fillRect(0, 0, 2048, 128);
    ctx.fillStyle = '#e4ead6';
    ctx.textAlign = 'center';
    ctx.font = 'italic 900 79px Arial';
    ctx.fillStyle = '#dfff4f';
    ctx.fillText('TPG', 167, 94);
    ctx.fillText('TPG', 1881, 94);
    ctx.fillRect(317,29,3,70);ctx.fillRect(1728,29,3,70);
    ctx.font='bold 68px Arial';
    ctx.fillStyle = '#f3f8ec';
    ctx.fillText('T E N N I S     R O Y A L', 1024, 88);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const bannerMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 1,
      side: THREE.DoubleSide
    });
    for (const z of [-18.29, 18.29]) {
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(21.6, 1.08),
        bannerMat
      );
      banner.position.set(0, 0.62, z);
      if (z > 0) banner.rotation.y = Math.PI;
      enclosures[z < 0 ? 0 : 1].add(banner);
    }
  }
  for (const z of [-18.4, 18.4]) {
    const enclosure = enclosures[z < 0 ? 0 : 1];
    const fence: number[] = [];
    for (let x = -11.4; x <= 11.4; x += 2.85)
      box(enclosure, 0.065, 3.6, 0.065, steel, x, 1.8, z);
    for (let x = -11.4; x < 11.4; x += 0.32) fence.push(x, 1.15, z, x, 3.6, z);
    for (let y = 1.15; y < 3.6; y += 0.32) fence.push(-11.4, y, z, 11.4, y, z);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(fence, 3));
    enclosure.add(
      new THREE.LineSegments(
        geo,
        new THREE.LineBasicMaterial({
          color: 0x7e9c96,
          transparent: true,
          opacity: 0.075
        })
      )
    );
  }

  for (const x of [-8.2, 8.2]) {
    const z = x < 0 ? 3 : -3;
    for (let slat = 0; slat < 4; slat++)
      box(stadium, 0.095, 0.08, 2.3, trim, x + slat * 0.1, 0.47, z);
    box(stadium, 0.08, 0.4, 2.3, trim, x - 0.06, 0.77, z);
    for (const end of [-0.9, 0.9])
      box(stadium, 0.4, 0.43, 0.06, steel, x + 0.12, 0.22, z + end);
    box(stadium, 0.4, 0.4, 0.45, dark, x, 0.2, z + 1.7);
  }
  // Umpire chair, ladder and net hardware.
  box(stadium, 0.72, 0.1, 0.6, trim, 7.2, 1.7, 0);
  box(stadium, 0.72, 0.55, 0.08, dark, 7.2, 2.0, -0.3);
  for (const x of [6.91, 7.49]) {
    for (const z of [-0.25, 0.25])
      box(stadium, 0.045, 1.7, 0.045, steel, x, 0.85, z);
  }
  for (let y = 0.3; y < 1.6; y += 0.3)
    box(stadium, 0.65, 0.035, 0.11, steel, 7.2, y, 0.38);
  // Raised lighting towers sit beyond the roof line.
  for (const x of [-10.3, 10.3])
    for (const z of [-16, 16]) {
      box(stadium, .18, 10.5, .18, steel, x, 5.25, z);
      box(stadium, 2.72, 1.2, .36, dark, x, 10.54, z);
      // LED lens faces are recessed into the existing dark head rather
      // than glowing solid cubes. Keep the original 21 lamps per tower,
      // head footprint, tower position and physical directional lights.
      const inward = z < 0 ? 1 : -1;
      if(!low)box(stadium,2.58,.07,.14,steel,x,9.97,z+inward*.16);
      for (let i = -3; i <= 3; i++)
        for (let j = -1; j <= 1; j++)
          box(stadium,.31,.32,.035,lamp,x+i*.37,10.55+j*.37,z+inward*.192);
    }
  for(const enclosure of enclosures)batchStructure(enclosure,unitBox);
  batchStructure(stadium,unitBox);
  const fans=low?null:createArenaSpectators(THREE,audience,1);
  if(fans){
    // Eye in the audience's rotated frame. The local camera always faces
    // the retained end and never crosses a side stand.
    fans.eye.set(0,3.9,7);
    stadium.add(fans.group);
  }
  return { ends, enclosures, group: stadium, fans, board };
}

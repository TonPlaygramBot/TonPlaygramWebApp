// Use the same artwork as RoomSelector. The two canvas atlases share a single
// pending decode and never hold up the first playable frame.
export const TPG_ICON = '/assets/icons/file_00000000362481f7978631c42572193f.png';
let pending;
// A texture can be uploaded again after a lost context. Only its final
// disposal should cancel an outstanding logo decode.
const reuploading = new WeakSet();
export function releaseArenaTexture(texture) {
  reuploading.add(texture);
  try { texture.dispose(); } finally { reuploading.delete(texture); }
}
function applyLogo(texture, ctx, marks) {
  if (!marks.length || typeof Image === 'undefined') return;
  const job = pending || {icon:new Image(), clients:0};
  const {icon} = job;
  job.clients++;
  let attached = true;
  const detach = () => {
    if (!attached || reuploading.has(texture)) return;
    attached = false;
    // A webview can suspend a decode indefinitely when a game is closed.
    // Once its last texture retires the next venue can start a fresh job.
    if (--job.clients === 0 && pending === job) pending = null;
    icon.removeEventListener('load', stamp);
    icon.removeEventListener('error', detach);
    texture.removeEventListener('dispose', detach);
  };
  function stamp() {
    detach();
    ctx.save();
    for (const { transform, size, alpha } of marks) {
      ctx.setTransform(transform);
      ctx.globalAlpha = alpha;
      ctx.drawImage(icon, -size/2, -size/2, size, size);
    }
    ctx.restore();
    texture.needsUpdate = true;
  }
  icon.addEventListener('load', stamp);
  icon.addEventListener('error', detach);
  texture.addEventListener('dispose', detach);
  if (!pending) {
    pending = job;
    const release = () => { if (pending === job) pending = null; };
    icon.onload = icon.onerror = release;
    icon.decoding = 'async';
    icon.src = TPG_ICON;
  }
  return detach;
}

// Branding and architectural finishes are baked once per scene. The offset
// white corner of the atlas stays unprinted for untextured vertex colours.
const tau = 2 * Math.PI;
function drawMap(T, width, height, draw, scannedFloorURL, detailURL, detailDimension=1024, native4k) {
  let canvas = typeof document !== 'undefined' && document.createElement('canvas');
  let ctx = canvas && canvas.getContext('2d');
  if (!ctx || !ctx.createRadialGradient) return null;
  canvas.width = width;
  canvas.height = height;
  let marks = [];
  function emblem(x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0,0,0,0,0,.77*size);
    glow.addColorStop(.45,'#ffbe473d');
    glow.addColorStop(1,'#ffb33500');
    ctx.fillStyle = glow;
    ctx.fillRect(-size,-size,size*2,size*2);
    ctx.beginPath();
    ctx.arc(0,0,.44*size,0,tau);
    ctx.fillStyle = '#073644';
    ctx.fill();
    ctx.strokeStyle = '#fdc458';
    ctx.lineWidth = .04*size;
    ctx.stroke();
    ctx.fillStyle = '#ffdc78';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 '+(.7*size)+'px Arial, sans-serif';
    ctx.fillText('G',0,.045*size);
    marks.push({transform:ctx.getTransform(),size,alpha:ctx.globalAlpha});
    ctx.restore();
  }
  draw(ctx, emblem);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  let cancelLogo = applyLogo(texture, ctx, marks);
  const detail=detailURL?{texture:{value:texture},enabled:{value:0}}:null;
  if(detail)texture.userData.floorRepeatDetail=detail;
  // The existing 2K low-frequency atlas is retained until the native tile
  // and correctly composited overlay are both ready. Never resize it.
  function applyNativeTile(tileTexture){
    const next=document.createElement('canvas');next.width=width;next.height=height;
    const nextCtx=next.getContext('2d');if(!nextCtx)return false;
    const oldCanvas=canvas,oldCtx=ctx,oldMarks=marks;
    canvas=next;ctx=nextCtx;marks=[];
    try{
      draw(ctx,emblem,null,true);
      tileTexture.colorSpace=T.SRGBColorSpace;
      tileTexture.wrapS=tileTexture.wrapT=T.RepeatWrapping;
      tileTexture.anisotropy=4;
      tileTexture.minFilter=T.LinearMipmapLinearFilter;
      tileTexture.needsUpdate=true;
    }catch{canvas=oldCanvas;ctx=oldCtx;marks=oldMarks;return false;}
    cancelLogo?.();texture.image=canvas;cancelLogo=applyLogo(texture,ctx,marks);
    detail.texture.value=tileTexture;detail.enabled.value=1;
    texture.userData.floorNativeRepeatApplied=true;texture.needsUpdate=true;return true;
  }
  function refineNativeTile(){
    if(!detail || typeof Image==='undefined')return;
    if(!native4k){refineLegacyTile();return;}
    const controller=new AbortController();let retired=false,tileTexture=null;
    function retire(){
      if(reuploading.has(texture)||retired)return;retired=true;controller.abort();tileTexture?.dispose();tileTexture=null;texture.removeEventListener('dispose',retire);
    }
    texture.addEventListener('dispose',retire);
    native4k.load(controller.signal).then(candidate=>{
      if(retired||!native4k.active()){candidate.dispose();retire();return;}
      tileTexture=candidate;
      if(!applyNativeTile(tileTexture)){retire();if(native4k.active())refineLegacyTile();}
    }).catch(()=>{if(!retired){retire();if(native4k.active())refineLegacyTile();}});
  }
  function refineLegacyTile(){
    const tileImage=new Image();let retired=false,tileTexture=null;
    function retire(){
      if(reuploading.has(texture))return;retired=true;tileImage.onload=tileImage.onerror=null;tileTexture?.dispose();tileTexture=null;texture.removeEventListener('dispose',retire);
    }
    texture.addEventListener('dispose',retire);tileImage.onerror=retire;
    tileImage.onload=()=>{
      if(retired||tileImage.naturalWidth!==detailDimension||tileImage.naturalHeight!==detailDimension){retire();return;}
      tileTexture=new T.Texture(tileImage);tileTexture.generateMipmaps=true;
      if(!applyNativeTile(tileTexture)){retire();return;}
      tileImage.onload=tileImage.onerror=null;
    };
    tileImage.decoding='async';tileImage.src=detailURL;
  }
  if (scannedFloorURL && typeof Image !== 'undefined') {
    // Keep the original complete floor as the first frame; this optional
    // local image replaces only the atlas paint, never the GPU texture.
    const image = new Image();
    let retired = false;
    function retire() {
      if (reuploading.has(texture)) return;
      retired = true;
      image.onload = image.onerror = null;
      texture.removeEventListener('dispose', retire);
    }
    texture.addEventListener('dispose', retire);
    image.onerror = retire;
    image.onload = () => {
      if (retired || !image.naturalWidth || !image.naturalHeight) return;
      // The source is same-origin and immutable; Canvas2D remains the
      // fallback when unavailable. Paint into a fresh canvas first so a
      // failed refinement cannot erase the active atlas.
      const next = document.createElement('canvas');
      next.width = width; next.height = height;
      const nextCtx = next.getContext('2d');
      if (!nextCtx) { retire(); return; }
      const oldCanvas=canvas, oldCtx=ctx, oldMarks=marks;
      canvas=next; ctx=nextCtx; marks=[];
      try {
        draw(ctx, emblem, image);
      } catch {
        canvas=oldCanvas; ctx=oldCtx; marks=oldMarks;
        retire();
        return;
      }
      cancelLogo?.();
      texture.image=canvas;
      cancelLogo=applyLogo(texture,ctx,marks);
      texture.userData.floorScanApplied=true;
      texture.needsUpdate=true;
      retire();
      refineNativeTile();
    };
    image.decoding = 'async';
    image.src = scannedFloorURL;
  }
  return texture;
}

function brand(c,emblem,x,y,size) {
  c.save();
  c.translate(x,y);
  c.scale(size,size);
  emblem(-402,-4,122);
  c.textAlign='left';
  c.textBaseline='middle';
  c.font='italic 900 106px Arial, sans-serif';
  c.fillStyle='#f7ffff';
  c.fillText('TonPlayGram',-320,0,729);
  c.restore();
}

export function ribbonMap(T,game) {
  return drawMap(T,1024,512,(c,emblem)=>{
    // The four strips share the exact same 8px pitch. Bake one lamp
    // instead of submitting thousands of identical rectangles on entry.
    const tile=c.canvas?.ownerDocument?.createElement('canvas');
    let lamps;
    if(tile && c.createPattern) {
      tile.width=tile.height=8;
      const light=tile.getContext('2d');
      if(light) {
        light.fillStyle='#7baaca32';
        light.fillRect(0,0,2,2);
        lamps=c.createPattern(tile,'repeat');
      }
    }
    for (let i=0;i<4;i++) {
      c.save();
      c.translate(0,128*i);
      const g=c.createLinearGradient(0,0,1024,0);
      for (const [v,t] of [[0,'#061620'],[.28,'#124057'],[.7,'#0c253f'],[1,'#05151f']])g.addColorStop(v,t);
      c.fillStyle=g;
      c.fillRect(0,0,1024,128);
      c.fillStyle=lamps || '#7baaca32';
      if(lamps)c.fillRect(0,0,1024,128);
      else for(let x=0;x<1024;x+=8) for(let y=0;y<128;y+=8)c.fillRect(x,y,2,2);
      emblem(90,64,112);
      c.fillStyle='#e4ba72';
      c.fillRect(173,29,3,70);
      for(let j=0;j<3;j++) {
        c.fillStyle=['#197178','#37b4ab','#9bffeb'][j];
        c.fillRect(939+j*16,32+j*7,6,64-j*14);
      }
      c.textAlign='center'; c.textBaseline='middle';
      if (i===0 || i===2) {
        c.fillStyle='#fff';
        c.font=i===0?'italic 900 102px Arial, sans-serif':'italic 900 72px Arial, sans-serif';
        c.fillText('TonPlayGram',i===0?552:440,69,i===0?696:454);
        if (i===2) {
          c.font='900 62px Arial, sans-serif';
          c.fillStyle='#7affe4';
          c.fillText('ARENA',796,68,207);
        }
      } else {
        c.fillStyle=i===1?'#ffe0a0':'#edffff';
        c.font='900 78px Arial, sans-serif';
        c.fillText(i===1?game.toUpperCase():'A  R  E  N  A',552,68,690);
      }
      c.restore();
    }
    c.fillStyle='#fff';c.fillRect(0,0,11,11);
  });
}
// Select once per venue: resizing an uploaded WebGL2 canvas texture can
// invalidate immutable storage. A higher atlas preserves all existing art and
// maps each licensed 512-square wood tile at native resolution.
export function arenaFloorResolution(renderer,game,preset,device=globalThis.navigator) {
  const billiards=game==='Pool Royale'||game==='Snooker Royal';
  return billiards && (preset==='qhd90'||preset==='uhd120') &&
    renderer?.isWebGLRenderer && renderer.capabilities?.isWebGL2===true &&
    renderer.capabilities.maxTextureSize>=2048 &&
    Number.isFinite(device?.deviceMemory) && device.deviceMemory>=8 &&
    device.connection?.saveData!==true ? 2048 : 1024;
}
const scannedBoardFloorGames=new Set(['Chess Battle Royal','Domino Royal','OLIGARCHS','Backgammon','Snake & Ladder','Four in Row Royal','Murlan Royale','Texas Hold’em','Checkers Battle Royal','Ludo Battle Royal']);
// Keep the spectator seats independent of the host's render resolution.
// Their packed fabric adds one 512px sampler per hall, never per chair.
export function detailedTableArena(renderer, game, preset, device=globalThis.navigator) {
  if (!scannedBoardFloorGames.has(game) || !renderer?.isWebGLRenderer ||
      !renderer.capabilities?.isWebGL2 || !(renderer.capabilities.maxTextureSize >= 1024) ||
      device?.connection?.saveData || preset === 'low' || preset === 'sd30') return false;
  if (Number.isFinite(device?.deviceMemory)) return device.deviceMemory >= 4;
  return device?.hardwareConcurrency >= 6 && (preset === 'qhd90' || preset === 'uhd120');
}
// Keep board markings on the original 1K atlas. Qualify only explicit venue
// presets; the board default never allocates an extra detail texture.
export function arenaFloorRepeatResolution(renderer,game,preset,device=globalThis.navigator) {
  if (arenaFloorResolution(renderer,game,preset,device)===2048 && preset==='uhd120') return 1024;
  return scannedBoardFloorGames.has(game) && (preset==='qhd90'||preset==='uhd120') &&
    renderer?.isWebGLRenderer && renderer.capabilities?.isWebGL2===true &&
    renderer.capabilities.maxTextureSize>=1024 &&
    Number.isFinite(device?.deviceMemory) && device.deviceMemory>=8 &&
    device.connection?.saveData!==true ? (preset==='uhd120'?1024:512) : 0;
}
export function floorMap(T,game,tableSize,resolution=1024,nativeRepeat=false,native4k) {
  const boardWood=scannedBoardFloorGames.has(game);
  const high=resolution===2048 && (game==='Pool Royale'||game==='Snooker Royal');
  const detailSize=boardWood?(nativeRepeat===512||nativeRepeat===1024?nativeRepeat:0):(nativeRepeat&&high?1024:0);
  function paint(size) {
    const scale=size/1024;
    return drawMap(T,size,size,(c,emblem,scan,overlay=false)=>{
    if(scale!==1)c.scale(scale,scale);
    c.translate(512,512);
    const g=c.createRadialGradient(-30,-42,25,0,0,512);
    for(const [v,t] of [[0,'#243447'],[.36,'#37485b'],[.76,'#293c4f'],[.88,'#1d3041'],[1,'#091725']])g.addColorStop(v,t);
    c.save();if(overlay)c.globalAlpha=boardWood?.22:.10;
    c.fillStyle=g;c.fillRect(-512,-512,1024,1024);c.restore();
    if (scan || overlay) {
      // ambientCG WoodFloor070, photometric stereo, CC0.
      // Four 2.8 m repeating tiles across the fixed 11.2 m floor;
      // 10 parquet blocks per tile give approximately 28 cm blocks.
      c.save();
      c.globalAlpha=boardWood ? .78 : .90;
      if(scan)for(let y=-512;y<512;y+=256)for(let x=-512;x<512;x+=256)
        c.drawImage(scan,x,y,256,256);
      c.restore();
      // Cool shadow tint matches the existing competition lighting while
      // retaining real wood colour, individual grain and block seams.
      c.fillStyle=boardWood?'#17283a63':'#18273342';
      c.fillRect(-512,-512,1024,1024);
    } else {
    // Smoked timber sports flooring under a satin varnish. Stagger the
    // boards and keep seams quiet at portrait resolution.
    const tones=['#56371d23','#dfc29d0d','#49372918','#f4ece311','#070b1612'];
    for(let row=0;row<57;row++){
      const y=row*18-512;
      for(let i=0;i<8;i++){
        const x=i*160-672+(row*59%160);
        c.fillStyle=tones[(row*7+i*3)%tones.length];
        c.fillRect(x,y,160,18);
        c.fillStyle='#0f131f39';
        c.fillRect(x,y,160,1);
        c.fillRect(x,y,1,18);
        c.fillStyle='#e0c2a114';
        c.fillRect(x,y+1,160,1);
      }
    }
    }
    // Pools of light beneath the two suspended rings and amber stair lamps.
    // Remain part of the competition floor even without dynamic shadows.
    for(let i=0;i<16;i++){
      c.rotate(tau/16);
      c.save();
      c.translate(0,442);
      c.scale(.64,1.5);
      const spill=c.createRadialGradient(0,0,0,0,0,119);
      spill.addColorStop(0,i%2?'#ffbf622e':'#71e8ff34');
      spill.addColorStop(1,'#42829b00');
      c.fillStyle=spill;
      c.fillRect(-120,-120,240,240);
      c.restore();
    }
    // Broad, soft contact pool sized from the host's actual footprint.
    // No shadow camera or extra render pass for the competition floor.
    if(tableSize?.length===2&&tableSize.every(d=>Number.isFinite(d)&&d>0)){
      c.save();
      c.scale(...tableSize.map(d=>(d*.78+.14)*1024/11.2));
      const shade=c.createRadialGradient(0,0,0,0,0,1);
      shade.addColorStop(0,'#000512e6');
      shade.addColorStop(.45,'#000512ac');
      shade.addColorStop(.72,'#00051249');
      shade.addColorStop(1,'#00051200');
      c.fillStyle=shade;
      c.fillRect(-1,-1,2,2);
      c.restore();
    }
    // A tiled grain avoids tens of thousands of canvas calls on entry.
    if(!scan&&!overlay){
    const grain=document.createElement('canvas');
    grain.width=grain.height=128;
    const gc=grain.getContext('2d');
    let seed=194;
    for(let i=0;i<532;i++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      gc.fillStyle=i%2?'#ffffff0a':'#00000018';
      gc.fillRect(seed&127,(seed>>10)&127,1+((seed>>20)&3),1);
    }
    c.fillStyle=c.createPattern(grain,'repeat');
    c.fillRect(-512,-512,1024,1024);
    }
    function ring(r,line,colour,span=tau) {
      c.strokeStyle=colour;c.lineWidth=line;
      c.beginPath();c.arc(0,0,r,0,span);c.stroke();
    }
    for(let i=0;i<24;i++){
      c.rotate(tau/24);
      c.fillStyle='#0b121e85';c.fillRect(282,0,230,1);
      ring(462,3,i%3?'#29928f':'#eac689',.172);
    }
    ring(276,1,'#0c1d2b'); ring(280,2,'#b79771'); ring(286,1,'#101c2c');
    ring(431,1,'#142839');ring(436,1.5,'#849998');
    c.globalAlpha=.73;
    for(let i=0;i<4;i++) {
      c.rotate(tau/4);
      if(i%2) {
        c.textBaseline='middle'; c.textAlign='center'; c.font='800 30px Arial, sans-serif';
        c.fillStyle='#94b2c6'; c.fillText(game.toUpperCase(),0,350,268);
      } else brand(c,emblem,8,350,.34);
    }
    c.globalAlpha=1;
    ring(489,28,'#071122');
    c.shadowBlur=20*scale;c.shadowColor='#36dec8';
    ring(474,3,'#56decc');
    c.shadowBlur=0;
    for(let i=0;i<96;i++){
      c.rotate(tau/96);c.fillStyle=i%12?'#496574':'#ffcc80';
      c.fillRect(444,0,i%12?6:12,i%12?1:4);
    }
  },game==='Pool Royale'||game==='Snooker Royal'||boardWood
    ? '/assets/arena/woodfloor070-color-512.jpg' : undefined,
    detailSize===512 ? '/assets/arena/woodfloor070-color-512.jpg' :
    detailSize===1024 && (boardWood||size===2048) ? '/assets/arena/woodfloor070-color-1024-q92.jpg' : undefined,
    detailSize||1024, detailSize===1024?native4k:undefined);
  }
  if(high){try {const texture=paint(2048);if(texture)return texture;}catch {/* 1K remains available */}}
  return paint(1024);
}

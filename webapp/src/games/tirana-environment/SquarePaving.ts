import * as T from 'three';

// Inspired by the regional stone mosaic of Sheshi Skënderbej. Authored
// colours and veins, with one shared repeat and no external material loads.
const limestone=['#c8bdb0','#ccc2ae','#c1b5a5','#c0b3a9','#cdc6bb','#aea8a1','#d6ccba',
  '#bdaba0','#b3a697','#d6cdbe','#aca7a2','#ad958c','#c6bab2','#c6b8a6','#aaa195','#bebeaf'];

export function drawSquareSlabs(c:CanvasRenderingContext2D,stoneFinish=false){
  let seed=34;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296);
  c.fillStyle='#928879';c.fillRect(0,0,1024,1024);
  for(let row=0;row<16;row++)for(let col=0;col<16;col++){
    const x=col*64+.5,y=row*64+.5;
    c.fillStyle=limestone[Math.floor(rand()*limestone.length)];
    c.fillRect(x,y,63,63);
    c.save();
    c.beginPath();c.rect(x,y,63,63);c.clip();
    c.translate(x+31.5,y+31.5);c.rotate(rand()*Math.PI);
    // Continuous mineral bands share one direction inside each slab.
    const bend=(rand()-.5)*35;
    for(let j=0;j<4;j++){
      const d=rand()*74-37;
      c.beginPath();c.moveTo(-47,d);
      c.bezierCurveTo(-21,d+bend,8,d-bend,44,d+rand()*14);
      c.strokeStyle=j%2===0
        ? `rgba(255,249,231,${stoneFinish ? .046 : .087})`
        : `rgba(83,67,56,${stoneFinish ? .039 : .069})`;
      c.lineWidth=2+rand()*18;c.stroke();
      c.lineWidth=.45+rand()*.42;c.stroke();
    }
    c.fillStyle='rgba(93,77,56,.16)';
    for(let i=0;i<18;i++)c.fillRect(rand()*72-36,rand()*72-36,rand()*2,.4+rand());
    if(stoneFinish){
      // A separate per-slab seed keeps the stock palette and mineral bands
      // byte-deterministic and independent of the added fine surface grain.
      let poreSeed=(row*16+col+1)*17713;
      const pore=()=>((poreSeed=(Math.imul(poreSeed,1664525)+1013904223)>>>0)/4294967296);
      for(const tint of ['rgba(71,63,53,.22)','rgba(255,252,241,.31)']){
        c.fillStyle=tint;
        for(let i=0;i<120;i++){
          const a=pore()*72-36,b=pore()*72-36,size=.38+pore()*1.35;
          c.fillRect(a,b,size,.52+size*.55);
        }
      }
    }
    c.restore();
    c.fillStyle='rgba(255,250,240,.28)';c.fillRect(x,y,63,.72);c.fillRect(x,y,.72,63);
    c.fillStyle='rgba(80,71,64,.23)';c.fillRect(x,y+62.3,63,.7);c.fillRect(x+62.3,y,.7,63);
  }
}

// 51N4E describes a gradation in the built square's regional stone mix.
// The existing slab atlas remains the fine-scale variation; this is only
// an authored broad colour bias, not a surveyed block-by-block stone map.
export function squareStonePalette(geometry:T.BufferGeometry){
  const position=geometry.getAttribute('position');
  let north=Infinity,south=-Infinity;
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i);north=Math.min(north,z);south=Math.max(south,z);
  }
  const span=south-north;
  if(!Number.isFinite(span)||span<=0)return;
  const colors=new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++){
    const t=(position.getZ(i)-north)/span;
    // A linear field stays coherent on both sides of existing triangles.
    colors[i*3]=T.MathUtils.lerp(.84,1.04,t);
    colors[i*3+1]=T.MathUtils.lerp(.90,.97,t);
    colors[i*3+2]=T.MathUtils.lerp(.99,.90,t);
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
}

// The authored finish is deterministic. Keep one backing canvas per document,
// but create a new Texture (and GPU source) for each independently disposed scene.
const stoneAtlasByDocument=new WeakMap<Document,HTMLCanvasElement>();

export function squarePavingTexture(stoneFinish=false){
  let canvas=stoneFinish ? stoneAtlasByDocument.get(document) : undefined;
  if(!canvas){
    canvas=document.createElement('canvas');
    canvas.width=canvas.height=1024;
    drawSquareSlabs(canvas.getContext('2d')!,stoneFinish);
    if(stoneFinish)stoneAtlasByDocument.set(document,canvas);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(.5,.5); // renderer UVs span six metres
  texture.anisotropy=4;
  return texture;
}

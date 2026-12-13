import * as T from 'three';

// Inspired by the regional stone mosaic of Sheshi Skënderbej. Authored
// colours and veins, with one shared repeat and no external material loads.
const limestone=['#c8bdb0','#ccc2ae','#c1b5a5','#c0b3a9','#cdc6bb','#aea8a1','#d6ccba',
  '#bdaba0','#b3a697','#d6cdbe','#aca7a2','#ad958c','#c6bab2','#c6b8a6','#aaa195','#bebeaf'];

export function drawSquareSlabs(c:CanvasRenderingContext2D){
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
      c.strokeStyle=j%2===0?'rgba(255,249,231,.087)':'rgba(83,67,56,.069)';
      c.lineWidth=2+rand()*18;c.stroke();
      c.lineWidth=.45+rand()*.42;c.stroke();
    }
    c.fillStyle='rgba(93,77,56,.16)';
    for(let i=0;i<18;i++)c.fillRect(rand()*72-36,rand()*72-36,rand()*2,.4+rand());
    c.restore();
    c.fillStyle='rgba(255,250,240,.28)';c.fillRect(x,y,63,.72);c.fillRect(x,y,.72,63);
    c.fillStyle='rgba(80,71,64,.23)';c.fillRect(x,y+62.3,63,.7);c.fillRect(x+62.3,y,.7,63);
  }
}

export function squarePavingTexture(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  drawSquareSlabs(canvas.getContext('2d')!);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(.5,.5); // renderer UVs span six metres
  texture.anisotropy=4;
  return texture;
}

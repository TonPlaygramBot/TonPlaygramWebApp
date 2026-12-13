// Both surfaces are generated once at mount. Text stays in the world and
// shares depth with the spectators, even in the games with orbit cameras.
const tau = 2 * Math.PI;
function drawMap(T, width, height, draw) {
  const canvas = typeof document !== 'undefined' && document.createElement('canvas');
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx || !ctx.createRadialGradient) return null;
  canvas.width = width;
  canvas.height = height;
  draw(ctx);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function emblem(c,x,y,scale) {
  c.save();
  c.translate(x,y);
  c.scale(scale,scale);
  c.fillStyle='#55ffdf';
  c.beginPath();
  c.moveTo(-46,-33); c.lineTo(46,-33); c.lineTo(33,-13);
  c.lineTo(7,-13); c.lineTo(-17,28); c.closePath(); c.fill();
  c.fillStyle='#fff';
  c.beginPath();
  c.moveTo(10,-5); c.lineTo(30,-5); c.lineTo(-4,46); c.lineTo(-14,31);
  c.closePath(); c.fill();
  c.restore();
}

function brand(c,x,y,size) {
  c.save();
  c.translate(x,y);
  c.scale(size,size);
  emblem(c,-409,-5,1.46);
  c.textAlign='left';
  c.textBaseline='middle';
  c.font='italic 900 106px Arial, sans-serif';
  c.fillStyle='#f7ffff';
  c.fillText('TonPlayGram',-330,0,729);
  c.restore();
}

export function ribbonMap(T,game) {
  // Four 1024x128 strips share a sampler. The unused corner is a white
  // texel for all the baked vertex colours in the same draw call.
  return drawMap(T,1024,512,c=>{
    for (let i=0;i<4;i++) {
      c.save();
      c.translate(0,128*i);
      const g=c.createLinearGradient(0,0,1024,0);
      for (const [v,t] of [[0,'#09192b'],[.34,'#16334a'],[.7,'#0e2039'],[1,'#102336']])g.addColorStop(v,t);
      c.fillStyle=g;
      c.fillRect(0,0,1024,128);
      c.fillStyle='#468bb13d';
      for(let x=0;x<1024;x+=8) for(let y=0;y<128;y+=8)c.fillRect(x,y,2,2);
      for(const sign of [-1,1]){
        c.save();
        c.translate(sign>0?0:1024,64);
        c.scale(sign,1);
        for(let j=0;j<4;j++){
          c.strokeStyle=['#d8fffb','#51decb','#199fad','#145e72'][j];
          c.lineWidth=8;
          c.beginPath(); c.moveTo(18+j*17,-36); c.lineTo(33+j*17,0);
          c.lineTo(18+j*17,36); c.stroke();
        }
        c.restore();
      }
      c.textAlign='center'; c.textBaseline='middle';
      if(i===0) brand(c,541,67,.93);
      if(i===1) {
        c.fillStyle='#f8ce83';c.font='800 72px Arial, sans-serif';
        c.fillText(game.toUpperCase(),512,68,788);
      }
      if(i===2) {
        brand(c,398,67,.61);
        c.fillStyle='#5bffe1';
        c.font='900 60px Arial, sans-serif';
        c.fillText('ARENA',776,67,230);
      }
      if(i===3) {
        c.fillStyle='#9affee'; c.font='900 76px Arial, sans-serif';
        c.fillText('A  R  E  N  A',512,67);
      }
      c.restore();
    }
    c.fillStyle='#fff';c.fillRect(0,0,11,11);
  });
}

export function floorMap(T,game) {
  return drawMap(T,1024,1024,c=>{
    c.translate(512,512);
    const g=c.createRadialGradient(-30,-42,25,0,0,512);
    for(const [v,t] of [[0,'#101522'],[.36,'#202c3c'],[.76,'#222f40'],[.88,'#111c2b'],[1,'#0b1727']])g.addColorStop(v,t);
    c.fillStyle=g;c.fillRect(-512,-512,1024,1024);
    let seed=194;
    for(let i=0;i<34000;i++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      c.fillStyle=i%2?'#ffffff0a':'#00000018';
      c.fillRect((seed&1023)-512,((seed>>10)&1023)-512,1+((seed>>20)&3),1);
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
    ring(280,2,'#537082'); ring(286,1,'#101c2c');ring(436,1.5,'#547884');
    c.globalAlpha=.73;
    for(let i=0;i<4;i++) {
      c.rotate(tau/4);
      if(i%2) {
        c.textBaseline='middle'; c.textAlign='center'; c.font='800 30px Arial, sans-serif';
        c.fillStyle='#94b2c6'; c.fillText(game.toUpperCase(),0,350,268);
      } else brand(c,8,350,.315);
    }
    c.globalAlpha=1;
    ring(489,28,'#071122');
    c.shadowBlur=20;c.shadowColor='#36dec8';
    ring(474,3,'#56decc');
    c.shadowBlur=0;
    for(let i=0;i<96;i++){
      c.rotate(tau/96);c.fillStyle=i%12?'#496574':'#ffcc80';
      c.fillRect(444,0,i%12?6:12,i%12?1:4);
    }
  });
}

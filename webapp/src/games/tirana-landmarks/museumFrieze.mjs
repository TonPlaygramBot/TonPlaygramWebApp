/** Original landscape relief for the game. The real figurative mosaic is
 * not used. Local units are metres in a 42 × 7.7 m field, south facing.
 * Each course projects a little further from the wall. The five existing
 * material groups also give standalone geometry exports a legible design. */
export function museumFrieze(b){
  const triangle=(layer,material,tint,a,c,d)=>{
    const area=(c[0]-a[0])*(d[1]-a[1])-(c[1]-a[1])*(d[0]-a[0]);
    if(Math.abs(area)<1e-6)return;
    const p=([x,y])=>[x-21,y+8.85,32.014+layer*.031];
    if(area<0)[c,d]=[d,c];
    b.tri(material,p(a),p(c),p(d));
    const part=b.parts.get(material);
    (part.tints??={})[part.positions.length/9-1]=tint;
  };
  function quad(layer,m,t,a,c,d,e){
    triangle(layer,m,t,a,c,d);triangle(layer,m,t,a,d,e);
  }
  const block=(layer,m,c,x,y,w,h)=>quad(layer,m,c,[x,y],[x+w,y],[x+w,y+h],[x,y+h]);
  function ridge(layer,m,colors,line){
    for(let i=1;i<line.length;i++){
      const a=line[i-1],c=line[i];
      quad(layer,m,colors[i%colors.length],a,c,[c[0],0],[a[0],0]);
    }
  }
  function disc(layer,m,c,x,y,r){
    const point=i=>[x+Math.cos(i*Math.PI/24)*r,y+Math.sin(i*Math.PI/24)*r];
    for(let i=0;i<48;i++)triangle(layer,m,c,[x,y],point(i),point(i+1));
  }
  const cream=0xf8de9a,ink=0x263640,river=0x46878d,red=0xad3b30;
  // An ochre sky inlaid with a fan of narrow sun rays.
  block(0,'gold',0xc38d42,0,0,42,7.7);
  for(let i=0;i<40;i++){
    const x=i*1.05;
    triangle(1,'gold',i%2?0xefbb59:0xe6a44c,[21,3.7],[x,7.7],[x+.56,7.7]);
  }
  for(const side of [0,42])for(let i=0;i<8;i++){
    triangle(1,'gold',0xe5b059,[21,3.7],[side,3.7+i*.5],[side,3.94+i*.5]);
  }
  disc(2,'pale',cream,21,4.56,2.54);
  disc(3,'gold',0xa54028,21,4.56,2.39);
  disc(4,'gold',0xe25b30,21,4.56,2.21);
  ridge(5,'stone',[0xa06440,0x9a553b,0xb46b48],[
    [0,4.84],[2.3,5.86],[4.2,4.64],[7.1,6.62],[9.1,5.07],[11.4,6.15],
    [13.1,5.07],[14.52,6.6],[18.2,3.8],[21.7,3.04],[24,4.1],[27.5,6.44],
    [29.5,5.56],[32.3,6.73],[34,5.46],[36.2,6.06],[39.62,4.63],[42,5.65]
  ]);
  const chain=[[0,5.28],[2.8,4.13],[5.3,5.93],[7.48,4.5],[9.78,6.41],[11.2,5.53],
    [12.2,6.1],[14.88,4.17],[16.55,5.61],[19.6,3.6],[21,3.04],[22.8,3.65],
    [25.55,5.45],[27.34,4.75],[30,6.26],[33.75,4.52],[35.4,5.41],[36.94,4.83],
    [39.22,6.42],[42,5.12]];
  ridge(6,'glass',[0x3a5b67,0x415465,0x4a6170],chain);
  for(let i=1;i<chain.length-1;i++){
    const [x,y]=chain[i],[l,p]=chain[i-1],[r,q]=chain[i+1];
    if(y<=p||y<=q)continue;
    triangle(7,'shadow',0x253e4c,[x,y],[r,q],[x+.62,2.36]);
    triangle(8,'pale',0xf5dbaa,[x,y],[(x+l)*.5,(y+p)*.5],[x-.11,y-.76]);
    triangle(8,'stone',0xd7a975,[x,y],[(x+r)*.5,(y+q)*.5],[x-.11,y-.76]);
  }
  ridge(9,'shadow',[0x234946,0x284849,0x2e4d4d],[
    [0,2.98],[2.35,3.77],[3.7,3.18],[7.14,4.15],[13.06,3.1],[15.03,3.51],
    [20.91,2.24],[23.9,2.69],[26.55,3.35],[28.42,3.13],[33.85,3.91],
    [36.79,3.04],[39.48,3.57],[42,2.79]
  ]);
  // A narrow river widens towards the lowest course.
  const flow=[[21.18,2.67,.11],[20.28,2.25,.34],[22.48,1.69,.78],[19.76,.8,1.91],[21.46,0,3.62]];
  for(let i=1;i<flow.length;i++){
    const [x,y,w]=flow[i-1],[u,v,d]=flow[i];
    quad(10,'glass',river,[x-w,y],[x+w,y],[u+d,v],[u-d,v]);
    quad(11,'pale',cream,[x+w,y],[x+w+.112,y],[u+d+.21,v],[u+d,v]);
  }
  // Hillside houses form bands of ivory, vermilion and deep blue-green.
  for(const side of [-1,1])for(let row=0;row<2;row++){
    for(let j=0;j<11;j++){
      const centre=21+side*(4.27+j*1.53+row*.39);
      const y=.43+row*1.08,h=.53+.84*Math.abs(Math.sin(j*3.86+row+side))+.41*(j%4===2?1:0);
      const w=1.4,level=10+(1-row)*3;
      block(level,'pale',j%3?0xd8cda0:0xecdbb0,centre-w/2,y,w,h);
      triangle(level+1,'gold',j%2?red:0xc54a32,[centre-.76,y+h],[centre,y+h+.48],[centre+.76,y+h]);
      for(let k=-1;k<=1;k++)block(level+1,'shadow',ink,centre-.105+k*.39,y+h-.43,.21,.31);
    }
  }
  // Stepped textile frieze along the base.
  block(16,'shadow',0x212d36,0,0,42,.46);
  for(let i=0;i<56;i++){
    const x=(i+.5)*.75;
    quad(17,'gold',i%2?0xf2c665:0xc14b32,[x-.28,.23],[x,.045],[x+.28,.23],[x,.415]);
  }
  for(const y of [.45,7.52])block(18,'pale',cream,0,y,42,.075);
}

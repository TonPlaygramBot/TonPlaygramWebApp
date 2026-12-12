// Original screen-printed Tirana illustrations. The existing site's text
// and caption are the source of the identity on each façade.
type Face = { poster?: string; text: string; caption?: string; s: number[] };
type Tile = {
  face: Face; turned: boolean; width: number; height: number; y: number;
  uv: [number,number,number,number];
};
type Context = CanvasRenderingContext2D;
const padding = 6;

// Standard fascia cells are ~192×41, particularly lossy on the tall wrap.
// Pack posters sideways in a single strip so the existing canvas, GPU
// material, night lighting and instance budget serve both types of sign.
export function billboardAtlas(faces: Face[], baseWidth: number, baseHeight: number) {
  const slots = new Map<string,Tile>();
  const unique = new Map<string,Face>();
  for (const face of faces) if (face.poster) unique.set(face.poster,face);
  let total = 0;
  for (const {s} of unique.values()) total += Math.max(s[0]/s[1],s[1]/s[0]);
  const short = Math.min(192,4096-baseWidth-2*padding,
    Math.floor((4096 - unique.size*(2*padding+1))/total));
  if (!unique.size || short < 48) return {width:baseWidth,height:baseHeight,u:1,v:1,slots};
  let top = 0;
  for (const [key,face] of unique) {
    const [w,h] = face.s;
    const turned = w > h;
    const long = Math.round(short * (turned ? w/h : h/w));
    slots.set(key,{face,turned,width:short,height:long,y:top+padding,uv:[0,0,0,0]});
    top += long + 2*padding;
  }
  const width = baseWidth + short + 2*padding, height = Math.max(baseHeight,top);
  for (const slot of slots.values()) {
    slot.uv = [(baseWidth+padding)/width,1-(slot.y+slot.height)/height,slot.width/width,slot.height/height];
  }
  return {width,height,u:baseWidth/width,v:baseHeight/height,slots};
}

const ivory = '#fff0cd', ink = '#132539', coral = '#f45937', brass = '#ffbf44';
const {PI,sin,cos} = Math;
function painter(c:Context) {
  const block = (color:string,x:number,y:number,w:number,h:number) => {
    c.fillStyle=color;
    c.fillRect(x,y,w,h);
  };
  function path(coords:number[]) {
    c.beginPath();
    c.moveTo(coords[0],coords[1]);
    for(let i=2;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
  }
  function fill(color:string,...coords:number[]) {
    path(coords);
    c.fillStyle=color;
    c.fill();
  }
  function line(color:string,weight:number,...coords:number[]) {
    path(coords);
    c.strokeStyle=color;
    c.lineWidth=weight;
    c.stroke();
  }
  function disc(color:string,x:number,y:number,r:number) {
    c.beginPath();
    c.arc(x,y,r,0,PI*2);
    c.fillStyle=color;
    c.fill();
  }
  function title(text:string,color:string,x:number,y:number,size:number,max:number,align:CanvasTextAlign='left') {
    c.fillStyle=color;
    c.textAlign=align;
    c.textBaseline='alphabetic';
    c.font='900 '+size+'px "Arial Black", Arial, sans-serif';
    c.fillText(text,x,y,max);
  }
  return {block,fill,line,disc,title};
}
type Paint = ReturnType<typeof painter>;

function clock({block,fill,line,disc}: Paint) {
  block('#bd392b',0,0,600,300);
  disc('#ee6e35',487,126,144);
  disc(brass,487,126,115);
  fill('#8b3034',0,268,96,232,195,268,386,185,565,233,600,200,600,300,0,300);
  block(ivory,427,100,61,200);
  block('#d98951',468,100,20,200);
  for (const y of [112,166,174,230]) block('#8d4034',424,y,67,4);
  block(ink,417,100,81,8);
  block(ink,420,159,75,6);
  fill(ink,413,100,457,31,502,100);
  fill('#3d5d63',413,100,457,31,465,100);
  line(ink,3,457,24,457,42);
  for(const y of [193,243]) block(ink,443,y,9,22);
  disc(ink,447,134,19);
  disc(ivory,447,134,15);
  line(ink,3,441,125,447,134,455,130);
  for(const x of [374,527,581]) {
    block(ink,x,249,5,53);
    disc(ink,x,243,24);
    disc(ink,x+13,250,18);
  }
  fill(ink,0,287,173,265,244,282,387,268,462,287,600,263,600,300,0,300);
}

function lake({block,fill,line,disc}: Paint) {
  block('#13555f',0,0,600,300);
  disc('#ff9962',478,119,77);
  fill('#33787b',244,199,370,138,406,157,518,94,600,130,600,215);
  fill('#12383f',0,209,270,212,407,175,445,187,546,142,600,160,600,222,0,222);
  block('#40abac',0,211,600,89);
  for(let i=0;i<16;i++) block(i%2?brass:ivory,436+sin(i*2)*28,212+i*5,73-i*3,2);
  for(let i=0;i<23;i++) block('#a8e0cc',28+(i*163)%337,217+(i*21)%74,29,2);
  fill(ink,0,228,155,287,347,300,0,300);
  for(const x of [50,108,538,574]){
    const y=x>500?225:274;
    block(ink,x,y-57,4,80);
    for(let i=0;i<3;i++)fill(ink,x-17-i*5,y-33+i*19,x+2,y-80+i*17,x+21+i*5,y-33+i*19);
  }
  fill(ink,340,248,421,248,406,257,353,257);
  fill(ivory,381,187,381,244,345,244);
  fill(coral,386,210,386,244,412,244);
  line(ink,2,384,184,384,250);
}

function pyramid({block,fill,line,disc}: Paint) {
  block('#412f59',0,0,600,300);
  disc(coral,474,158,135);
  disc(brass,474,158,103);
  fill('#b77578',160,276,464,91,600,179,600,290);
  fill('#fff5ce',461,91,539,124,600,202,600,289,176,289);
  fill('#d99677',506,112,600,202,600,289);
  for (let i=0;i<7;i++) {
    line('#6f5473',5,468+i*5,102+i*2,198+i*64,288);
    line(ivory,4,472+i*5,102+i*2,209+i*64,288);
  }
  for (const [x,y,color] of [[315,219,coral],[522,188,'#259895'],[433,250,brass]] as const){
    block(ink,x+12,y+8,62,46);
    block(color,x,y,62,46);
    block('#412f59',x+7,y+6,47,33);
  }
  block(ink,0,286,600,14);
}

function dajti({block,fill,line,disc}: Paint) {
  block('#203765',0,0,600,300);
  disc('#fdb750',485,113,79);
  fill('#6685a0',105,281,395,136,472,156,568,85,600,102,600,300,0,300);
  fill('#96b1ba',395,136,343,210,473,156);
  fill('#326267',0,275,61,251,187,269,414,183,600,244,600,300,0,300);
  fill('#122942',0,283,112,273,215,295,409,240,600,187,600,300,0,300);
  line(ink,5,276,0,600,137);
  line(ink,4,447,73,447,109);
  block(coral,414,106,67,48);
  block(ink,418,110,59,27);
  for(const x of [437,457])block(coral,x,110,4,30);
  for(let i=0;i<12;i++){
    const x=378+i*21,y=250-i*6;
    fill(ink,x-17,y+20,x,y-26-i%3*10,x+17,y+20);
  }
}

function roadside(p: Paint,face: Face) {
  const art = {clock, lake, pyramid, dajti};
  const captions = {clock:'KULLA E SAHATIT', lake:'LIQENI ARTIFICIAL', pyramid:'PIRAMIDA', dajti:'MALI I DAJTIT'};
  const key=face.poster as keyof typeof art;
  art[key](p);
  p.block(brass,33,62,53,7);
  p.title(face.text,ivory,27,144,87,325);
  p.title(captions[key],ivory,34,183,25,248);
}

function cycle({block,fill,line,disc,title}: Paint,face: Face) {
  block('#154b46',0,0,900,300);
  fill('#247063',477,300,760,0,900,0,900,300);
  disc('#ffa94b',698,141,155);
  for (const x of [614,798]) {
    disc(ink,x,211,73);
    disc(ivory,x,211,64);
    for(let i=0;i<8;i++){
      const a=i*PI/8,dx=cos(a)*64,dy=sin(a)*64;
      line('#7d9990',2,x-dx,211-dy,x+dx,211+dy);
    }
  }
  line(coral,9,614,211,678,129,760,115,698,211,614,211);
  line(ink,8,798,211,747,88,780,83);
  line(coral,9,698,211,662,107);
  line(ink,11,642,106,682,106);
  line(ink,23,695,207,722,141,663,113);
  fill('#e5432c',640,96,695,34,729,62,675,121);
  line(ink,13,710,53,735,89,777,83);
  disc(ink,735,32,22);
  title(face.text,ivory,43,158,67,489);
  block(brass,46,182,55,7);
  title(face.caption!,ivory,46,231,28,458);
}

function gallery({block,fill,line,title}: Paint,face: Face) {
  const gold='#eac27b';
  block('#172738',0,0,900,300);
  fill('#2b4559',522,300,649,68,823,12,900,45,900,300);
  fill('#213649',773,300,823,12,900,45,900,300);
  for(let i=0;i<11;i++) {
    const x=i/10;
    line(gold,2,522+251*x,300,649+174*x,68-56*x);
    line('#84939c',2,649-13*i,68+24*i,823-5*i,12+29*i,900,46+29*i);
  }
  line(gold,6,522,300,649,68,823,12,900,46);
  title(face.text,ivory,47,154,75,466);
  block(gold,50,177,457,3);
  title(face.caption!,gold,50,225,28,457);
}

function led({block,fill,line,disc,title}: Paint,face: Face) {
  block('#0e1e42',0,0,640,300);
  disc('#6a43ae',512,153,183);
  disc('#e14e69',512,153,149);
  disc('#ffac45',512,153,109);
  for(let i=0;i<5;i++) block('#e14e69',359,161+i*22,286,i*2+2);
  fill(ink,298,300,373,223,390,231,415,198,445,222,518,167,554,196,640,126,640,300);
  for(let i=0;i<7;i++){
    const x=363+i*43,h=28+(i*37)%87;
    block(ink,x,300-h,39,h);
    for(let y=311-h;y<294;y+=11)block('#f79e6b',x+6,y,20,3);
  }
  // Sweeping light trails circle the skyline on this illustrated LED wall.
  line('#50dace',7,300,300,636,188);
  line(ivory,3,353,300,640,204);
  const [city,...action]=face.text.split(' ');
  title(city,ivory,34,112,80,327);
  title(action.join(' '),'#68f5dc',33,190,71,373);
  title(face.caption!,ivory,38,250,29,271);
  for(let i=0;i<300;i+=4)block('#07173327',0,i,640,1);
}

function coast({block,fill,line,disc,title}: Paint,face: Face) {
  block('#fff0ce',0,0,300,640);
  const [first,last]=face.text.split(' ');
  title(first,coral,150,77,53,235,'center');
  title(last,ink,150,139,55,263,'center');
  disc('#ff9246',165,303,116);
  for(const [x,y] of [[62,213],[103,182],[205,234]])line(ink,3,x-15,y-5,x,y+2,x+12,y-8);
  block('#239b9f',0,303,300,337);
  fill('#175c74',0,302,78,286,98,304,165,344,0,365);
  fill('#123958',0,259,74,329,0,361);
  for(let i=0;i<32;i++)block('#91d5c8',i*73%300,351+(i*17)%142,12+i%8,3);
  fill('#f2bf74',0,514,113,486,157,458,300,434,300,640,0,640);
  line(ivory,7,0,514,113,486,157,458,300,434);
  line(ink,7,130,425,172,563);
  fill(coral,17,482,45,420,124,394,211,396,260,428);
  fill(ivory,61,473,124,394,92,466);
  fill(ivory,146,454,124,394,193,443);
  line(ink,3,17,482,260,428);
  block(ink,0,574,300,66);
  title(face.caption!,ivory,150,615,23,259,'center');
}

export function paintBillboards(ctx: Context, atlas: ReturnType<typeof billboardAtlas>) {
  for (const [key,slot] of atlas.slots) {
    const {width,height,turned,face,y} = slot;
    const [art,w,h] = key==='cycle' ? [cycle,900,300] as const : key==='gallery' ? [gallery,900,300] as const :
      key==='led' ? [led,640,300] as const : key==='coast' ? [coast,300,640] as const : [roadside,600,300] as const;
    ctx.save();
    ctx.translate(atlas.width - width - padding,y);
    // Extend the edge colour into the gutter for mip filtering.
    ctx.fillStyle=key==='coast' ? ivory : ink;
    ctx.fillRect(-padding,-padding,width+padding*2,height+padding*2);
    ctx.beginPath();
    ctx.rect(0,0,width,height);
    ctx.clip();
    if (turned) {
      ctx.translate(width,0);
      ctx.rotate(PI/2);
      ctx.scale(height/w,width/h);
    } else ctx.scale(width/w,height/h);
    const p=painter(ctx);
    art(p,face);
    // Slight self-shadow below the coping and a highlight over the sill.
    for(let i=0;i<4;i++)p.block('#090f1a0e',0,0,w,3+i*4);
    p.block('#fffae721',0,h-5,w,5);
    ctx.restore();
  }
}

import {museumFrieze} from './museumFrieze.mjs';

// The four courtyard volumes and six pier centres also feed nativeCollision.
// Front looks south (+Z). Side-wall coordinates increase to the right when
// standing outside, independently of which side of the building is in view.
const front=(x,y,z)=>[x,y,z];
function panel(b,m,f,x,y,w,h,z){
  const l=x-w/2,r=x+w/2,lo=y-h/2,hi=y+h/2;
  b.quad(m,f(l,lo,z),f(r,lo,z),f(r,hi,z),f(l,hi,z));
}

// Hand-drawn linear capitals for the stone entrance lintel. The narrow
// strokes use a single opaque face per stroke and no text texture.
const capitals={
  M:[[[0,0],[0,10],[4,4],[8,10],[8,0]]],
  U:[[[0,10],[0,2],[2,0],[6,0],[8,2],[8,10]]],
  Z:[[[0,10],[8,10],[0,0],[8,0]]],
  E:[[[8,10],[0,10],[0,0],[8,0]],[[0,5],[6,5]]],
  H:[[[0,10],[0,0]],[[8,10],[8,0]],[[0,5],[8,5]]],
  I:[[[4,10],[4,0]]],
  S:[[[8,9],[6,10],[2,10],[0,8],[0,6.5],[2,5],[6,5],[8,3.5],[8,2],[6,0],[2,0],[0,1]]],
  T:[[[0,10],[8,10]],[[4,10],[4,0]]],
  O:[[[0,2],[0,8],[2,10],[6,10],[8,8],[8,2],[6,0],[2,0],[0,2]]],
  R:[[[0,0],[0,10],[6,10],[8,8],[8,6],[6,4],[0,4]],[[4,4],[8,0]]],
  K:[[[0,0],[0,10]],[[0,4],[8,10]],[[2,6],[8,0]]],
  B:[[[0,0],[0,10],[6,10],[8,8],[8,7],[6,5],[0,5]],[[6,5],[8,3],[8,2],[6,0],[0,0]]],
  A:[[[0,0],[4,10],[8,0]],[[1,3],[7,3]]]
};
function nameplate(b){
  const name='MUZEU HISTORIK KOMBËTAR';
  const step=c=>c==='I' ? .65:c===' '?1.12:1.18;
  let x=-[...name].reduce((n,c)=>n+step(c),0)/2;
  for(const c of name){
    const u=x+step(c)/2;
    if(c==='Ë')for(const dx of [-.166,.166])panel(b,'shadow',front,u+dx,7.955,.126,.121,33.544);
    for(const path of capitals[c==='Ë'?'E':c]||[]){
      for(let i=1;i<path.length;i++){
        const [x0,y0]=path[i-1],[x1,y1]=path[i];
        const d=Math.hypot(x1-x0,y1-y0),dx=(x1-x0)/d,dq=(y1-y0)/d;
        const pt=(xx,yy,s,t)=>[u+(xx-4)*.096+dx*s-dq*t,6.755+yy*.096+dq*s+dx*t,33.544];
        b.quad('shadow',pt(x0,y0,-.032,-.059),pt(x1,y1,.032,-.059),
          pt(x1,y1,.032,.059),pt(x0,y0,-.032,.059));
      }
    }
    x+=step(c);
  }
}

function arcade(b,detail){
  b.box('shadow',49,5.51,.1,0,3.41,30.06);
  b.box('pale',53,2,5,0,7.2,31);
  b.box('gold',42,7.7,.35,0,12.7,31.8);
  for(let i=0;i<6;i++)b.box('stone',.65,5.57,1,-22.5+i*9,3.415,31.8);
  b.box('pale',49,.21,.40,0,.72,30.21);
  b.box('pale',49,.28,.45,0,5.74,30.23);
  for(let i=0;i<5;i++){
    const x=(i-2)*9;
    b.box('glass',8.2,4.5,.055,x,3.2,30.16);
    if(!detail)continue;
    // Paired bronze door pulls, transoms and individual glass leaves.
    for(let j=-2;j<=2;j++)b.box('shadow',.085,4.57,.113,x+j*1.36,3.2,30.248);
    for(const y of [3.45,4.62])b.box('shadow',8.24,.096,.112,x,y,30.25);
    for(const side of [-1,1]){
      for(let j=0;j<3;j++){
        const at=x+side*(.68+j*1.36);
        panel(b,'stone',front,at,1.07,1.29,.16,30.226);
        panel(b,'pale',front,at,2.93,1.29,.055,30.222);
      }
      b.box('gold',.044,.75,.096,x+.171*side,2.07,30.342);
      b.box('stone',.204,4.64,.21,x+side*4.15,3.21,30.26);
    }
  }
  if(!detail)return;
  nameplate(b);
  // The broad landing links glass and steps without displacing the piers.
  b.box('stone',53,.73,2.51,0,.365,31.245);
  for(let i=0;i<5;i++){
    const y=.73-i*.14,z=32.584+i*.59125;
    b.box('stone',53.32+i*.33,.15,.592,0,y-.075,z);
    panel(b,'pale',front,0,y-.022,53.32+i*.33,.038,35.25-(4-i)*.59125);
  }
  b.box('stone',53.48,.134,3.87,0,8.223,31.39);
  b.box('shadow',53.1,.114,3.5,0,6.175,31.743);
  for(let i=-11;i<=11;i++)b.box('stone',.077,.115,3.43,i*2.22,6.093,31.724);
  for(let i=0;i<6;i++){
    const x=-22.5+i*9;
    b.box('pale',.83,.25,1.16,x,.855,31.8);
    b.box('pale',.805,.206,1.16,x,6.03,31.8);
    for(let j=0;j<4;j++)panel(b,'stone',front,x,1.654+1.205*j,.576,1.183,32.327);
  }
  // The mural sits in a projecting frame, with recessed reveals at each end.
  b.box('stone',44.42,8.78,1.73,0,12.66,30.854);
  for(const side of [-1,1])b.box('pale',.64,8.81,2.66,21.367*side,12.66,31.32);
  for(const y of [8.626,16.775])b.box('pale',43.28,.366,2.66,0,y,31.32);
  b.box('shadow',42.13,7.8,.032,0,12.70,31.778);
  museumFrieze(b);
}

function stoneWings(b){
  for(const side of [-1,1]){
    const u=side*36.34;
    b.box('stone',19.24,.96,.34,u,.48,30.143);
    // Dark recesses and pale full-height cut-stone fins.
    for(let i=0;i<7;i++){
      const x=side*(27.45+i*2.93);
      b.box('stone',.25,16.88,.53,x,9.42,30.219);
      panel(b,'pale',front,x,9.42,.23,16.88,30.496);
      if(i===6)continue;
      for(const y of [3.36,8.1,12.84]){
        const c=x+side*1.465;
        panel(b,'shadow',front,c,y,1.56,3.59,30.043);
        panel(b,'glass',front,c,y+.065,1.27,3.19,30.08);
        panel(b,'stone',front,c,y-.5,1.28,.082,30.101);
        b.box('pale',1.78,.105,.44,c,y-1.777,30.208);
      }
    }
    // Deep shadow joint between each wing and the central gallery.
    b.box('shadow',2.48,16.87,.12,side*24.028,9.46,30.072);
    for(let j=0;j<4;j++)b.box('pale',.138,16.88,.95,(23.21+j*.569)*side,9.45,30.465);
    for(let i=1;i<12;i++)panel(b,'stone',front,u,1+i*1.38,19.28,.048,30.015);
  }
  // The rear and both side elevations retain the open central court.
  for(const end of [-1,0,1]){
    const f=end===0?(u,v,d)=>[-u,v,-30-d]:(u,v,d)=>[end*(46+d),v,-end*u];
    const width=end===0?92:60,count=end===0?20:13;
    panel(b,'stone',f,0,.6,width,1.2,.047);
    for(const v of [5.1,10.14,15.18,17.74])panel(b,'stone',f,0,v,width,.143,.076);
    for(let i=0;i<count;i++){
      const x=((i+.5)/count-.5)*width;
      panel(b,'stone',f,x-width/(count*2)+.17,9.45,.12,16.5,.077);
      for(const y of [3.13,8.12,13.16]){
        panel(b,'shadow',f,x,y,2.08,3.06,.088);
        panel(b,'glass',f,x,y,1.88,2.79,.109);
        panel(b,'stone',f,x,y+.36,1.91,.087,.14);
      }
    }
  }
  for(const z of [-15,13]){
    const sign=z<0?1:-1;
    const f=(u,v,d)=>[sign*u,v,z+sign*d];
    for(let i=-5;i<=5;i++)for(const y of [3.25,8.36,13.47]){
      panel(b,'shadow',f,i*4.75,y,3.39,3.36,.08);
      panel(b,'glass',f,i*4.75,y,3.08,3.04,.109);
    }
  }
}

export function museum(b,detail){
  b.box('pale',92,18,17,0,9,21.5);b.box('pale',92,18,15,0,9,-22.5);
  b.box('pale',18,18,30,-37,9,0);b.box('pale',18,18,30,37,9,0);
  b.box('stone',94,.75,18.2,0,18.25,21.5);
  b.box('stone',94,.75,16,0,18.25,-22.5);
  b.box('stone',18.8,.75,30,-37,18.25,0);b.box('stone',18.8,.75,30,37,18.25,0);
  arcade(b,detail);
  if(detail)stoneWings(b);
}

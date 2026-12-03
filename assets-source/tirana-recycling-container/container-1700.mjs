// Original TonPlayGram geometry. Local units: metres, y up, z front.
export function buildContainer1700() {
  const colors = {
    green: ['#57a638',.29,.68], blue: ['#1679ac',.29,.68],
    gray: ['#333b40',.03,.74], yellow: ['#eec638',.03,.74],
    rubber: ['#272b2b',0,.93], steel: ['#7e8c8f',.67,.55],
    red: ['#c3383d',0,.48], white: ['#eeeae0',0,.44],
  };
  const meshes = {};
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const delta=(a,b)=>a.map((v,i)=>v-b[i]);
  function tri(mat,a,b,c,inside) {
    let n=cross(delta(b,a),delta(c,a));
    if(n.reduce((v,x,i)=>v+x*(a[i]-inside[i]),0)<0){[b,c]=[c,b];n=n.map(x=>-x);}
    const len=Math.hypot(...n); if(len<1e-9)throw Error('degenerate triangle');
    const m = meshes[mat]??={position:[],normal:[]}; 
    m.position.push(...a,...b,...c); n=n.map(v=>v/len);m.normal.push(...n,...n,...n);
  }
  function solid(mat, lower, upper) {
    const n=lower.length;
    const inside=lower[0].map((_,i)=>(lower.concat(upper).reduce((x,v)=>x+v[i],0))/(2*n));
    for(let j=0;j<n;j++){
      const k=(j+1)%n;
      tri(mat,lower[j],lower[k],upper[k],inside);
      tri(mat,lower[j],upper[k],upper[j],inside);
    }
    for(let j=1;j<n-1;j++){
      tri(mat,lower[0],lower[j],lower[j+1],inside);
      tri(mat,upper[0],upper[j],upper[j+1],inside);
    }
  }
  function oct(x,y,z,w,d,c){
    const X=w/2,Z=d/2;
    return [[-X+c,-Z],[X-c,-Z],[X,-Z+c],[X,Z-c],[X-c,Z],[-X+c,Z],[-X,Z-c],[-X,-Z+c]].map(([u,v])=>[x+u,y,z+v]);
  }
  function chamfer(mat,x,y,z,w,h,d,c=.006,topW=w,topD=d){
    solid(mat,oct(x,y,z,w,d,c),oct(x,y+h,z,topW,topD,c));
  }
  function cylX(mat,x,y,z,r,d,n=12){
    const ring=q=>Array.from({length:n},(_,i)=>{
      const a=2*Math.PI*i/n;
      return [q,y+r*Math.cos(a),z+r*Math.sin(a)];
    });
    solid(mat,ring(x-d/2),ring(x+d/2));
  }
  chamfer('shell',0,.234,0,1.50,.947,1.07,.1,1.94,1.30);
  chamfer('shell',0,1.151,0,1.988,.064,1.344,.105);
  chamfer('steel',0,.219,0,1.48,.028,1.05,.09);
  for(const y of [.44,.65,.87]){
    const d=1.07+.23*((y-.234)/.947), w=1.5+.44*((y-.234)/.947);
    for(const s of [-1,1]){
      chamfer('shell',0,y,s*d/2,w-.25,.035,.037,.011);
      chamfer('shell',s*w/2,y,0,.037,.035,d-.25,.011);
    }
  }
  const depth=1.356;
  for (const [lo,hi] of [[-depth/2,depth/6-.008],[depth/6+.008,depth/2]]) {
    const d=hi-lo,z=(lo+hi)/2;
    chamfer('lid',0,1.214,z,2.002,.102,d,.062,1.94,d-.034);
    for (const x of [-.54,-.27,0,.27,.54]) chamfer('lid',x,1.315,z,.044,.013,d-.124,.01);
  }
  for (const x of [-.66,.66]) {
    chamfer('rubber',x,1.194,.214,.14,.041,.041,.009);
    for(const y of [1.00,.92]){
      chamfer('steel',x-.076,y,.665,.025,.024,.139);
      chamfer('steel',x+.076,y,.665,.025,.024,.139);
      chamfer('steel',x,y,.734,.176,.027,.033);
    }
  }
  for (const x of [-.645,.645]) for (const z of [-.405,.405]){
    const s=Math.sign(x);
    cylX('rubber',x,.10,z,.10,.05,12);
    cylX('steel',x+s*.0255,.10,z,.063,.005,12);
    cylX('steel',x+s*.029,.10,z,.025,.009,8);
    chamfer('steel',x-s*.038,.10,z,.024,.142,.093,.008);
    chamfer('steel',x,.202,z,.112,.054,.115,.012);
    if(z<0) chamfer('steel',x,.133,z-.102,.038,.020,.085,.009);
  }
  // Original warning-strip artwork, inset on two synthetic corner plates.
  for(const sign of [-1,1]){
    const x=sign*.755,z=.652,w=.068,h=.204,y=.912;
    chamfer('steel',x,y,z-.004,w+.012,h,.018,.007);
    const inside=[x,y+h*.5,z-.035];
    tri('white',[x-w/2,y,z+.005],[x+w/2,y,z+.005],[x+w/2,y+h,z+.005],inside);
    tri('white',[x-w/2,y,z+.005],[x+w/2,y+h,z+.005],[x-w/2,y+h,z+.005],inside);
    for(let i=0;i<4;i++){
      const top=y+(i+.72)*h/4, bot=top-.019;
      const p=[x-w/2,bot+.01*sign,z+.0054],q=[x+w/2,bot-.01*sign,z+.0054];
      const r=[q[0],q[1]+.020,q[2]],s=[p[0],p[1]+.020,p[2]];
      tri('red',p,q,r,inside);tri('red',p,r,s,inside);
    }
  }
  return {meshes,colors};
}

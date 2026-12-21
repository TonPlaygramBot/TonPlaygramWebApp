import * as T from 'three';

const IVORY=0xf3e8ca, INK=0x101a23, GOLD=0xbf975c, RED=0xa82d37, JADE=0x388a82;
const mk=(g,c)=>({g,c});
const move=(g,x,y,z)=>g.translate(x,y,z);
const ball=(r,depth=1,segments=20)=>new T.SphereGeometry(r,segments,12).scale(1,1,depth);
const disc=(r,h)=>new T.CylinderGeometry(r,r,h,20,1).rotateX(Math.PI/2);

function block(w,h,depth,r,bevel=.010){
 const a=w/2,b=h/2,s=new T.Shape();
 s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r);
 s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b);s.quadraticCurveTo(-a,b,-a,b-r);
 s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);
 return new T.ExtrudeGeometry(s,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:4,steps:1});
}
function crossShape(points,depth=.01){
 const s=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
 return new T.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelThickness:.004,bevelSize:.004,bevelSegments:1,steps:1});
}
function loop(rad,hole,dx,dy,z){
 return move(new T.RingGeometry(hole,rad,18),dx,dy,z);
}
function tileHeart(r){
 const p=new T.Shape();
 p.moveTo(0,-r);p.bezierCurveTo(-.97*r,-.33*r,-1.17*r,.46*r,-.53*r,.74*r);
 p.bezierCurveTo(-.26*r,.91*r,-.065*r,.65*r,0,.47*r);
 p.bezierCurveTo(.065*r,.65*r,.26*r,.91*r,.53*r,.74*r);
 p.bezierCurveTo(1.17*r,.46*r,.97*r,-.33*r,0,-r);
 return new T.ShapeGeometry(p,7);
}
function tileSpade(r){return tileHeart(r).rotateZ(Math.PI);}
function tileRankA(){
 return crossShape([[-.022,-.025],[-.006,.025],[.007,.025],[.022,-.025],[.013,-.025],[.009,-.012],[-.009,-.012],[-.013,-.025]],.001);
}
function painted(geometries,own){
 const positions=[],normals=[],colors=[];
 for(const {g,c} of geometries){
   const writable=g.index?g.toNonIndexed():g;
   const p=writable.getAttribute('position'),n=writable.getAttribute('normal'),color=new T.Color(c);
   for(let i=0;i<p.count;i++){
    positions.push(p.getX(i),p.getY(i),p.getZ(i));
    normals.push(n.getX(i),n.getY(i),n.getZ(i));
    colors.push(color.r,color.g,color.b);
   }
   writable.dispose();if(writable!==g)g.dispose();
 }
 const g=own(new T.BufferGeometry());
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.computeBoundingSphere();return g;
}

/** The public outcome keys are unchanged; only their upright 3D emblems change.
 * Original low-poly meshes are shared by all three reels and copied only as Mesh instances. */
export function premiumReelEmblems(own){
 const matt=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.08}));
 const polished=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.28,metalness:.17}));
 const builder=(parts,material=matt)=>{
   const g=painted(parts,own);
   return ()=>new T.Mesh(g,material);
 };
 const pool=builder([
   mk(move(ball(.201,.48,26),0,0,.077),INK),
   mk(move(disc(.092,.013),0,.025,.173),IVORY),
   mk(loop(.025,.011,0,.057,.183),INK),mk(loop(.031,.013,0,.009,.183),INK)
 ],polished);
 // A 6–3 domino, ivory pips and the transverse divider with a solder pin.
 const turn=-.22, dominoParts=[mk(block(.233,.413,.057,.023),INK),mk(move(new T.BoxGeometry(.225,.008,.010),0,0,.067),IVORY),mk(move(disc(.010,.010),0,0,.076),GOLD)];
 for(const x of [-.062,.062])for(const y of [.059,.107,.154])dominoParts.push(mk(move(disc(.017,.009),x,y,.066),IVORY));
 for(const [x,y] of [[-.058,-.155],[0,-.11],[.058,-.064]])dominoParts.push(mk(move(disc(.017,.009),x,y,.066),IVORY));
 const domino=builder(dominoParts.map(({g,c})=>mk(g.rotateZ(turn),c)),polished);
 // Bevelled horse head with angled muzzle, mane and eye, rather than a font glyph.
 const knightBody=crossShape([
  [-.154,-.169],[.154,-.169],[.143,-.126],[.099,-.108],
  [.101,-.060],[.123,.005],[.116,.086],[.074,.158],
  [.038,.154],[.018,.216],[-.025,.160],[-.063,.149],[-.111,.118],
  [-.159,.067],[-.171,.002],[-.127,-.016],[-.092,.014],
  [-.042,.037],[-.005,.013],[-.024,-.037],[-.071,-.087],[-.121,-.121],
 ],.055);
 const knight=builder([
   mk(move(knightBody,0,.013,.021),IVORY),
   mk(move(block(.341,.035,.049,.011,.006),0,-.177,.018),GOLD),
   mk(move(disc(.012,.008),-.071,.110,.086),INK),
   mk(move(crossShape([[.110,.077],[.088,.119],[.049,.155],[.056,.115],[.080,.069],[.091,-.022],[.080,-.069],[.115,-.045]],.003),0,.012,.082),GOLD)
 ]);
 function makeCard(sign,angle,x,y,z){
  const black=sign==='spade', color=black?INK:RED;
  const t=(g)=>g.rotateZ(angle).translate(x,y,z);
  const center=black?tileSpade(.059):tileHeart(.065);
  const suit=black?tileSpade(.020):tileHeart(.020);
  const parts=[
   mk(t(block(.208,.302,.029,.016,.007)),IVORY),
   mk(t(move(center,.005,-.014,.038)),color),
   mk(t(move(tileRankA().scale(.53,.53,1),-.060,.101,.040)),color),
   mk(t(move(suit,-.060,.062,.038)),color),
  ];
  if(black)parts.push(mk(t(move(new T.BoxGeometry(.012,.054,.004),.005,-.061,.040)),color));
  return parts;
 }
 const cards=builder([...makeCard('heart',.27,-.072,.014,.013),...makeCard('spade',-.23,.076,-.005,.063)]);
 // Ludo die: five pips on the closest face and three on the right face.
 const dieTurn=new T.Euler(-.225,.38,-.18);
 const dieBody=block(.268,.268,.214,.041,.014).translate(0,0,-.107);
 const dieParts=[mk(dieBody,IVORY)];
 for(const [x,y] of [[-.066,-.066],[-.066,.066],[0,0],[.066,-.066],[.066,.066]]){
   dieParts.push(mk(move(disc(.016,.007),x,y,.126),INK));
 }
 for(const [u,v] of [[-.05,-.065],[0,0],[.05,.065]]){
   dieParts.push(mk(move(disc(.015,.006).rotateY(Math.PI/2),.154,v,u),INK));
 }
 const die=builder(dieParts.map(({g,c})=>mk(g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(dieTurn)).translate(0,0,.126).scale(1,1,.80),c)));
 // Bowling remains the bonus outcome: two red-striped pins and a three-hole ball.
 const bowlingParts=[];
 const pinProfile=[[0,-.148],[.039,-.148],[.052,-.125],[.063,-.086],[.060,-.038],[.041,-.008],[.026,.019],[.023,.048],[.026,.080],[.036,.109],[.034,.132],[.019,.149],[0,.153]];
 for(const [x,y,z,a] of [[.052,.043,.041,-.16],[.149,.019,.025,-.28]]){
  const build=(g)=>g.scale(1,1,.72).rotateZ(a).translate(x,y,z);
  bowlingParts.push(mk(build(new T.LatheGeometry(pinProfile.map(p=>new T.Vector2(...p)),18)),IVORY));
  for(const offset of [.047,.066])bowlingParts.push(mk(build(move(new T.CylinderGeometry(.0255,.0255,.011,18),0,offset,0)),RED));
 }
 bowlingParts.push(mk(move(ball(.108,.68,20),-.095,-.073,.083),JADE));
 for(const [x,y] of [[-.134,-.048],[-.097,-.026],[-.077,-.053]])bowlingParts.push(mk(move(disc(.014,.007),x,y,.149),INK));
 const bowling=builder(bowlingParts,polished);
 return {chip:pool,bolt:domino,crown:knight,gem:cards,star:die,bonus:bowling};
}

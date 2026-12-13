import * as T from 'three';

// Original lettering in a single existing 256×48 logical slot. The brass
// points and the lettering are our interpretation, not a copied logo.
export function drawWestSign(ctx:CanvasRenderingContext2D,x:number,y:number) {
  ctx.save();
  ctx.translate(x+128,y+24);
  ctx.scale(.66,1);
  ctx.fillStyle='#e1bf85';
  for(const side of [-1,1]){
    ctx.fillRect(side*153-30,-1,60,2);
    ctx.fillRect(side*164-19,4,38,1.5);
    ctx.save();
    ctx.translate(side*114,0);
    ctx.rotate(Math.PI/4);
    ctx.fillRect(-3,-3,6,6);
    ctx.restore();
  }
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='bold 23px Arial';
  ctx.fillText('B A R',-70,2,57);
  ctx.fillStyle='#fff2d6';
  ctx.font='bold 36px Georgia, serif';
  ctx.fillText('W E S T',36,2,125);
  ctx.restore();
}

const iron=0x273438, cane=0xc89c61, brass=0xc39b64, linen=0xf6efdf;
const woods=[0x95623e,0xc38c56,0xbd7d4d,0x985e35,0xb8804e];
const greens=[0x426039,0x829847,0x2d4c33,0x537540,0xa1ac51];

// One static, vertex-coloured draw, made on first approach only. The shade
// ribs, chair frames and crockery share a material even at walking distance.
export function createWestTerrace(){
  // Bake repeated details directly from a few indexed templates. This avoids
  // creating a scene node and a geometry per slat, rib or leaf on approach.
  const positions:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[];
  const tint=new T.Color(),vertex=new T.Vector3();
  const transform=new T.Matrix4(),normal=new T.Matrix3(),angles=new T.Euler();
  const unitBox=new T.BoxGeometry(),leaf=new T.SphereGeometry(1,5,4);
  const handle=new T.TorusGeometry(.017,.005,4,9),leg=new T.CylinderGeometry(.014,.021,.552,6);
  function add(geo:T.BufferGeometry,color:number,x:number,y:number,z:number,
               pitch=0,roll=0,w=1,h=1,d=1,yaw=0){
    transform.makeRotationFromEuler(angles.set(pitch,yaw,roll,'YZX')).scale(vertex.set(w,h,d)).setPosition(x,y,z);
    normal.getNormalMatrix(transform);
    const {r,g,b}=tint.setHex(color);
    const offset=positions.length/3;
    for(let i=0;i<geo.attributes.position.count;i++){
      vertex.fromBufferAttribute(geo.attributes.position,i).applyMatrix4(transform);
      positions.push(vertex.x,vertex.y,vertex.z);
      vertex.fromBufferAttribute(geo.attributes.normal,i).applyNormalMatrix(normal);
      normals.push(vertex.x,vertex.y,vertex.z);
      colors.push(r,g,b);
    }
    const index=geo.index!;
    for(let i=0;i<index.count;i++)indices.push(offset+index.getX(i));
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,pitch=0)=>
    add(unitBox,color,x,y,z,pitch,0,w,h,d);
  const turn=(x:number,y:number,z:number,r:number,b:number,h:number,color:number,n=10)=>
    add(new T.CylinderGeometry(r,b,h,n),color,x,y,z);
  const sail=new T.CylinderGeometry(.045,1.16,.19,4,1,true,0,Math.PI/6);
  const skirt=new T.CylinderGeometry(1.16,1.16,.066,4,1,true,0,Math.PI/6);
  const binding=new T.CylinderGeometry(1.16,1.16,.015,4,1,true,0,Math.PI/6);
  const rib=new T.CylinderGeometry(.008,.014,1.18,5).rotateX(Math.PI/2+.172);
  for(let j=0;j<5;j++){
    const dip=.027*Math.sin(j*Math.PI/4);
    skirt.attributes.position.setY(j+5,-.033-dip);
    binding.attributes.position.setY(j,.0075-dip);
    binding.attributes.position.setY(j+5,-.0075-dip);
  }
  const z=1.865;
  function shade(x:number) {
    turn(x,.994,z,.024,.036,2.242,linen);
    turn(x,2.199,z,.066,.052,.337,linen);
    turn(x,2.375,z,.042,.079,.06,brass);
    // Alternating canvas sails, a bound scalloped edge and exposed ribs.
    const step=Math.PI/6;
    for(let i=0;i<12;i++){
      const a=i*step, s=Math.sin(a),c=Math.cos(a);
      add(sail,i%2?0xe7dac1:0xf2e6ca,x,2.274,z,0,0,1,1,1,a);
      add(skirt,0xe4d5b9,x,2.146,z,0,0,1,1,1,a);
      add(binding,0x465c52,x,2.106,z,0,0,1,1,1,a);
      add(rib,linen,x+s*.57,2.257,z+c*.57,0,0,1,1,1,a);
    }
  }
  function chair(x:number,side:number){
    const cz=z+side*.634;
    for(const u of [-1,1]){
      for(const v of [-1,1]){
        add(leg,iron,x+u*.188,.143,cz+v*.181,-v*.08,u*.082);
      }
      box(x+u*.205,.646,cz+side*.206,.029,.488,.031,iron,side*.146);
      box(x+u*.225,.532,cz-.089*side,.024,.244,.027,iron);
      box(x+u*.225,.648,cz+side*.045,.043,.031,.363,cane);
    }
    box(x,.404,cz,.473,.046,.436,iron);
    box(x,.452,cz,.435,.055,.407,0xc2a077);
    // The vertical cane alternates in front of and behind the horizontal
    // slats. It reads as a woven back without another transparency pass.
    for(let i=-4;i<=4;i++){
      box(x+i*.043,.72,cz+side*(.216+(i%2?.019:-.019)),.017,.288,.015,
        i%2?0xd6ba88:0x996744,side*.146);
    }
    for(let i=0;i<6;i++){
      box(x,.601+i*.048,cz+side*(.199+i*.007),.43,.039,.036,i%2?0xa27549:cane,side*.146);
    }
  }
  function table(x:number) {
    turn(x,-.06,z,.194,.238,.12,iron);
    turn(x,.348,z,.04,.066,.703,iron);
    turn(x,.658,z,.174,.059,.074,iron);
    box(x,.696,z,.59,.056,.59,iron);
    for(let i=0;i<7;i++)box(x,.738,z+(i-3)*.094,.665,.04,.089,woods[i%woods.length]);
    turn(x,.765,z,.052,.056,.018,brass);
    for(const side of [-1,1]){
      const sx=x+side*.135,sz=z+side*.196;
      turn(sx,.766,sz,.078,.065,.014,linen);
      turn(sx,.801,sz,.041,.03,.058,linen);
      turn(sx,.83,sz,.034,.034,.002,0x523020);
      add(handle,linen,sx+.044,.802,sz);
      const gx=x-side*.066;
      // Water tumblers, chamfered rims and a folded napkin beside each cup.
      turn(gx,.761,sz,.052,.052,.005,brass,8);
      turn(gx,.819,sz,.036,.029,.112,0x93b1b0,8);
      turn(gx,.878,sz,.037,.036,.007,0xd0dfd7,8);
      turn(gx,.883,sz,.031,.031,.004,0x48626b,8);
      box(x-side*.201,.764,sz,.129,.009,.161,linen);
      box(x-side*.201,.771,sz+.04*side,.134,.005,.011,0x54736c);
    }
  }
  function planter(x:number,center:number) {
    box(x,.108,center,.432,.456,.85,0xe0dfd6);
    box(x,.336,center,.461,.042,.88,0xeee9de);
    box(x,.357,center,.388,.017,.818,0x473a30);
    for(let i=-4;i<=4;i++){
      box(x+i*.045,.146,center+.428,.018,.306,.022,0xc4c0b4);
    }
    // A few flowers break the repeated foliage along the pavement rail.
    for(let i=0;i<6;i++){
      add(leaf,[0xc55350,0xf4d2c5,0xd77d53][i%3],x+.084*Math.cos(i*5),
        .727+.073*Math.sin(i*4),center-.309+i*.12,.18,-.21,.06,.053,.061);
    }
    for(let i=0;i<22;i++){
      const a=i*2.4, s=Math.sin(a),c=Math.cos(a);
      add(leaf,greens[i%5],x+s*.099,.486+.064*(i%3),center-.31+(i%7)*.101+c*.034,c*.572,-s*.523,.071,.176+.018*(i%4),.082);
    }
  }

  for(const side of [-1,1]){
    const x=side*1.21;
    shade(x);
    chair(x,-1);
    chair(x,1);
    table(x);
    planter(side*2.052,1.59);
    planter(side*2.052,2.514);
    // The glazed shopfront stays behind this fluted brass wall lamp and
    // upright dark menu frame. The central path is unobstructed.
    const end=side*2.287;
    box(end,1.874,.306,.116,.442,.121,iron);
    box(end,1.87,.374,.084,.358,.047,0xffe3a9);
    for(const y of [1.67,1.89,2.073])box(end,y,.373,.143,.027,.091,brass);
    const mx=side*1.968;
    box(mx,.995,.53,.063,1.161,.07,iron);
    box(mx,.042,.53,.318,.091,.253,iron);
    box(mx,1.373,.533,.482,.659,.059,brass);
    box(mx,1.373,.57,.426,.613,.024,0x1a3330);
    for(let i=0;i<7;i++){
      box(mx-.037,1.53-i*.065,.585,i%2?.163:.231,.012,.009,linen);
      box(mx+.139,1.53-i*.065,.585,.048,.012,.009,cane);
    }
    box(mx,1.617,.586,.222,.024,.01,brass);
    // Brass pull standoffs, glazed door rails and timber side panels.
    for(const y of [.942,1.414])box(side*.093,y,.188,.034,.034,.085,brass);
    box(side*.326,.196,.18,.593,.139,.036,brass);
    for(let i=0;i<16;i++)box(side*(.718+i*.094),.274,.186,.076,.386,.071,woods[i%5]);
    box(side*1.434,.477,.187,1.528,.038,.148,brass);
    box(side*1.434,2.253,.191,1.528,.045,.054,iron);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Tirana:Bar West · terrace';
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

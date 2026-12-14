import * as T from 'three';
import {WEST_TABLES} from './boulevardBusinesses.mjs';
import {finishes,westFabric,type Finish} from './westFabric';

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

// One static shell and an instanced set of tables use the same close atlas.
export function createWestTerrace(){
  // Bake repeated details directly from a few indexed templates. This avoids
  // creating a scene node and a geometry per slat, rib or leaf on approach.
  const positions:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[],uv:number[]=[];
  const texture=westFabric();
  let setting:T.Matrix4|undefined;
  const tint=new T.Color(),vertex=new T.Vector3();
  const transform=new T.Matrix4(),normal=new T.Matrix3(),angles=new T.Euler();
  const unitBox=new T.BoxGeometry(),face=new T.PlaneGeometry();
  // The baked gradient darkens contact points without additional shadow
  // maps, lights, decals or transparent geometry on the street.
  const occlusion=new Map<T.BufferGeometry,(index:number)=>number>();
  const handle=new T.TorusGeometry(.017,.005,4,9),leg=new T.CylinderGeometry(.014,.021,.552,6);
  function add(geo:T.BufferGeometry,color:number,x:number,y:number,z:number,
               pitch=0,roll=0,w=1,h=1,d=1,yaw=0,finish:Finish='white'){
    transform.makeRotationFromEuler(angles.set(pitch,yaw,roll,'YZX')).scale(vertex.set(w,h,d)).setPosition(x,y,z);
    if(setting) transform.premultiply(setting);
    normal.getNormalMatrix(transform);
    const [l,t,width,height]=finishes[finish];
    const {r,g,b}=tint.setHex(color);
    const offset=positions.length/3,shadeAt=occlusion.get(geo);
    for(let i=0;i<geo.attributes.position.count;i++){
      vertex.fromBufferAttribute(geo.attributes.position,i).applyMatrix4(transform);
      positions.push(vertex.x,vertex.y,vertex.z);
      vertex.fromBufferAttribute(geo.attributes.normal,i).applyNormalMatrix(normal);
      normals.push(vertex.x,vertex.y,vertex.z);
      const light=shadeAt?shadeAt(i):1;
      colors.push(r*light,g*light,b*light);
      const u=(l+geo.attributes.uv.getX(i)*width)/512;
      const v=1-(t+(1-geo.attributes.uv.getY(i))*height)/512;
      uv.push(Math.round(u*65535),Math.round(v*65535));
    }
    const index=geo.index!;
    for(let i=0;i<index.count;i++)indices.push(offset+index.getX(i));
  }
  const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,pitch=0,finish:Finish='white')=>
    add(unitBox,color,x,y,z,pitch,0,w,h,d,0,finish);
  const turn=(x:number,y:number,z:number,r:number,b:number,h:number,color:number,n=10,finish:Finish='white')=>
    add(new T.CylinderGeometry(r,b,h,n),color,x,y,z,0,0,1,1,1,0,finish);
  const arch=(points:T.Vector3[],radius:number,n=7)=>
    new T.TubeGeometry(new T.CatmullRomCurve3(points),n,radius,5);
  const sail=new T.CylinderGeometry(.045,1.16,.19,4,3,true,0,Math.PI/6);
  const skirt=new T.CylinderGeometry(1.16,1.16,.066,4,1,true,0,Math.PI/6);
  const binding=new T.CylinderGeometry(1.16,1.16,.015,4,1,true,0,Math.PI/6);
  const rib=new T.CylinderGeometry(.008,.014,1.18,5).rotateX(Math.PI/2+.172);
  for(let j=0;j<5;j++){
    const dip=.027*Math.sin(j*Math.PI/4);
    // Slight sag between the stitched seams and curved radial ribs.
    for(let row=1;row<=3;row++){
      const i=row*5+j;
      sail.attributes.position.setY(i,sail.attributes.position.getY(i)-dip*row/3-.012*Math.sin(row*Math.PI/3));
    }
    skirt.attributes.position.setY(j,.033-dip);
    skirt.attributes.position.setY(j+5,-.033-dip);
    binding.attributes.position.setY(j,.0075-dip);
    binding.attributes.position.setY(j+5,-.0075-dip);
  }
  occlusion.set(sail,i=>.75+.25*(i%5>0&&i%5<4?1:.25));
  sail.computeVertexNormals();
  skirt.computeVertexNormals();
  binding.computeVertexNormals();
  function shade(x:number) {
    const z=5.79;
    turn(x,.994,z,.024,.036,2.242,linen);
    turn(x,2.199,z,.066,.052,.337,linen);
    turn(x,2.375,z,.042,.079,.06,brass);
    // Alternating canvas sails, a bound scalloped edge and exposed ribs.
    setting=new T.Matrix4().makeScale(1.44,1,1.44).setPosition(-.44*x,0,-.44*z);
    const step=Math.PI/6;
    for(let i=0;i<12;i++){
      const a=i*step, s=Math.sin(a),c=Math.cos(a);
      add(sail,i%2?0xe9dec3:0xfff4df,x,2.274,z,0,0,1,1,1,a,'canvas');
      add(skirt,texture?0xffffff:0xe4d5b9,x,2.146,z,0,0,1,1,1,a,'valance');
      add(binding,0x465c52,x,2.106,z,0,0,1,1,1,a);
      add(rib,linen,x+s*.57,2.257,z+c*.57,0,0,1,1,1,a);
    }
    setting=undefined;
  }
  // A woven panel follows the bowed top rail. Both faces share the
  // opaque furniture pass.
  const wicker=new T.PlaneGeometry(.406,.309,8,2);
  const cp=wicker.attributes.position;
  for(let i=0;i<cp.count;i++){
    const bend=1-(cp.getX(i)/.203)**2;
    // Ease the top corners into the bent tubing.
    const cut=Math.max(0,.22-bend)*wicker.attributes.uv.getY(i)**3;
    cp.setXYZ(i,cp.getX(i)*(1-cut*.18),cp.getY(i)+bend*.021*wicker.attributes.uv.getY(i)-cut*.125,.043*bend);
  }
  wicker.computeVertexNormals();
  occlusion.set(wicker,i=>.75+.25*Math.sin(wicker.attributes.uv.getX(i)*Math.PI));
  const frame=arch([new T.Vector3(-.21,.4,.17),new T.Vector3(-.21,.84,.235),
    new T.Vector3(-.176,.89,.252),new T.Vector3(0,.909,.282),
    new T.Vector3(.176,.89,.252),new T.Vector3(.21,.84,.235),new T.Vector3(.21,.4,.17)],.017,13);
  const arm=arch([new T.Vector3(0,.393,-.129),new T.Vector3(0,.612,-.129),
    new T.Vector3(0,.651,-.096),new T.Vector3(0,.644,.206)],.016,6);
  function chair(x:number,z:number,side:number){
    // Different angles and pull-out distances keep the two bays lived in.
    // Every part including the back and armrests shares the same pivot.
    const cz=z+side*(x*side>0?.703:.621);
    setting=new T.Matrix4().makeRotationY((side===1?0:Math.PI)+(x>0?.123:-.095)*side)
      .setPosition(x,.001,cz);
    for(const u of [-1,1]){
      for(const v of [-1,1]){
        add(leg,iron,u*.188,.143,v*.181,-v*.08,u*.082);
      }
      add(arm,iron,u*.212,0,0);
      box(u*.212,.66,.02,.043,.026,.28,cane,.02,'wood');
      box(u*.181,.221,0,.021,.017,.368,iron);
    }
    add(frame,iron,0,0,0);
    add(wicker,texture?0xffffff:cane,0,.721,.218,.146,0,1,1,1,0,'cane');
    box(0,.567,.197,.406,.022,.037,iron,.146);
    box(0,.414,0,.456,.048,.429,iron);
    box(0,.456,0,.435,.05,.404,texture?0xffffff:0x28584c,0,'cushion');
    setting=undefined;
  }
  function table(x:number,z:number) {
    turn(x,-.028,z,.194,.238,.12,iron);
    turn(x,.348,z,.04,.066,.703,iron);
    turn(x,.658,z,.174,.059,.074,iron);
    box(x,.696,z,.59,.056,.59,iron);
    for(let i=0;i<7;i++)box(x,.738,z+(i-3)*.094,.665,.04,.089,woods[(i+(x>0?1:4))%woods.length],0,'wood');
    turn(x,.765,z,.052,.056,.018,brass);
    for(const side of [-1,1]){
      const sx=x+side*.135,sz=z+side*.196;
      turn(sx,.766,sz,.078,.065,.014,linen);
      const milk=x*side>0;
      turn(sx,.801,sz,milk?.049:.041,.03,.058,linen);
      turn(sx,.83,sz,milk?.044:.034,.034,.002,milk&&texture?0xffffff:0x523020,12,milk?'crema':'white');
      // Demitasse spoon resting against the saucer rim.
      box(sx-.055,.777,sz,.008,.006,.113,0xafb8b3);
      turn(sx-.055,.777,sz-.051,.013,.013,.005,0xc0c9bf,8);
      add(handle,linen,sx+.044,.802,sz);
      const gx=x-side*.066;
      // Water tumblers, chamfered rims and a folded napkin beside each cup.
      turn(gx,.761,sz,.052,.052,.005,brass,8);
      turn(gx,.819,sz,.036,.029,.112,texture?0xffffff:0x93b1b0,12,'glass');
      turn(gx,.878,sz,.037,.036,.007,0xe6efe9,12);
      turn(gx,.882,sz,.031,.031,.004,0x59838a,12);
      if(x<0 && side>0){
        add(unitBox,linen,x-.212,.764,sz,0,0,.156,.011,.208,.07);
        add(face,linen,x-.212,.77,sz,-Math.PI/2,0,.156,.206,1,.07,'paper');
      } else {
        box(x-side*.201,.764,sz,.129,.009,.161,linen);
        box(x-side*.201,.771,sz+.04*side,.134,.005,.011,0x54736c);
        add(unitBox,linen,x-side*.201,.772,sz-side*.022,0,0,.077,.008,.039,.231);
        add(face,linen,x-side*.201,.777,sz-side*.022,-Math.PI/2,0,.077,.039,1,.231,'sugar');
      }
    }
  }
  // Folded blades have a single tip, two ridged cross-sections and
  // darker roots. Each six-triangle strip reads on both sides.
  const blade=new T.BufferGeometry();
  blade.setAttribute('position',new T.Float32BufferAttribute([
    0,1,.655,
    -.5,.5,.152,0,.5,.197,.5,.5,.152,
    -.14,0,0,0,0,.045,.14,0,0
  ],3));
  blade.setAttribute('uv',new T.Float32BufferAttribute([.5,1,0,.5,.5,.5,1,.5,0,0,.5,0,1,0],2));
  blade.setIndex([0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,3,5,6]);
  blade.computeVertexNormals();
  occlusion.set(blade,i=>.39+.73*blade.attributes.uv.getY(i));
  // Five petals cup towards a warmer centre.
  const bloom=new T.CircleGeometry(1,10);
  const petal=bloom.attributes.position;
  for(let i=1;i<petal.count;i++){
    const r=i%2?.57:1;
    petal.setXYZ(i,petal.getX(i)*r,petal.getY(i)*r,r*.41);
  }
  bloom.computeVertexNormals();
  occlusion.set(bloom,i=>!i?1.6:i%2?.78:1.1);
  function planter(x:number,center:number) {
    box(x,.108,center,.432,.456,.85,0xe3e1d9,0,'stone');
    box(x,.336,center,.461,.042,.88,0xeee9de);
    box(x,.357,center,.388,.017,.818,0x473a30);
    const phase=(x+center)*6.7;
    for(let i=0;i<6;i++){
      const a=phase+i*2.4, sx=x+.062*Math.cos(a), sz=center-.26+i*.104;
      for(let j=0;j<9;j++){
        const angle=a+j*2.4;
        const h=.24+.131*(.5+.5*Math.sin(i*3.6+j+phase));
        add(blade,greens[(i+j)%5],sx+.064*Math.sin(angle),.344,sz+.05*Math.cos(angle),
          -.163+.22*Math.sin(i+j),0,.097,h,.27,angle);
      }
      const fy=.659+.058*Math.sin(a);
      box(sx,(fy+.35)/2,sz,.008,fy-.35,.008,greens[0]);
      for(let j=0;j<3;j++){
        const twist=a+j*2.1;
        add(bloom,[0xd94e43,0xfce3bc,0xf09565][(i+j)%3],sx+.025*Math.sin(twist),
          fy+.011*j,sz+.025*Math.cos(twist),-.439-.25*j,-.21,.048,.046,.037,twist);
      }
    }
  }

  function bake(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute('uv',new T.Uint16BufferAttribute(uv,2,true));
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    positions.length=normals.length=colors.length=uv.length=indices.length=0;
    return geometry;
  }

  // Two settings with different crockery, pull-out and newspaper details.
  // Each side of each of the three rows reuses this pair in a single draw.
  for(const x of [-.87,.87]){
    chair(x,0,-1);
    chair(x,0,1);
    table(x,0);
  }
  const pair=bake();
  // Stitched, pitched awning with an exposed leading beam and bound hem.
  for(let i=0;i<12;i++){
    const x=(i-5.5)*.75;
    box(x,2.559,2.079,.75,.043,3.812,i%2?0xf3e6cc:linen,.059,'canvas');
    box(x,2.354,3.98,.75,.193,.036,texture?0xffffff:linen,0,'valance');
    if(i%3===0)box(x-.375,2.502,2.079,.043,.073,3.81,iron,.059);
  }
  box(4.485,2.502,2.079,.043,.073,3.81,iron,.059);
  box(0,2.448,3.892,9,.079,.068,iron);
  // Paving joints mark the clear entrance between the two banks of tables.
  for(let i=0;i<9;i++)box(0,0,.37+i*.837,9.1,.006,.012,0x8e8676);
  for(let i=-5;i<=5;i++)box(i*.837,0,3.739,.012,.006,7.314,0x8e8676);

  for(const side of [-1,1]){
    shade(side*2.19);
    for(const z of [1.47,3.21,5.02,6.76])planter(side*4.19,z);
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
    if(texture) add(face,linen,mx,1.373,.583,0,0,.426,.613,1,0,side<0?'cafe':'bar');
    else {
      // Geometry-only clients retain the original chalk-line silhouette.
      for(let i=0;i<7;i++){
        box(mx-.037,1.53-i*.065,.585,i%2?.163:.231,.012,.009,linen);
        box(mx+.139,1.53-i*.065,.585,.048,.012,.009,cane);
      }
      box(mx,1.617,.586,.222,.024,.01,brass);
    }
    // Brass pull standoffs, glazed door rails and timber side panels.
    for(const y of [.942,1.414])box(side*.093,y,.188,.034,.034,.085,brass);
    box(side*.326,.196,.18,.593,.139,.036,brass);
    for(let i=0;i<16;i++)box(side*(.718+i*.094),.274,.186,.076,.386,.071,woods[i%5],0,'wood');
    box(side*1.434,.477,.187,1.528,.038,.148,brass);
    box(side*1.434,2.253,.191,1.528,.045,.054,iron);
  }
  const geometry=bake();
  const material=new T.MeshStandardMaterial({map:texture,vertexColors:true,roughness:.74,side:T.DoubleSide});
  if(texture) material.addEventListener('dispose',()=>texture.dispose());
  const mesh=new T.Mesh(geometry,material);
  const tables=new T.InstancedMesh(pair,material,WEST_TABLES.length/2);
  tables.name='Tirana:Bar West · seating';
  for(let i=0;i<WEST_TABLES.length;i+=2){
    const a=WEST_TABLES[i],b=WEST_TABLES[i+1];
    tables.setMatrixAt(i/2,transform.makeTranslation((a.x+b.x)/2,0,a.z));
  }
  tables.castShadow=tables.receiveShadow=true;
  mesh.add(tables);
  geometry.addEventListener('dispose',()=>{tables.dispose();pair.dispose();});
  mesh.name='Tirana:Bar West · terrace';
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

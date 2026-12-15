import * as T from 'three';
import {Exterior,face,type Face} from './CentralArchitecture';

// Local coordinates of tools/blender/tirana_landmark_rebuild.py after Z-up
// conversion. Both asset tiers share this frame, including the courtyard.
const marble=0xeee7d9,sand=0xc9bca8,shade=0x8c8275,slate=0x50606a;

function tympanum(o:Exterior,f:Face,x:number,width:number){
  // Slightly pointed masonry surround, with an inset shoulder at the spring.
  const spring=14.32;
  const point=(i:number,r:number,rise:number,out:number)=>{
    const t=i*Math.PI/16;
    return f(x+Math.cos(t)*r,spring+Math.sin(t)*rise*(1-.12*Math.abs(Math.cos(t))),out);
  };
  for(let i=0;i<16;i++){
    const r=width*.5;
    o.quad(sand,point(i,r,5.05,.23),point(i+1,r,5.05,.23),point(i+1,r-.32,4.74,.23),point(i,r-.32,4.74,.23));
    o.quad(shade,point(i,r-.32,4.74,.23),point(i+1,r-.32,4.74,.23),point(i+1,r-.32,4.74,.025),point(i,r-.32,4.74,.025));
  }
  for(let j=-2;j<=2;j++){
    const u=x+width*.118*j;
    const bay:Face=(dx,y,d)=>f(u+dx,y,d);
    const top=17.8-.25*j*j;
    o.arch(bay,sand,.76,15.28,top,.034,6);
    o.arch(bay,slate,.62,15.35,top,.053,6);
    // Small lights read as pale perforated screens over dark cavities.
    for(let k=0;k<3;k++)o.pane(bay,marble,(k-1)*.354,(top+15.35)/2,.105,top-15.32,.073);
    for(let y=15.61;y<top;y+=.44)o.pane(bay,marble,0,y,1.25,.095,.075);
  }
  for(let j=-3;j<=3;j++){
    const bay:Face=(dx,y,d)=>f(x+j*width*.115+dx,y,d);
    o.arch(bay,shade,.35,14.36,14.56,.041,4);
    o.pane(bay,marble,0,14.64,.068,.54,.063);
  }
}

/** One near-only colour batch, attached to the same pivot as the two GLBs.
 * No new external request or geometry ownership on the streaming callbacks. */
export function namazgjaStonework(){
  const o=new Exterior();
  for(const sign of [-1,1]){
    const walls=[
      {edge:face({x:0,z:14+sign*18,nx:0,nz:sign}),w:41},
      {edge:face({x:sign*20.5,z:14,nx:sign,nz:0}),w:36},
    ];
    for(const {edge,w} of walls){
      for(const side of [-1,1])tympanum(o,edge,side*w/4,w*.421);
      o.ledge(edge,sand,0,14.23,w,.16,.31);
      o.ledge(edge,marble,0,19.72,w,.17,.35);
      o.ledge(edge,sand,0,17,1.79,5.57,.28);
      o.ledge(edge,marble,0,17,1.64,5.63,.36);
      o.ledge(edge,slate,0,19.71,1.96,.16,.56);
    }
    // Silver-grey drip edges and sills follow the existing window rhythm.
    const flank=face({x:sign*27.5,z:0,nx:sign,nz:0});
    for(const y of [5.45,9.96])o.ledge(flank,sand,0,y,74,.18,.22);
    for(let z=29;z>=-27;z-=7){
      const u=-sign*z;
      if(Math.abs(z+7)<2.2)continue;
      for(const y of [1.2,6.7]){
        o.ledge(flank,sand,u,y-.14,2.09,.24,.48);
        o.ledge(flank,marble,u,y-.055,2.19,.1,.52);
        for(const dx of [-.44,.44])o.pane(flank,sand,u+dx,y+1.13,.046,2.25,.47);
        for(const dy of [.62,1.82])o.pane(flank,sand,u,y+dy,1.59,.044,.47);
      }
    }
  }
  // The four original corner cupolas sit 1.5 m above the lower roof.
  // Seat their rims on solid drums, plus the exposed arcs of the four
  // tiered half-domes. The latter only need faces outside the upper box.
  const drum=(x:number,z:number,r:number,top:number)=>{
    const point=(i:number,y:number):[number,number,number]=>{
      const a=i*Math.PI/12;
      return [x+r*Math.sin(a),y,z+r*Math.cos(a)];
    };
    for(let i=0;i<24;i++){
      const hidden=(p:number[])=>Math.abs(p[0])<20.46&&Math.abs(p[2]-14)<17.96;
      if(hidden(point(i,top))&&hidden(point(i+1,top)))continue;
      o.quad(marble,point(i,14.08),point(i+1,14.08),point(i+1,top),point(i,top));
    }
  };
  for(const x of [-18,18])for(const z of [-1,29])drum(x,z,5.16,15.8);
  for(const [x,z] of [[-15,14],[15,14],[0,-1],[0,29]])drum(x,z,9.06,18.7);
  // The old top tread ends at z=40.2, the foundation at 39. Join it to
  // the existing door, staying inside the stair width on every side.
  const door=face({x:0,z:37,nx:0,nz:1});
  o.ledge(door,sand,0,.62,13,1.24,3.23);
  o.ledge(door,marble,0,1.24,13,.06,3.26);
  for(const side of [-1,1]){
    // The flanking lights at +/-3m remain clear of the leaves and jambs.
    const u=side*1.04;
    for(const y of [2.17,4.04]){
      o.pane(door,0x572f21,u,y,1.68,1.58,.715);
      o.pane(door,0x834b34,u,y,1.49,1.39,.725);
    }
    o.ledge(door,0xc59f5b,side*.21,2.63,.081,.75,.812,.70);
  }
  for(const y of [6.42,11.53])o.ledge(door,sand,0,y,54.9,.18,.28);
  // Keep the middle clear of the carved door at z=37.78.
  for(let x=-21;x<=21;x+=6){
    for(const y of [1.3,7.6])o.ledge(door,sand,x,y-.08,2.5,.16,.44);
  }

  const positions:number[]=[],normals:number[]=[],colors:number[]=[];
  o.finish((hex,g)=>{
    const c=new T.Color(hex),p=g.getAttribute('position'),n=g.getAttribute('normal');
    for(let i=0;i<p.count;i++){
      positions.push(p.getX(i),p.getY(i),p.getZ(i));
      normals.push(n.getX(i),n.getY(i),n.getZ(i));
      colors.push(c.r,c.g,c.b);
    }
    g.dispose();
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.83}));
  mesh.name='Namazgja · pierced stone and entrance landing';
  mesh.receiveShadow=true;
  return mesh;
}

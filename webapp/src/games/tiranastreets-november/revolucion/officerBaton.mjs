import * as T from 'three';
const {smoothstep} = T.MathUtils;

// The index-to-little-finger line and the knuckle centre are measured in
// wristR space. Both officer GLBs use this hand, including the thumb.
const shaft=new T.Vector3(-.56,.315,-.765).normalize();
const side=new T.Vector3(.042,1,.085).cross(shaft).normalize();
const grip=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
  side,shaft,new T.Vector3().crossVectors(side,shaft)
));

// One lathed profile, shared by all three uniform pools. The origin is in
// the middle of the fluted grip. The shaft ends in a rounded rubber cap.
export function createOfficerBaton() {
  const profile=[
    [0,-.111],[.021,-.109],[.026,-.103],[.026,-.089],[.019,-.082]
  ];
  for (let i=0;i<10;i++) {
    const h=-.079+i*.014;
    profile.push([.018,h],[.020,h+.004],[.020,h+.009]);
  }
  profile.push([.02,.064],[.031,.071],[.031,.084],[.024,.089],[.022,.103],
    [.022,.131],[.022,.134],[.022,.142],[.022,.145],[.020,.468],[.020,.471],[.020,.482],[.020,.485],[.019,.492],[.014,.501],[0,.506]);
  const shape=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),12);
  const p=shape.getAttribute('position');
  const colors=new Float32Array(3*p.count), tint=new T.Color();
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    tint.set(y>.132 && y<.144 || y>.469 && y<.484 ? 0x8c9aa4 :
      y>.088 ? 0x242830 : y>.067 || y<-.08 ? 0x414955 : 0x14171d).toArray(colors,3*i);
  }
  shape.setAttribute('color',new T.BufferAttribute(colors,3));
  const mesh=new T.Mesh(shape,new T.MeshPhongMaterial({vertexColors:true,shininess:24,specular:0x41474f}));
  mesh.name='Police · rubber baton';
  mesh.position.set(.023,.096,-.017);
  mesh.quaternion.copy(grip);
  mesh.visible=false;
  return mesh;
}

// Absolute action time keeps the swing in phase after pausing or borrowing
// a different rig. Lead with the elbow, rotate the grip through the contact
// arc and fold it back toward the hip over the original recovery window.
export function batonFrame(out,action,calm) {
  const {age,wind,active,follow,recovery}=action;
  const draw=smoothstep(age,0,.73*wind);
  const swing=smoothstep(age,.74*wind,wind+active);
  const through=smoothstep(age,wind+.39*active,wind+active+.55*follow);
  const back=smoothstep(age,wind+active,wind+active+follow+.57*recovery);
  const reach=smoothstep(age,.68*wind,wind+.51*active)*(1-through);
  const coil=draw*(1-swing);
  const end=through*(1-back);
  const motion=calm ? .32 : 1;
  out.x=.287+motion*(.194*coil-.127*reach-.227*end);
  out.y=1.11+.21*draw*(1-back)+motion*(.318*coil-.14*end);
  out.z=-.255+.094*coil-.328*reach-.12*end;
  out.pitch=-.34+motion*.75*coil-1.19*reach-1.76*end;
  // Shift only the committed Career swing. The grip stays in the hand,
  // and all variants meet the same recovery pose without a wrist snap.
  if (action.batonZone) {
    const leg=action.batonZone==='leg', head=action.batonZone==='head';
    out.y+=reach*(leg ? -.46 : head ? .045 : -.2);
    out.pitch-=reach*(leg ? .92 : head ? 0 : .265);
  }
  out.yaw=-.12+motion*(.33*reach+.99*end);
  out.roll=motion*(-.47*coil+.12*reach+.28*end);
  out.turn=motion*(-.76*coil+.58*reach+.83*end);
  out.show=smoothstep(age,.025*wind,.45*wind)*(1-smoothstep(age-wind-active-follow,.32*recovery,.91*recovery));
  return out;
}

import * as T from 'three';

export const PYRAMID_TPG_ICON='/assets/icons/file_00000000efd081f78539cff614489f91.png';
export const PYRAMID_TPG_RANGE=650;

/** A fixed, upright four-face rooftop sign, not a screen-space marker. */
export function pyramidRoofSign(icon:T.Texture){
  const sign=new T.Group();
  sign.name='Pyramid: upright TonPlayGram rooftop icon';
  const base=new T.Mesh(new T.BoxGeometry(.55,7.4,.55),
    new T.MeshStandardMaterial({color:'#29343b',roughness:.7,metalness:.3}));
  base.position.y=22.5; sign.add(base); // foot stays on the existing 18.8 m deck
  const housing=new T.Mesh(new T.BoxGeometry(5.79,5.79,5.79),base.material);
  housing.position.y=26.4;sign.add(housing);
  const face=new T.PlaneGeometry(5.8,5.8);
  const material=new T.MeshBasicMaterial({map:icon,transparent:true,alphaTest:.35,depthWrite:true,depthTest:true,
    side:T.FrontSide,toneMapped:false});
  for(let i=0;i<4;i++){
    const yaw=i*Math.PI/2;
    const side=new T.Mesh(face,material);
    side.position.set(Math.sin(yaw)*2.92,26.4,Math.cos(yaw)*2.92);
    side.rotation.y=yaw;
    sign.add(side);
  }
  return sign;
}

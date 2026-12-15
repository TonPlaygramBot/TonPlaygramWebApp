import {Box3, BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3} from 'three';

// Art aliases only. Keep the game catalogue, economy, item keys and stats intact.
// Only use existing locally credited assets. The original files remain available
// for offline fallback and to the other games that share this catalogue.
const appearances:Readonly<Record<string,string>>=Object.freeze({
  polyShotgun01Attack:'shotgun',
  polyShotgun02Attack:'shotgun',
  polyShotgun03Attack:'shotgun',
  polySawedOff01Attack:'shotgun',
  polyPistol01Attack:'makarovAttack',
  polyRevolver01Attack:'smith',
  polyRevolver02Attack:'smith',
  polySmg01Attack:'vityazAttack',
  polyAssaultRifle01Attack:'adaptiveCombatRifleAttack',
});
export function avatarArtwork(model:string) {
  return Object.hasOwn(appearances,model) ? appearances[model] : model;
}

// The remaining rigid, untextured props have per-surface colour groups but no
// UVs. Bake a deterministic finish at load time on their private geometry.
// Colour interpolation adds no shader patches, new textures or draw calls.
const finishes:Record<string,number>={
  Black:0x23272f, Grey:0x737981, DarkMetal:0x343941, Metal:0x606673,
  Wood:0x85513b, DarkWood:0x523024
};
const grain=(n:number)=>{const x=Math.sin(n)*43758.5453;return x-Math.floor(x);};
export function finishArtwork(model:Group,path:string) {
  // This particular animated scene contains an unparented display
  // extra. Exclude it in the static avatar rendering.
  if (path.endsWith('/living/shotgun.glb')) {
    model.traverse(node=>{
      if (node instanceof Mesh && node.name==='slug_shotgun_0') node.visible=false;
    });
    return;
  }
  if (!/\/(?:polyShotgun0[123]Attack|polySawedOff01Attack|q-rifle|q-smg)\.glb$/.test(path)) return;
  const box=new Box3().setFromObject(model);
  const span=box.getSize(new Vector3()), extent=Math.max(span.x,span.y,span.z);
  if(!(extent>0 && Number.isFinite(extent)))return;
  const point=new Vector3();
  model.traverse(node=>{
    if(!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial))return;
    const m=node.material, geometry=node.geometry;
    if(m.map || geometry.hasAttribute('color'))return;
    const wood=/wood/i.test(m.name);
    if(Object.hasOwn(finishes,m.name))m.color.setHex(finishes[m.name]);
    m.roughness=wood?.68:.46;
    m.metalness=wood?.02:.38;
    const pos=geometry.getAttribute('position');
    const colors=new Uint8Array(3*pos.count);
    for(let i=0;i<pos.count;i++) {
      point.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld).sub(box.min).divideScalar(extent);
      const {x,y,z}=point;
      const tone=grain(x*37+y*129+z*817);
      const stripe=Math.sin(452*y+33*Math.sin(8*x)+11*Math.cos(z*24));
      const shade=wood ? .82+.085*stripe+.09*tone : .74+.125*tone+.10*y;
      colors[3*i]=Math.round(shade*255);
      colors[3*i+1]=Math.round((wood?shade*.94:shade)*255);
      colors[3*i+2]=Math.round((wood?shade*.87:shade)*255);
    }
    geometry.setAttribute('color',new BufferAttribute(colors,3,true));
    m.vertexColors=true;
  });
}

// A small per-slot material palette lets the avatar share the expensive GLB
// without making every appearance identical. Only the display materials
// change. Textures and geometry stay shared and are disposed by the loader.
const palette:Readonly<Record<string,number>>=Object.freeze({
  polyShotgun02Attack:0xbad3ed, polyShotgun03Attack:0xffd6ab,
  polySawedOff01Attack:0xbccd9c, shotgunBlastAttack:0xced0d8,
  polyRevolver02Attack:0xb2cdea
});
export function finishSlot(avatar:Group,id:string) {
  if (!Object.hasOwn(palette,id)) return;
  const variants=new Map<MeshStandardMaterial,MeshStandardMaterial>();
  avatar.traverseVisible(node=>{
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    const original=node.material;
    let variant=variants.get(original);
    if (!variant) {
      variant=original.clone();
      variant.color.setHex(palette[id]).multiply(original.color);
      variants.set(original,variant);
    }
    node.material=variant;
  });
}

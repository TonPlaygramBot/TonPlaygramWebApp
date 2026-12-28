import * as T from 'three';

// Original costume finish. It changes presentation only, not the underlying
// gear, rig, pose, equipment visibility or gameplay state.
export function createCostumeFinish() {
  const graphite = new T.MeshPhongMaterial({
    color: 0x202127, specular: 0x42434a, shininess: 24,
    side: T.DoubleSide
  });
  const stops = [
    [60, 58, 141], [42, 125, 193], [36, 175, 147],
    [204, 193, 89], [201, 91, 102], [113, 76, 164]
  ];
  const width=64,height=16, pixels=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const k=x/(width-1)*(stops.length-1),a=Math.min(stops.length-2,Math.floor(k)),t=k-a;
    const light=.72+.25*Math.sin(Math.PI*y/(height-1));
    const sheen=.18*Math.exp(-(((x/width-.48+.22*y/height)/.085)**2));
    for(let c=0;c<3;c++) pixels[(y*width+x)*4+c]=Math.round(Math.min(255,(stops[a][c]*(1-t)+stops[a+1][c]*t)*light+255*sheen));
    pixels[(y*width+x)*4+3]=255;
  }
  const map=new T.DataTexture(pixels,width,height);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  const mirror=new T.MeshPhongMaterial({map,specular:0xe1f4ff,shininess:86,side:T.DoubleSide});
  const ownership=[new T.Mesh(new T.BufferGeometry(),graphite),new T.Mesh(new T.BufferGeometry(),mirror)];
  function bind(groups) {
    const original=new Map();
    for(const group of groups) group.traverse(o=>{
      if(o instanceof T.Mesh) original.set(o,o.material);
    });
    return enabled=>{
      for(const [mesh,material] of original) mesh.material=enabled?(mesh.name==='Skyline mirror'?mirror:graphite):material;
    };
  }
  return {bind,ownership};
}

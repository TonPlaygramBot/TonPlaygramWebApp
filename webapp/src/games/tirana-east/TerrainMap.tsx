import {useEffect,useState} from 'react';
import {CITY_GRID as g,cityHeightField,cityAltitude,streetGrade} from './cityTerrain.mjs';
import {URBAN_ELEVATION} from './urbanElevation.mjs';
import './terrainMap.css';

type Point={x:number;z:number};
let cached:string|undefined;

// Hillshade from NW light and 20 m contours. The SVG image follows every
// pan/zoom without computing new tiles or requesting a basemap.
function reliefImage(){
  if(cached)return cached;
  const canvas=document.createElement('canvas');
  canvas.width=g.nx;canvas.height=g.nz;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const pixels=ctx.createImageData(g.nx,g.nz),h=cityHeightField();
  const bands=[[60,52,120,144],[90,69,142,127],[125,137,170,99],[175,223,193,126],[245,187,121,79],[330,244,231,211]];
  for(let y=0;y<g.nz;y++)for(let x=0;x<g.nx;x++){
    const i=y*g.nx+x;
    const west=x?h[i-1]:h[i],east=x+1<g.nx?h[i+1]:h[i];
    const north=y?h[i-g.nx]:h[i],south=y+1<g.nz?h[i+g.nx]:h[i];
    const light=Math.max(.58,Math.min(1.28,1+((east-west)+(south-north))/(g.step*1.65)));
    let j=1;
    while(j<bands.length-1&&h[i]>bands[j][0])j++;
    const a=bands[j-1],b=bands[j],t=Math.max(0,Math.min(1,(h[i]-a[0])/(b[0]-a[0])));
    const line=Math.floor(h[i]/20)!==Math.floor(west/20)||Math.floor(h[i]/20)!==Math.floor(north/20);
    for(let k=0;k<3;k++)pixels.data[4*i+k]=(a[k+1]+t*(b[k+1]-a[k+1]))*light*(line?.64:1);
    pixels.data[4*i+3]=line?220:175;
  }
  ctx.putImageData(pixels,0,0);
  return cached=canvas.toDataURL();
}

export function TerrainMap(){
  const [url,setUrl]=useState(cached);
  useEffect(()=>{setUrl(reliefImage());},[]);
  return url?<image href={url} x={g.x-g.step/2} y={g.z-g.step/2} width={g.nx*g.step} height={g.nz*g.step}
    pointerEvents="none" preserveAspectRatio="none" aria-hidden="true"/>:null;
}

export function TerrainKey(){
  return <div className="tirana-relief-key" aria-label="Elevation, 20 metre contours">
    <span>60 m</span><i/><span>310 m</span>
  </div>;
}

export function TerrainReading({point:p}:{point:Point}){
  if(p.x<g.x||p.z<g.z||p.x>g.x+(g.nx-1)*g.step||p.z>g.z+(g.nz-1)*g.step)return null;
  const gradient=Math.hypot(streetGrade(p.x,p.z,1,0),streetGrade(p.x,p.z,0,1));
  return <small>Ground ≈ {Math.round(cityAltitude(p.x,p.z))} m above sea level · Slope ≈ {Math.round(100*gradient)}%</small>;
}
export function TerrainCredit(){
  return <details className="tirana-dem-credit"><summary>Terrain data · Copernicus GLO-30</summary>
    <p>Estimated ground heights from a filtered surface model, {URBAN_ELEVATION.attribution}</p>
  </details>;
}

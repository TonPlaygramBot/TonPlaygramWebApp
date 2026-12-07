import * as T from 'three';
import type {EnvironmentMaterials} from './EnvironmentMaterials';

// Replace only named, opaque architectural substrate. Lettering, storefront
// atlases, glass, decals and unknown materials must retain their identity.
const structural=/brick|plaster|stucco|concrete|limestone|sandstone|stone[_ .-]?wall|masonry|terracotta|roof[_ .-]?tile|cement/i;
const protectedSurface=/window|glass|glazing|sign|letter|logo|poster|advert|decal|atlas|emissive|screen|sticker|lightbox/i;
export function restyleArchitectureSurface(material:T.Material, bind:EnvironmentMaterials){
 if(!(material instanceof T.MeshStandardMaterial)||material.transparent||material.alphaTest>0||
    !material.map||material.map.name.startsWith('Tirana illustrated: ')||
    !structural.test(material.name)||protectedSurface.test(material.name)||protectedSurface.test(material.map.name))return false;
 bind.apply(material,material.name);
 return true;
}

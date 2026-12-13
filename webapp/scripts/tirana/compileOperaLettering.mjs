/** Bake only the glyphs used on the Opera outside mobile scene startup.
 * Run node webapp/scripts/tirana/compileOperaLettering.mjs [--check] */
import {readFileSync,writeFileSync} from 'node:fs';
import {ExtrudeGeometry,ShapeGeometry} from 'three';
import {FontLoader} from 'three/examples/jsm/loaders/FontLoader.js';

const root=new URL('../../src/games/tirana-city-source/',import.meta.url);
const font=new FontLoader().parse(JSON.parse(readFileSync(new URL('institutionTypeface.json',root),'utf8')));
const names=['O P E R A','TEATRI KOMBËTAR I OPERAS DHE BALETIT','Opera Café'];
const labels={},glyphs=[],cache=new Map();
for(const name of names){
  const raised=name===names[0],parts=[];
  let cursor=0,left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  for(const char of name){
    const glyph=font.data.glyphs[char];
    if(!glyph)throw Error('Unsupported character '+char);
    if(char!==' '){
      const key=char+raised;
      if(!cache.has(key)){
        const shapes=font.generateShapes(char,1);
        const g=raised?new ExtrudeGeometry(shapes,{depth:.135,bevelEnabled:false,curveSegments:2})
          :new ShapeGeometry(shapes,2);
        const p=g.getAttribute('position'),vertices=[],indices=[],seen=new Map();
        for(let k=0;k<(g.index?.count??p.count);k++){
          const i=g.index?g.index.getX(k):k;
          const coords=[Math.round(1e4*p.getX(i)),Math.round(1e4*p.getY(i)),Math.sign(p.getZ(i))];
          const id=coords.join(',');
          if(!seen.has(id)){
            seen.set(id,vertices.length/3);
            vertices.push(...coords);
          }
          indices.push(seen.get(id));
        }
        cache.set(key,glyphs.length);glyphs.push({vertices,indices});
        g.dispose();
      }
      const index=cache.get(key),v=glyphs[index].vertices;
      for(let i=0;i<v.length;i+=3){
        left=Math.min(left,cursor+v[i]);right=Math.max(right,cursor+v[i]);
        bottom=Math.min(bottom,v[i+1]);top=Math.max(top,v[i+1]);
      }
      parts.push([index,cursor]);
    }
    cursor+=Math.round(1e4*glyph.ha/font.data.resolution);
  }
  labels[name]={parts,width:right-left,height:top-bottom,x:(left+right)/2,y:(top+bottom)/2};
}
const path=new URL('operaLettering.json',root),text=JSON.stringify({labels,glyphs})+'\n';
if(process.argv.includes('--check')){
  if(text!==readFileSync(path,'utf8'))throw Error('Rebuild operaLettering.json with the current institution font.');
}else writeFileSync(path,text);

import * as T from 'three';

// Receipts for the existing ordinary civilian variants only. These are the
// original bundled texture bytes, never a newly translated or recolored asset.
const RECEIPTS=Object.freeze([
 [744420,'08a52a9a92bcd85b5dbcd175946e1d8bca9ea68961b9b379842a82daea3597f6'],
 [754628,'f2805ad70344f0625ac5dbb5f67a24fa514c7d7fb027fd4168b295363e7ceed9'],
 [744472,'897671e96a3afde319cacd2d46a161171e96bd391c1171974440b9a79fe69cc1'],
 [754628,'b2c903acc572d30d36f30135b195d51c5f55bb3ce57c1b33e76ca7f41d8988ee'],
 [744468,'48cac63c983c9d4dd996d7326f75084af5a3c3af642780935a9dbf4f839ad743'],
 [754628,'3747aed7dbcb674ddc35bcdf4312e863f65ef270462b4c7a89875e1801143d14'],
 [754600,'afbf10f5ed59d7aaffa40a33eec540a1d72808ed2c19498881182fb1ac321bb1'],
 [744468,'b64e38090bf8d0a71f726289c34c9c39be038246fed6858cc00c277975307e15']
].map(([bytes,sha256],index)=>Object.freeze({bytes,sha256,index})));
const IMAGES=Object.freeze([
 ['5030cb9c00c39cdd73bbc570cad5603c33ae56188be9d149d82a6a3995ce8867',64],
 ['23b36d460d3715c22c7405d9f150b8cf5216ae21ab933abbc05dd9dce46fd73d',512],
 ['75f310dfea9a6ea47b499c5f7e63d53ad1ac53010c86bad2ab19c9f8969c7ddb',512],
 ['32749431ed2b02502ffc6ed60e58553150f77f28c4702046fed44580d8fb1e70',512],
 ['83ab51f65a3399e239f9019639f8dc28c7963a7a69e337e126f688434639e7aa',128]
].map(x=>Object.freeze(x)));
const BY_TEXTURE=[0,0,1,2,3,4];
const FIELDS=['mapping','channel','wrapS','wrapT','wrapR','minFilter','magFilter','anisotropy','internalFormat','format','type','generateMipmaps','premultiplyAlpha','flipY','unpackAlignment','colorSpace'];

// Every template and Texture object retains its existing ownership. Only the
// immutable image Source may be shared, before the new template is prepared.
// No previously rendered texture is reassigned. No process-wide cache.
export function createOrdinaryCitizenTextureSources(){
 const registry=new Map(),verified=new WeakSet();
 let closed=false;
 return {
  async verify(id,url,bytes){
   if(closed||typeof id!=='string'||!/^tirana-citizen-[0-7]$/.test(id))return null;
   const index=Number(id.at(-1));
   if(url!==`/assets/tirana-streets/population/citizen-${index}.glb`||
     !(bytes instanceof ArrayBuffer)||bytes.byteLength!==RECEIPTS[index].bytes||
     !globalThis.crypto?.subtle)return null;
   try{
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    if(closed||Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')!==RECEIPTS[index].sha256)return null;
    const token={};verified.add(token);return token;
   }catch{return null;}
  },
  share(g,token){
   if(closed||!token||!verified.has(token)||!g?.scene?.traverse||!g.parser?.associations)return false;
   verified.delete(token);
   const staged=new Map(registry),assignments=[],seen=new Set(),found=new Set();
   const slots=new Set();
   g.scene.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)for(const t of Object.values(m))if(t?.isTexture)slots.add(t);});
   for(const texture of slots){
    if(seen.has(texture))continue;seen.add(texture);
    const i=g.parser.associations.get(texture)?.textures,image=BY_TEXTURE[i];
    if(!Number.isInteger(i)||image===undefined||texture.isCompressedTexture||texture.isVideoTexture||
      texture.isDataTexture||texture.mipmaps?.length||!texture.source?.data)return false;
    const {width,height}=texture.source.data,[hash,size]=IMAGES[image];
    if(width!==size||height!==size||texture.colorSpace!==T.SRGBColorSpace)return false;
    found.add(image);
    const key=JSON.stringify([hash,width,height,...FIELDS.map(k=>texture[k])]);
    const prior=staged.get(key);
    if(prior&&prior!==texture.source)assignments.push([texture,prior]);
    else if(!prior)staged.set(key,texture.source);
   }
   // All five known image roles must be present, same actual sampler keys.
   // A different importer representation takes the unchanged path.
   if(found.size!==5||staged.size!==5)return false;
   for(const [texture,source] of assignments)texture.source=source;
   for(const [key,source] of staged)registry.set(key,source);
   return true;
  },
  clear(){closed=true;registry.clear();},
  get count(){return registry.size}
 };
}

// Verified scene-owned texture Source reuse for the explicit low-memory pair only.
import {verifyNeutralDetailBytes} from './neutralDetailRoster.mjs';
import {NEUTRAL_DETAIL_PAIR_IDENTITIES} from './neutralDetailPairPolicy.mjs';
const ALLOWED=new Set(NEUTRAL_DETAIL_PAIR_IDENTITIES);
const FIELDS=['mapping','channel','wrapS','wrapT','wrapR','minFilter','magFilter','anisotropy','internalFormat','format','type','generateMipmaps','premultiplyAlpha','flipY','unpackAlignment','colorSpace'];
export function createNeutralPairTextureSources(){
 const registry=new Map(),verified=new WeakSet();let closed=false,matches=0;
 return {
  // Verify the complete pinned GLB receipt before issuing an opaque image token.
  async token(profile,bytes){
   if(closed||!ALLOWED.has(profile?.identity)||!(bytes instanceof ArrayBuffer)||bytes.byteLength!==profile.receipt.bytes||!globalThis.crypto?.subtle)return null;
   try{
    if(!await verifyNeutralDetailBytes(bytes,profile)||closed)return null;
    const v=new DataView(bytes);if(v.getUint32(0,true)!==0x46546c67||v.getUint32(12,true)+28>bytes.byteLength)return null;
    const len=v.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,len))),bin=20+len+8;
    const images=await Promise.all((json.images??[]).map(async im=>{
      const view=json.bufferViews?.[im.bufferView];if(!view||view.buffer!==0||!Number.isInteger(view.byteLength)||view.byteLength<=0)return null;
      const offset=(view.byteOffset??0)+bin;if(offset<bin||offset+view.byteLength>bytes.byteLength)return null;
      const digest=await crypto.subtle.digest('SHA-256',bytes.slice(offset,offset+view.byteLength));
      return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
    }));
    if(closed)return null;
    const token={images,textures:json.textures??[]};verified.add(token);return token;
   }catch{return null}
  },
  share(g,token){
   if(closed||!token||!verified.has(token)||!g?.scene?.traverse||!g.parser?.associations)return false;
   verified.delete(token);
   const textures=new Set();
   g.scene.traverse(o=>{if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)for(const t of Object.values(m))if(t?.isTexture)textures.add(t)});
   for(const t of textures){
    const index=g.parser.associations.get(t)?.textures,tex=token.textures[index],hash=token.images[tex?.source];
    if(!hash||t.isCompressedTexture||t.isVideoTexture||t.isDataTexture||t.mipmaps?.length||!t.source?.data)continue;
    const {width,height}=t.source.data;if(!Number.isFinite(width)||!Number.isFinite(height))continue;
    const key=JSON.stringify([hash,width,height,...FIELDS.map(k=>t[k])]),prior=registry.get(key);
    if(prior&&prior!==t.source){t.source=prior;matches++}
    else if(!prior)registry.set(key,t.source);
   }
   return true;
  },
  clear(){closed=true;registry.clear();},
  get matches(){return matches},get count(){return registry.size}
 };
}
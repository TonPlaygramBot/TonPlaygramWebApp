import {gunzipSync} from './vendor/fflate-gunzip.mjs';

function compressedBytes(encoded){
 // On newer browsers avoid a full binary string and a JS copy of every byte
 // of each map layer. Older WebViews and the server keep the original path.
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(encoded);
 const binary=atob(encoded);
 const bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return bytes;
}

// Synchronous and shared by browser rendering, Node simulation and source tests.
export function decodeSource(parts){
 return JSON.parse(new TextDecoder().decode(gunzipSync(compressedBytes(parts.join('')))));
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
const asset=new URL('../webapp/public/assets/tirana-streets/city-realism/',import.meta.url);
const src=new URL('../webapp/src/games/tirana-city-completion/',import.meta.url);
const stems=['dumpster-detail-blue','dumpster-detail-blue-recycling'];
const hashes=[
 ['4b6e9d62be4d6f6b27553e4e0b522fa1bc1c44957e7a40dfe6d97e915593dc02','cf4ebcfa3254309ca3e3045f1465ae71e8ec55a1aaf83b54bcd15adbcaff2853'],
 ['f9788f2f8a36182d32fb44c122421ca3cebeb9e7743359049406aed41a7e6427','f88c566a837183b80c2b1a1686115e31ab156724319e6f1c79927c73b8f22f31']];
function glb(name,hash){
 const b=readFileSync(new URL(name+'.glb',asset));assert.equal(createHash('sha256').update(b).digest('hex'),hash);
 assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const n=b.readUInt32LE(12);assert.equal(b.toString('ascii',16,20),'JSON');assert.equal(b.toString('hex',24+n,28+n),'42494e00');
 const j=JSON.parse(b.toString('utf8',20,20+n)),raw=b.subarray(28+n);assert.equal(raw.length,b.readUInt32LE(20+n));
 return {j,views:j.bufferViews.map(v=>raw.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength))};
}
function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
function png(b){
 assert.equal(b.subarray(0,8).toString('hex'),'89504e470d0a1a0a');const w=b.readUInt32BE(16),h=b.readUInt32BE(20);
 assert.equal(w,512);assert.equal(h,256);assert.equal(b[24],8);assert.equal(b[25],2);assert.equal(b[28],0);
 const id=[];for(let p=8;p<b.length;){const n=b.readUInt32BE(p);if(b.toString('ascii',p+4,p+8)==='IDAT')id.push(b.subarray(p+8,p+8+n));p+=n+12;}
 const stride=w*3,raw=inflateSync(Buffer.concat(id)),out=Buffer.alloc(h*stride);assert.equal(raw.length,h*(stride+1));
 for(let y=0;y<h;y++){const f=raw[y*(stride+1)];assert.ok(f<=4);for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=3?out[i-3]:0,c=y&&x>=3?out[i-stride-3]:0,d=y?out[i-stride]:0;out[i]=(raw[y*(stride+1)+1+x]+[0,a,d,Math.floor((a+d)/2),paeth(a,d,c)][f])&255;}}
 return out;
}
const variants=stems.map((s,i)=>[glb(s+'-v1',hashes[i][0]),glb(s+'-scan-v2',hashes[i][1])]);
test('GLB only base color changes; all other views/structure unchanged',()=>{
 for(const [old,next] of variants){
  assert.equal(old.views.length,next.views.length);
  old.views.forEach((v,i)=>i===1?assert.notDeepEqual(v,next.views[i]):assert.deepEqual(v,next.views[i]));
  const scrub=j=>({...j,buffers:j.buffers.map(({byteLength,...r})=>r),bufferViews:j.bufferViews.map(({byteOffset,byteLength,...r},i)=>i===1?r:{...r,byteLength})});
  assert.deepEqual(scrub(old.j),scrub(next.j));png(old.views[1]);png(next.views[1]);
 }
});
test('paint-only variation, unchanged label and nonblue pixels',()=>{
 const [[l0,l1],[r0,r1]]=variants.map(v=>v.map(g=>png(g.views[1])));let changed=0,labels=0,protect=0,mask=0;
 // Find the original recycling label bounds rather than relying on hard-coded location.
 let x0=512,x1=-1,y0=256,y1=-1;for(let i=0;i<l0.length;i+=3)if(!l0.subarray(i,i+3).equals(r0.subarray(i,i+3))){const x=i/3%512,y=Math.floor(i/3/512);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
 for(let i=0;i<l0.length;i+=3){
  const x=i/3%512,y=Math.floor(i/3/512),p=x>=x0-2&&x<=x1+2&&y>=y0-2&&y<=y1+2;
  const a=l0.subarray(i,i+3),b=l1.subarray(i,i+3),c=r0.subarray(i,i+3),d=r1.subarray(i,i+3),[R,G,B]=a,blue=B-R>=20&&G-R>=8&&B-G>=11&&B>=45&&!p;
  if(p)protect++;if(blue)mask++;if(!a.equals(c))labels++;assert.equal(a.equals(c),b.equals(d));assert.equal(a.equals(b),c.equals(d));
  if(!blue){assert.deepEqual(a,b);assert.deepEqual(c,d);}
  if(!a.equals(b)){changed++;for(let k=0;k<3;k++)assert.ok(b[k]>=Math.floor(a[k]*.72)&&b[k]<=Math.ceil(a[k]*1.28));}
 }
 assert.equal(changed,103725);assert.equal(labels,2352);assert.equal(protect,6688);assert.equal(mask,107740);
});
test('versioned local variants share unchanged detail limits',()=>{
 const a=readFileSync(new URL('LitterBinDetail.ts',src),'utf8'),b=readFileSync(new URL('recyclingDetail.ts',src),'utf8');
 assert.ok(a.includes("DUMPSTER_BIN_URL='/assets/tirana-streets/city-realism/dumpster-detail-blue-scan-v2.glb'"));
 assert.ok(a.includes('capacity:16,radius:42,envelope:[1.56,1.285,.99]'));
 assert.ok(b.includes('dumpster-detail-blue-recycling-scan-v2.glb'));assert.ok(b.includes('capacity:2'));assert.ok(b.includes('slice(0,DUMPSTER_DETAIL.capacity)'));assert.ok(b.includes('close.filter(p=>!recycled.has(p))'));
});

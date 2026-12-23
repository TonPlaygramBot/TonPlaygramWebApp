import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const WEBAPP = fileURLToPath(new URL('../webapp/', import.meta.url));
const ORIGIN = 'http://127.0.0.1:4173';
const coreAsset = /\.(?:m?js|css|glb|gltf|bin|wasm|ktx2|basis)$/i;
const routes = new Set(['/games/tiranastreets/lobby','/games/tiranastreets']);
const fixed = new Set(['/version.json','/manifest.webmanifest','/power-slider.css','/favicon.ico']);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json',
  '.css':'text/css','.wasm':'application/wasm','.glb':'model/gltf-binary','.gltf':'model/gltf+json',
  '.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg',
  '.webp':'image/webp','.avif':'image/avif','.svg':'image/svg+xml','.mp3':'audio/mpeg',
  '.ogg':'audio/ogg','.woff2':'font/woff2','.woff':'font/woff'};
export function builtPath(url, method) {
  try {
    const u = new URL(url);
    const name = decodeURIComponent(u.pathname);
    if (u.origin !== ORIGIN || !/^(GET|HEAD)$/.test(method) || /[\\\x00-\x1f\x7f?#]/.test(name)
        || name.split('/').slice(1).some(v=>!v || v==='.' || v==='..')) return null;
    if (routes.has(name)) return 'index.html';
    if (fixed.has(name) || /^\/(?:assets|vendor)\/.+\.[a-z0-9]+$/i.test(name)) return name.slice(1);
  } catch { /* invalid URL/encoding */ }
  return null;
}
export function allowed(url, method) {
  return builtPath(url, method)!==null;
}
function createStaticHost(dist) {
  return createServer(async (req, res) => {
    try {
      if (req.headers.host !== new URL(ORIGIN).host || !req.url?.startsWith('/') || req.url.startsWith('//')){
        res.writeHead(403).end(); return;
      }
      const relative = builtPath(ORIGIN+req.url, req.method);
      if (!relative) { res.writeHead(404).end(); return; }
      const file=await realpath(path.join(dist, relative));
      if (!file.startsWith(dist+path.sep)) { res.writeHead(403).end(); return; }
      const info=await stat(file);
      if (!info.isFile()) { res.writeHead(404).end(); return; }
      res.writeHead(200,{'Content-Type':mime[path.extname(file).toLowerCase()]||'application/octet-stream',
        'Content-Length':info.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'self' data: blob:; connect-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'"});
      if (req.method==='HEAD') { res.end(); return; }
      const stream=createReadStream(file);
      res.once('close',()=>stream.destroy());
      stream.on('error',()=>res.destroy());
      stream.pipe(res);
    } catch (error) { res.writeHead(error?.code==='ENOENT'?404:500).end(); }
  });
}
// Importing this module for allowlist tests must not spawn anything.
export async function smoke() {
  const expected = process.env.APP_BUILD?.trim() || process.env.GITHUB_SHA?.slice(0, 7);
  assert.match(expected || '', /^[A-Za-z0-9._-]{1,100}$/, 'Set expected APP_BUILD or GITHUB_SHA.');
  const host=createStaticHost(await realpath(path.join(WEBAPP,'dist')));
  let browser;
  const stop=()=>{host.close();host.closeAllConnections();};
  const interrupt = async () => {
    try { await browser?.close(); } finally { stop(); process.exit(124); }
  };
  process.once("SIGTERM", interrupt);
  process.once("SIGINT", interrupt);
  try {
    host.listen(4173,'127.0.0.1');
    await once(host,'listening');
    const response=await fetch(ORIGIN+'/version.json',{redirect:'error',signal:AbortSignal.timeout(4000)});
    assert.ok(response.ok,'Built app version metadata missing.');
    const {build}=await response.json();
    assert.equal(build,expected,'Served production dist build does not match the checkout.');
    browser=await chromium.launch({timeout:15000,args:['--enable-unsafe-swiftshader','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
    await context.route('**/*', r => allowed(r.request().url(),r.request().method()) ? r.continue() : r.abort());
    await context.routeWebSocket('**/*', ws => ws.close());
    const page=await context.newPage();
    page.setDefaultTimeout(45000);
    const failures=[];
    page.on('pageerror',error=>failures.push(error.name));
    const check=(url,body)=> {
      if (!allowed(url,'GET'))return;
      const u=new URL(url);
      if(coreAsset.test(u.pathname)&&body)failures.push('missing/invalid same-origin core asset');
    };
    page.on('response', res=>check(res.url(),res.status()>=400 || /text\/html/i.test(res.headers()['content-type']||'')));
    page.on('requestfailed', req=>check(req.url(), req.failure()?.errorText!=='net::ERR_ABORTED'));
    await page.addInitScript(()=>{
      const surface='.tsc-view';
      Object.defineProperty(window,'__tpgSmokeDraws',{value:0,writable:true});
      for(const kind of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]){
        if(!kind)continue;
        for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements']){
          const d=Object.getOwnPropertyDescriptor(kind.prototype,name);
          if(!d || !d.writable || typeof d.value!=='function')continue;
          Object.defineProperty(kind.prototype,name,{...d,value:function(...args){
            const result=Reflect.apply(d.value,this,args);
            if(this.canvas instanceof HTMLCanvasElement && this.canvas.closest(surface))window.__tpgSmokeDraws++;
            return result;
          }});
        }
      }
    });
    await page.goto(ORIGIN+'/games/tiranastreets/lobby',{waitUntil:'domcontentloaded'});
    await page.getByRole('link',{name:'Eksploro Tiranën',exact:true}).click();
    await page.waitForURL(u=>u.pathname==='/games/tiranastreets' && !u.search);
    await page.waitForFunction(()=>{
      const c=document.querySelector('.tsc-view canvas'), b=c?.getBoundingClientRect();
      return !document.querySelector('.tsc-nov11-loading,.tsc-status[role=alert]')
        && c?.width>=100 && c?.height>=100 && b?.width>=100 && b?.height>=100 && window.__tpgSmokeDraws>0;
    });
    const before=await page.evaluate(()=>window.__tpgSmokeDraws);
    await page.waitForFunction(v=>window.__tpgSmokeDraws>v,before,{timeout:10000});
    assert.equal(await page.locator('.tsc-status[role=alert]').count(),0);
    assert.deepEqual(failures,[]);
    console.log(JSON.stringify({status:'pass',build,scope:'Static dist loopback civilian route, portrait software WebGL draw progress; no device or production backend'}));
  } finally {
    process.off("SIGTERM", interrupt);
    process.off("SIGINT", interrupt);
    try { await browser?.close(); } finally { stop(); }
  }
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  smoke().catch(e=>{console.error(String(e));process.exitCode=1;});
}

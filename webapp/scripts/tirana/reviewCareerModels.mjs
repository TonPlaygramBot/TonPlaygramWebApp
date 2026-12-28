// Isolated asset inspection, deliberately independent of game boot, scoring or accounts.
// Run from the project root. Supply CHROMIUM_PATH to use a local browser.
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import express from 'express';
import {once} from 'node:events';

const checkPlayer=process.argv[2]==='--player-only';
const target=resolve(process.argv[2]||'docs/qa173');
const bundle=await build({
  entryPoints:['webapp/scripts/tirana/reviewCareerScene.ts'],
  platform:'browser',format:'iife',bundle:true,write:false
});
const app=express();
app.get('/detail.js',(_,res)=>res.type('js').end(bundle.outputFiles[0].contents));
app.get('/',(_,res)=>res.type('html').send('<link rel="icon" href="data:,"><script src="/detail.js"></script>'));
app.use('/assets',express.static('webapp/public/assets'));
app.use('/vendor/three',express.static('webapp/public/vendor/three'));
if(!checkPlayer)await mkdir(target,{recursive:true});
const server=app.listen(0,'127.0.0.1');
let browser;
try {
  await once(server,'listening');
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_PATH||undefined,
    timeout:200000,args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']
  });
  const page=await browser.newPage();
  const errors=[];
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  page.on('pageerror',e=>errors.push(e.message));
  const images=new Set();
  await page.exposeFunction('saveFrame',async(name,data,calls,triangles)=>{
    if(!/^(?:(?:hotel|lobby)-(?:base|new)|lobby-wait|s65-texture)$/.test(name))throw Error('Unexpected asset');
    const file=name+(name.endsWith('texture')?'.png':'.jpg');
    await writeFile(resolve(target,file),Buffer.from(data.split(',')[1],'base64'));
    images.add(file);
    console.log({file,calls,triangles});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+(checkPlayer?'/?player=1':'/'),{timeout:250000});
  await page.waitForFunction(()=>window.reviewDone,{}, {timeout:410000});
  if(errors.length)throw Error(errors.join('\n'));
  if(checkPlayer){
    const result=await page.evaluate(()=>window.playerReport);
    if(!result?.meshes||!result.clips)throw Error('Missing skinned player or clips');
    console.log(result);
  }else if(images.size!==6)throw Error('Missing frames');
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}

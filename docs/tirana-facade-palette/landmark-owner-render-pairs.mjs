const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
import {readFile,writeFile} from 'node:fs/promises';import {createServer} from 'node:http';
const dir=process.env.COVERAGE_RENDER_DIR??'/tmp/tpg-coverage-render',pub=process.env.PUBLIC_ASSETS??process.cwd()+'/webapp/public';
const server=createServer(async(req,res)=>{try{const p=req.url==='/'?'/index.html':req.url;const file=(p.startsWith('/assets/')?pub:dir)+p;const type=p.endsWith('.js')?'application/javascript':p.endsWith('.webp')?'image/webp':p.endsWith('.jpg')?'image/jpeg':p.endsWith('.png')?'image/png':'text/html';res.setHeader('Content-Type',type);res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(8766,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:900,height:640},deviceScaleFactor:1});let errors=[],http=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)http.push({url:r.url(),status:r.status()})});await page.goto('http://127.0.0.1:8766');await page.waitForFunction(()=>window.renderCoverage!==undefined,{timeout:60000});const report=[];
 for(const site of ['delijorgji','mangalem','studenti','polytechnic']){
  const r=await page.evaluate(site=>window.renderCoverage(site),site);for(const kind of ['production','inspector']){await writeFile(dir+'/'+site+'-'+kind+'.png',Buffer.from(r[kind].photo.split(',')[1],'base64'));delete r[kind].photo;}report.push(r);console.log(JSON.stringify(r));
 }
 await writeFile(dir+'/render-result.json',JSON.stringify({report,errors,http},null,2));console.log(JSON.stringify({errors,http}));
}finally{await browser.close();server.close()}

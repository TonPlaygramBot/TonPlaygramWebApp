const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import {readFile,writeFile} from 'node:fs/promises';import {createServer} from 'node:http';import assert from 'node:assert/strict';
const root=process.env.SERVICE_RENDER_DIR || '/tmp/tpg-service-render';const key='tpg:tirana:places:v1';
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://127.0.0.1').pathname,p=pathname==='/'?'/index.html':pathname;res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(await readFile(root+p));}catch{res.statusCode=404;res.end();}});await new Promise(r=>server.listen(8772,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BINARY,headless:true,args:['--no-sandbox']});try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});const page=await context.newPage();const errors=[],http=[],external=[];page.on('pageerror',e=>{errors.push(String(e));console.log('pageerror',String(e));});page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)http.push({url:r.url(),status:r.status()})});await context.route('**/*',r=>{if(r.request().url().startsWith('http://127.0.0.1:8772/'))return r.continue();external.push(r.request().url());return r.abort()});
 const cases=[{from:'career',to:'racing',q:'ukt mine peza',name:'Ujësjellës Kanalizime Tiranë Sh.a.',street:'Rruga Mine Peza',id:'retail:node/10960664798',x:-396.928,z:-314.259,alias:'UKT fixture favourite'},{from:'racing',to:'career',q:'kurs gjuhe mihal grameno',name:'Qendra E Gjuheve Te Huaja Naty',street:'Rruga Mihal Grameno',id:'retail:node/6808361633',x:1271.756,z:419.713,alias:'Language fixture favourite'}];
 const report=[];const selected=page.getByRole('region',{name:'Selected place'});const search=page.getByLabel('Search Tirana places');
 for(const c of cases){
  await page.goto('http://127.0.0.1:8772/?mode='+c.from);
  await page.getByRole('button',{name:'Services',exact:true}).tap();await page.waitForFunction(()=>document.querySelector('input[aria-label="Search Tirana places"]')?.placeholder==='Search services by name or street');await search.click();await search.pressSequentially(c.q,{delay:30});console.log('query',await search.inputValue());
  const res=page.getByRole('region',{name:'Search results'});await res.getByRole('button',{name:new RegExp(c.name.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&'))}).first().waitFor({timeout:10000});
  const hits=await res.locator('button').allTextContents();console.log('search',c.from,hits);
  const target=res.locator('button').filter({hasText:c.name});assert.equal(await target.count(),1);await target.tap();
  await page.locator('.ts-map-selection').waitFor();assert.ok((await page.locator('.tr-shop-details').textContent()).includes(c.street));assert.equal(await page.getByRole('textbox',{name:'Place name'}).inputValue(),c.name);
  await page.screenshot({path:root+'/'+c.from+'-service-selected.png',fullPage:false});
  await page.getByRole('textbox',{name:'Place name'}).fill(c.alias);await page.getByRole('button',{name:'Save favourite'}).tap();
  let saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);assert.equal(saved.places.length,1);assert.equal(saved.places[0].id,c.id);assert.equal(saved.places[0].name,c.alias);assert.ok(Number.isFinite(saved.places[0].latitude));assert.ok(!('street' in saved.places[0]));
  await page.goto('http://127.0.0.1:8772/?mode='+c.to);
  await page.getByRole('tab',{name:'Favorites (1)'}).tap();await page.waitForFunction(()=>document.querySelector('input[aria-label="Search Tirana places"]')?.placeholder==='Search favourites');await search.click();await search.pressSequentially(c.alias,{delay:25});
  const restored=page.locator('.tr-street-results button').filter({hasText:c.alias});await restored.waitFor();await restored.tap();assert.ok((await page.locator('.tr-shop-details').textContent()).includes(c.street));assert.equal(await page.getByRole('textbox',{name:'Place name'}).inputValue(),c.alias);
  await page.screenshot({path:root+'/'+c.to+'-restored-'+c.id.split('/').pop()+'.png',fullPage:false});
  await page.getByRole('button',{name:'Set destination'}).tap();const destinations=await page.evaluate(()=>window.fixtureDestinations);const p=destinations.at(-1)?.p;assert.equal(p.id,c.id);assert.equal(p.name,c.alias);assert.ok(Math.hypot(p.x-c.x,p.z-c.z)<.001);
  await page.getByRole('button',{name:'Remove '+c.alias+' from favourites'}).tap();saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);assert.equal(saved.places.length,0);
  report.push({from:c.from,to:c.to,id:c.id,street:c.street,expected:{x:c.x,z:c.z},destination:{x:p.x,z:p.z},storageSavedRestoredRemoved:true,customNameRetained:true,queryHits:hits.length});console.log(JSON.stringify(report.at(-1)));
 }
 await writeFile(root+'/current-cross-mode-qa.json',JSON.stringify({report,errors,http,external},null,2));console.log(JSON.stringify({errors,http,external}));
}finally{await browser.close();server.close()}

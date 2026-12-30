// From the repo root with both npm installs and Chromium available:
// node webapp/scripts/avatar-scanner/studio-smoke.mjs [front|separate|collage]
// Set AVATAR_SCAN_GRADIENT=1 for a plain, unevenly lit background.
// Local component test. Only the bundled, original Turi GLB is used as input.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import express from 'express'
import {chromium} from 'playwright'
import {build} from 'esbuild'

const web=fileURLToPath(new URL('../../',import.meta.url))
const mode=process.argv[2]??'front'
assert.ok(['front','separate','collage'].includes(mode))
const {outputFiles}=await build({
 entryPoints:[web+'scripts/avatar-scanner/studio-fixture.tsx'],bundle:true,write:false,
 jsx:'automatic',platform:'browser',outdir:'out',define:{'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}
})
const app=express()
for(const f of outputFiles){
 const ext=f.path.endsWith('.css')?'css':'js'
 app.get('/studio.'+ext,(_,res)=>res.type(ext).send(Buffer.from(f.contents)))
}
app.get('/',(_,res)=>res.type('html').send('<!doctype html><meta charset="UTF-8"><link rel="stylesheet" href="/studio.css"><style>*{box-sizing:border-box}body,p{font-family:system-ui;margin:0}</style><body><script type="module" src="/studio.js"></script>'))
app.use(express.static(web+'public'))
const server=app.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH, args:['--enable-unsafe-swiftshader']})
 const page=await browser.newPage({hasTouch:true,viewport:mode==='front'?{width:390,height:844}:{width:360,height:800}})
 page.setDefaultTimeout(180000)
 const failures=[]
 page.on('pageerror',error=>failures.push(error.message))
 await page.route('**/*',route=>{
  const req=route.request()
  if(req.url().endsWith('/living/operator.glb'))failures.push('Retired avatar asset requested')
  if(req.url().startsWith(origin+'/') && req.method()==='GET')return route.continue()
  failures.push('Unexpected request: '+req.method())
  return route.abort()
 })
 await page.goto(origin)
 console.log('Local editor opened',mode)
 const screen=async name=>{
  if(process.env.AVATAR_CAPTURE_DIR)await page.screenshot({path:process.env.AVATAR_CAPTURE_DIR+'/'+mode+'-'+name+'.png'})
 }
 await screen('start')
 assert.equal(await page.getByRole('group',{name:'Photo format'}).count(),0)
 assert.equal(await page.locator('input[type=file]').count(),1)
 assert.equal(await page.locator('canvas').count(),0)
 const files=page.locator('input[type=file]')
 assert.ok(await files.first().isDisabled())
 await page.locator('input[type=checkbox]').first().check()
 if(mode!=='front')await page.getByRole('button',{name:'More photo options'}).click()
 if(mode==='separate')await page.getByText('Separate photos',{exact:true}).click()
 if(mode==='collage'){
  await page.getByText('Collage',{exact:true}).click()
  await page.getByLabel('Equal panels').selectOption('row')
  await page.getByLabel('Back of head').selectOption('2')
 }
 await page.evaluate(([method,sideLight])=>window.fillPhotos(method,sideLight),[mode,process.env.AVATAR_SCAN_GRADIENT==='1'])
 await screen('chosen')
 await page.getByRole('button',{name:'Create avatar',exact:true}).click()
 console.log('Processing local fixture')
 const map=page.getByLabel('Rotatable 3D head')
 await page.waitForFunction(()=>{
  if(document.querySelector('.tpg-studio-result'))return true
  if(document.querySelector('.tpg-studio-primary:enabled'))
   throw Error(document.querySelector('.tpg-studio [role=status]')?.textContent||'Scan failed')
 })
 const ready=async()=>{
  await page.waitForFunction(()=>{
   const message=document.querySelector('[role=status]')?.textContent??''
   if(/interrupted|timed out|took too long|does not fit|WebGL is unavailable|Error:/.test(message))throw Error(message)
   return message.includes('Preview ready')
  })
  assert.equal(await page.locator('.player-preview canvas').count(),1)
  assert.ok(await page.locator('.tpg-studio').evaluate(el=>el.scrollWidth<=el.clientWidth))
 }
 const customize=async()=>page.getByRole('button',{name:'Customize'}).click()
 await ready()
 assert.equal(await map.count(),0)
 assert.equal(await page.getByLabel('Character body').count(),0)
 assert.equal(await page.locator('input[type=file]').count(),0)
 await screen('preview')
 await page.getByRole('button',{name:'Photos',exact:true}).click()
 await page.getByRole('button',{name:'Back to preview'}).click()
 await ready()
 await customize()
 await page.getByRole('button',{name:'Inspect 3D head'}).click()
 await map.waitFor()
 assert.equal(await page.locator('.player-preview canvas').count(),0)
 assert.equal(await page.getByLabel('Character body').count(),0)
 assert.ok(await page.locator('.tpg-studio').evaluate(el=>el.scrollWidth<=el.clientWidth))
 const takeMap=async name=>{
  if(process.env.AVATAR_CAPTURE_DIR)await page.locator('.tpg-studio-result').screenshot({
   path:process.env.AVATAR_CAPTURE_DIR+'/'+mode+'-map-'+name+'.png',timeout:45000
  })
 }
 const button=name=>page.getByRole('button',{name,exact:true})
 await takeMap('photo')
 const bounds=await map.boundingBox()
 const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2
 await page.mouse.move(x,y)
 await page.mouse.down()
 await page.mouse.move(x+bounds.width*.15,y+bounds.height*.04,{steps:6})
 await page.mouse.up()
 for(const name of ['Shape','Mesh','Photo']){
  await button(name).click()
  assert.equal(await button(name).getAttribute('aria-pressed'),'true')
  await takeMap(name+'-turned')
 }
 const sideLabels=new Map()
 const zoom=page.getByRole('button',{name:'Inspect detail at 3×'})
 const angleButton=name=>page.getByRole('group',{name:'Head angle'}).getByRole('button',{name,exact:true})
 for(const direction of ['Left','Right','Back','Front']){
  const preset=angleButton(direction)
  await preset.click()
  assert.equal(await preset.getAttribute('aria-pressed'),'true')
  assert.equal(await zoom.getAttribute('aria-pressed'),'false')
  if(direction==='Left'||direction==='Right'){
   const label=await preset.innerText()
   if(mode==='front')assert.doesNotMatch(label,/°/)
   else {
    // studio-fixture.tsx shoots both sides 34° from the frontal camera.
    const angle=label.match(/(\d+)°/)
    assert.ok(angle&&Math.abs(Number(angle[1])-34)<=2,'Unexpected scan angle: '+label)
   }
   sideLabels.set(direction,label)
   console.log('Angle',label)
  }
  if(direction!=='Front')await takeMap(direction)
  if(direction==='Left'){
   await map.scrollIntoViewIfNeeded()
   const rect=await map.boundingBox()
   // The left ear is on screen right in this fixture.
   const tap=()=>page.touchscreen.tap(rect.x+rect.width*(mode==='front' ? .55 : .7),rect.y+rect.height*.53)
   await tap()
   await tap()
   await page.waitForSelector('.tpg-map-display button[aria-label="Inspect detail at 3×"][aria-pressed=true]',{timeout:8000})
   assert.equal(await preset.getAttribute('aria-pressed'),'true')
   await takeMap('ear')
   await zoom.press('Enter')
   assert.equal(await zoom.getAttribute('aria-pressed'),'false')
   assert.equal(await preset.getAttribute('aria-pressed'),'true')
   await zoom.click()
   assert.equal(await zoom.getAttribute('aria-pressed'),'true')
   console.log('Detail zoom centred and angle preserved')
  }
 }
 const geometry=page.getByRole('group',{name:'Inspect geometry'})
 const views=['L 45°','R 45°',...(mode==='front'?[]:['L 90°','R 90°']),'L 135°','R 135°','Crown','Chin']
 assert.deepEqual(await geometry.getByRole('button').allTextContents(),views)
 for(const [i,view] of views.entries()){
  await button(i===1?'Mesh':'Shape').click()
  await button(view).click()
  assert.equal(await button(view).getAttribute('aria-pressed'),'true')
  assert.equal(await page.locator('.tpg-map-check').count(),0)
  await takeMap('section-'+i)
 }
 await button('Photo').click()
 await button('Reset').click()
 assert.equal(await angleButton('Front').getAttribute('aria-pressed'),'true')
 await button('Try on body').click()
 await map.waitFor({state:'detached'})
 console.log('3D map inspected before try-on')
 await ready()
 await page.locator('.tpg-studio-angles img').first().waitFor()
 assert.equal(await page.locator('.tpg-studio-angles img').count(),4)
 const report=await page.locator('.tpg-studio-fit').innerText()
 console.log('Fit',report)
 assert.equal(await page.getByRole('combobox',{name:'Hair'}).inputValue(),'photo')
 assert.match(report,mode==='front'?/Front sampled/:/Back sampled/)
 if(mode!=='front'&&process.env.AVATAR_SCAN_GRADIENT==='1'){
  assert.match(report,/Contours · 4 views/)
  assert.match(report,/Ears · Both sampled/)
  assert.match(report,/Neck texture · 4 views/)
 }
 await page.locator('.tpg-studio-angles button').nth(1).click()
 assert.ok(await page.getByLabel('Close enlarged view').isVisible())
 if(mode==='separate'){
  // Count real draw calls on this canvas while the enlarged view is open.
  const result=await page.locator('.player-preview canvas').evaluate(async canvas=>{
   const gl=canvas.getContext('webgl2')
   const draw=gl.drawElements
   let draws=0
   gl.drawElements=function(...args){draws++;return draw.apply(this,args)}
   const frames=async n=>{while(n-->0)await new Promise(requestAnimationFrame)}
   try{
    canvas.closest('.tpg-studio-overlay').scrollTop=100000
    await frames(4)
    if(canvas.getBoundingClientRect().bottom>0)throw Error('Expected an offscreen preview')
    const start=draws
    await frames(4)
    const idle=draws-start
    canvas.scrollIntoView({block:'center'})
    await frames(5)
    return {idle,resumed:draws>start+idle}
   }finally{gl.drawElements=draw}
  })
  assert.deepEqual(result,{idle:0,resumed:true})
  console.log('Offscreen preview paused and resumed',result)
 }
 await page.getByLabel('Close enlarged view').click()
 const capture=async name=>{
  if(!process.env.AVATAR_CAPTURE_DIR)return
  const images=await page.locator('.tpg-studio-angles img').evaluateAll(els=>els.map(el=>el.src))
  for(const [i,image] of images.entries())await writeFile(process.env.AVATAR_CAPTURE_DIR+'/'+mode+'-'+name+i+'.png',Buffer.from(image.split(',')[1],'base64'))
 }
 await capture('preview')
 const body=page.getByLabel('Character body')
 // The input portraits were rendered from Turi. A hard-coded default
 // alone must not pass this check. A manual choice must survive reopening.
 assert.equal(await body.locator('option[value=operator]').count(),0)
 const match=page.locator('.tpg-studio-match')
 assert.match(await match.innerText(),/Suggested from neck.*Turi/)
 assert.equal(await body.inputValue(),'turi')
 await body.selectOption('classic')
 await ready()
 await button('Use suggestion').click()
 await ready()
 assert.equal(await body.inputValue(),'turi')
 for(const id of ['rpm-current','classic']){
  console.log('Selecting',id)
  await body.selectOption(id)
  await ready()
  if(process.env.AVATAR_CAPTURE_DIR)await page.locator('.tpg-studio-preview').screenshot({
   path:process.env.AVATAR_CAPTURE_DIR+'/'+mode+'-body-'+id+'.png'
  })
 }
 await page.locator('input[type=checkbox]').last().check()
 const returnKey='tirana27:career:return-character:account:studio-fixture'
 await page.evaluate(key=>sessionStorage.setItem(key,'media-ali'),returnKey)
 const save=page.getByText('Save on this device',{exact:true})
 for(let i=0;i<2;i++){
  await save.click()
  await page.getByText(/Saved on this device/).waitFor()
  assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),returnKey),null)
  await page.reload()
  await ready()
  await customize()
  await capture('reload'+i+'-')
  if(i===0){
   await button('Inspect 3D head').click()
   await map.waitFor()
   for(const [direction,label] of sideLabels)assert.equal(await angleButton(direction).innerText(),label)
   console.log('Side presets restored')
   assert.equal(await page.locator('.player-preview canvas').count(),0)
   await button('Try on body').click()
   await ready()
  }
  assert.equal(await body.inputValue(),'classic')
  assert.equal(await match.count(),0)
  assert.ok(await page.locator('input[type=checkbox]').last().isChecked())
 }
 await page.getByText('Remove saved avatar',{exact:true}).click()
 await page.getByText(/Personal avatar removed/).waitFor()
 assert.deepEqual(failures,[])
 console.log('Studio passed',mode)
} finally {
 await browser?.close()
 server.close()
}

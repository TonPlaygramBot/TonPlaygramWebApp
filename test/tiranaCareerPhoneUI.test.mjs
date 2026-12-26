import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {build, transform} from 'esbuild';
import {fileURLToPath} from 'node:url';
const filename=new URL('../webapp/src/games/tiranastreets-november/street-career/StreetCareerGame.tsx',import.meta.url);
const source=readFileSync(filename,'utf8');
const css=readFileSync(new URL('../webapp/src/games/tiranastreets-november/street-career/street-career.css',import.meta.url),'utf8');

test('phone source and CSS parse; neutral modal still uses original game pause owner', async()=>{
  await transform(source,{loader:'tsx',format:'esm'});
  await transform(css,{loader:'css'});
  const match=source.match(/const open = \(p: Panel\) => \{([\s\S]*?)\n  \};\n  const resume = \(\) => \{([\s\S]*?)\n  \};/);
  assert.ok(match);
  const calls=[];
  const runtime={current:{ready:true,state:{phase:'playing'},pause:()=>calls.push('pause'),resume:()=>calls.push('resume')}};
  const [open,resume]=new Function('runtime','reset','setJournalPage','setPanel',`return [(p)=>{${match[1]}},()=>{${match[2]}}]`)(
    runtime,()=>calls.push('release'),p=>calls.push('page:'+p),p=>calls.push('panel:'+p));
  open('journal');
  assert.deepEqual(calls,['pause','release','page:home','panel:journal']);
  resume();
  assert.deepEqual(calls.slice(-2),['panel:null','resume']);
  runtime.current.state.phase='finished';
  const old=calls.length;
  resume();
  assert.equal(calls.length,old);
  assert.match(source,/onCancel=\{\(e\) => \{\s*e.preventDefault\(\);\s*resume\(\);/);
});
test('launcher stays in existing journal, retains all three pages, and keeps native focus and close behavior',()=>{
  assert.match(source,/aria-label="Open game phone"[^\n]+menuClickAction\(\(\) => open\('journal'\)\)/);
  for (const page of ['jobs','operations','settings']) assert.match(source,new RegExp("onClick=\\{\\(\\) => setJournalPage\\('"+page+"'\\)\\}"));
  assert.match(source,/journalPage !== 'settings' && journalPage !== 'home'/);
  assert.match(source,/className="tsc-phone-app" key=\{journalPage\}/);
  assert.match(source,/aria-label="Back to phone home" disabled=\{journalPage==='home'\}/);
  assert.match(source,/aria-label="Phone home"/);
  assert.match(source,/aria-label="Close game phone"[^\n]+onClick=\{resume\}/);
  assert.match(source,/querySelector<HTMLElement>\('h2'\)\?\.focus\(\)/);
  assert.match(css,/\.tsc-dialog\.tsc-phone-dialog\[open\]/);
  assert.match(css,/\.tsc-phone-app\s*\{[^}]*overflow:auto;[^}]*touch-action:pan-y/);
  assert.match(css,/\.tsc-phone-dialog \.tsc-phone-nav button\s*\{[^}]*min-height:44px/);
});
test('analytic S25 silhouette fits eight portrait/landscape viewport sizes including safe-area allowance',()=>{
 const p=Number(css.match(/var\(--phone-room\) \* (\.[0-9]+)/)[1]);
 const l=Number(css.match(/var\(--phone-room\) \* (2\.[0-9]+)/)[1]);
 assert.ok(Math.abs(p-70.5/146.9)<1e-6);
 assert.ok(Math.abs(l-146.9/70.5)<1e-6);
 for(const [w,h] of [[320,568],[360,800],[390,844],[430,932],[568,320],[800,360],[844,390],[932,430]]){
   const land=w>h, room=h-24-32, sides=w-16-24;
   const width=Math.min(w*.94,room*(land?l:p),land?680:400,sides);
   const height=Math.min(room,width*(land?70.5/146.9:146.9/70.5));
   assert.ok(width>=190&&width<=sides&&height<=room);
   assert.ok(height-(land?14:20)-8-20-44-44>50, 'usable app body');
 }
});

test('Career loads Tirana Live and its shared hall styles before the phone opens',async()=>{
  const panels=['TiranaLive','VenuePanel','CityCheckout','ClubVisit','CareerConnections'];
  const {metafile}=await build({
    absWorkingDir:fileURLToPath(new URL('.',filename)),
    entryPoints:['StreetCareerGame.tsx', ...panels.map(name=>'city/'+name+'.tsx')],
    outdir:'check',write:false,metafile:true,format:'esm',bundle:true,external:['*']
  });
  const imports=file=>metafile.inputs[file+'.tsx'].imports;
  const eagerly=(file,path)=>assert.ok(imports(file).some(i=>i.path===path&&i.kind==='import-statement'),
    file+' must load '+path+' before the phone is opened');
  eagerly('StreetCareerGame','./city/TiranaLive');
  eagerly('city/TiranaLive','./VenuePanel');
  eagerly('city/TiranaLive','./CityCheckout');
  for(const css of ['venue','tiranaLive','clubVisit','careerConnections'])
    eagerly('StreetCareerGame','./city/'+css+'.css');
  eagerly('StreetCareerGame','../../tirana-social/explore.css');
  for(const name of panels)
    assert.deepEqual(imports('city/'+name).filter(i=>i.path.endsWith('.css')),[],
      'No extra '+name+' stylesheet should be fetched when opening a panel');
});

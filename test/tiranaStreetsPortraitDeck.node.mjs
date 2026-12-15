import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const base=new URL('../webapp/src/games/tiranastreets-november/',import.meta.url);
const css=readFileSync(new URL('street-career/street-career.css',base),'utf8');
const tsx=readFileSync(new URL('street-career/StreetCareerGame.tsx',base),'utf8');
const railCss=readFileSync(new URL('weapon-switcher.css',base),'utf8');
const carriedCss=readFileSync(new URL('carried-weapon-hud.css',base),'utf8');
const block=css.slice(css.indexOf('/* Portrait thumb deck.'));
const rules = name=>block.match(new RegExp('(?:^|[;{]\\s*)'+name+':([^;]+);','m'))?.[1];
const px = (name,pattern)=>Number(rules(name)?.match(pattern)?.[1]);

test('portrait only; leave the centered header, direct slots and pointer claims alone',()=>{
 assert.match(block,/@media \(orientation:portrait\) and \(max-width:600px\)/);
 assert.doesNotMatch(block,/\.tsc-header|tsc-look\s*\{/i);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)/);
 assert.match(tsx,/pointerDown\(id,'move',x,y\)/);
 assert.match(tsx,/aria-label=\{primary.label\}/);
 assert.match(block,/\.tsc-slot-primary \{ grid-area:3\/2/);
 assert.match(block,/\.tsc-slot-jump \{ grid-area:2\/2/);
 assert.match(block,/\.tsc-slot-vault \{ grid-area:2\/1/);
 assert.match(block,/\.tsc\.is-left-handed:has\(\.ts-weapon-quickhud\) \.tsc-actions \{ direction:rtl/);
});

test('mobile deck leaves positive gaps and a clear look corridor at each control size',()=>{
 const inset=px('--tsc-deck-inset',/max\((\d+)px,/);
 const railBase=px('--tsc-deck-bottom',/calc\((\d+)px \+/);
 const gap=px('--tsc-deck-gap',/(\d+)px/);
 const footBaseDelta=px('--tsc-foot-base',/\+ (\d+)px/);
 assert.match(railCss,/width:48px;height:48px;min-width:48px/);
 const hit=48;
 const count=Number(carriedCss.match(/\.tsc-carried-count\s*\{[^}]*height:(\d+)px/)?.[1]);
 const countGap=Number(carriedCss.match(/\.tsc-carried-count\s*\{[^}]*margin:0 auto (\d+)px/)?.[1]);
 const meterBottom=Number(css.match(/:has\(\.tsc-carried-gear\)>footer\s*\{[^}]+\+ (\d+)px\)/)?.[1]);
 for(const [w,h] of [[360,800],[390,844]])for(const safe of [0,28])for(const horizontalInset of [0,18])for(const size of [48,54,64]){
  const stick=Math.max(96,Math.min(116,w*.28));
  const edge=Math.max(inset,horizontalInset);
  const railBottom=railBase+safe,footBase=railBottom+footBaseDelta;
  const actionsWidth=2*size+gap,actionsTop=footBase+3*size+2*gap;
  const contextBottom=actionsTop+10,accessBottom=actionsTop+94;
  const cameraBottom=footBase+stick+64,sprintTop=footBase+stick+8+hit;
  const countTop=railBottom+hit+countGap+count;
  assert.ok(railBottom+meterBottom>countTop);
  assert.ok(footBase>=railBottom+meterBottom+5);
  assert.ok(w-2*edge-actionsWidth-stick>=64);
  assert.equal(cameraBottom-sprintTop,8);
  assert.equal(accessBottom-(contextBottom+74),10);
  assert.ok(accessBottom+2*hit+6<h-130);
 }
});

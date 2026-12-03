// A reusable art and review kit, intentionally not mounted by either game.
export const MUNICIPAL_KIOSK_SOURCE='https://tirana.al/uploads/2025/2/20250213150444_njoftim-publik-kioska.pdf';
export const KIOSK_LIMITS=Object.freeze({width:2.8,depth:1.8,eave:.50,pedestrianGap:2.35});

// A dataset tag can describe a street unit, indoor counter, parking booth or
// dismantled structure. Never turn these review rows into renderer placements.
export function kioskReviewRows(...sources){
 const rows=new Map();
 for(const records of sources)for(const r of records){
  if(r?.tags?.shop!=='kiosk'&&r?.tags?.building!=='kiosk')continue;
  if(!/^(node|way|relation)\/[1-9]\d*$/.test(r.id||''))continue;
  const previous=rows.get(r.id),p=r.point??r.p;
  const point=Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)?[...p]:previous?.point??null;
  rows.set(r.id,{id:r.id,point,name:r.tags.name?.trim()||r.name?.trim()||previous?.name||'',state:'unreviewed'});
 }
 return [...rows.values()].sort((a,b)=>a.id.localeCompare(b.id));
}

// These are original parts for one type of municipal trade kiosk, not a
// replica of an observed site. Typical enclosure uses powder-coated steel,
// a glazed counter with a manual slatted shutter and an under-eave LED strip.
export function municipalKioskParts({closed=false}={}){
 const body=0x40524e,frame=0x343b3b,pane=0x4c6365,bare=0x939b96,roof=0x414746;
 const out=[];
 const box=(color,x,y,z,w,h,d,emit=false)=>out.push({color,x,y,z,w,h,d,emit});
 box(frame,0,.065,0,2.72,.13,1.76);
 box(body,0,1.18,-.83,2.71,2.21,.09);
 for(const x of [-1.315,1.315])box(body,x,1.18,0,.086,2.21,1.67);
 box(body,0,.53,.82,2.59,.86,.10);
 box(frame,0,1.035,.83,2.58,.08,.19);
 box(roof,0,2.39,0,3.38,.29,2.40);
 box(frame,0,2.16,.81,2.59,.17,.14);
 for(const x of [-1.14,0,1.14])box(frame,x,1.59,.84,.065,1.02,.09);
 if(closed){
  box(bare,0,1.59,.883,2.21,1.00,.055);
  for(let j=0;j<12;j++)box(frame,0,1.13+j*.081,.916,2.21,.017,.022);
 }else{
  box(pane,0,1.58,.784,2.21,.94,.026);
  box(bare,0,2.03,.877,2.20,.125,.08);
  box(0xffe0a9,0,2.23,.94,1.92,.023,.04,true);
 }
 // Narrow non-interactive rear access leaf, inset well below the fascia.
 box(frame,.61,1.10,-.89,.74,1.85,.03);
 box(body,.61,1.10,-.91,.68,1.78,.03);
 box(bare,.86,1.005,-.935,.055,.045,.025);
 return out;
}

import { schedules } from './shopHours';

// One atlas. The upper half follows windowPlan.showcase. The lower half holds
// weekly plates, two hanging plaques and a smaller Career pastry engraving.
export const glassAtlasSize = 1536;
export const words = [
  'KAFE','RESTORANT','FURRË','FRUTA • PERIME',
  'MARKET','FARMACI','PARUKERI','BAR',
  'MODË','KËPUCË','TELEFONI','ELEKTRONIKË',
  'LULE','BUKURI','LIBRA','STOLI',
  'PASTIÇERI'
] as const;
// Share the exact same cells between the canvas and instance UVs. Leave
// the last four columns of the final two rows to timetables if they grow.
export const etchingCells = words.map((_,i) => {
  if(i<16)return {x:i%4*384,y:Math.floor(i/4)*192,w:384,h:192};
  if(i===16 && schedules.length<=140)return {x:1152,y:1376,w:304,h:152};
});
const days:Record<string,string>={Mo:'Hën',Tu:'Mar',We:'Mër',Th:'Enj',Fr:'Pre',Sa:'Sht',Su:'Die'};
export function weeklyLines(raw:string){
  if(raw==='24/7')return [['ÇDO DITË','24 / 7']];
  const rows:string[][]=[];
  for(const entry of raw.split('; ')){
    const [day,range]=entry.includes(' ')?entry.split(' '):['Mo-Su',entry];
    const label=day==='Mo-Su'?'Çdo ditë':day.split('-').map(k=>days[k]).join('–');
    for(const [j,span] of range.split(',').entries()){
      rows.push([j?'':label,span==='closed'||span==='off'?'Mbyllur':span.replace('-','–')]);
    }
  }
  return rows;
}

// Original etchings, one per mapped trade. No guessed brand wordmarks or prices.
// Coordinates are in a 384 x 192 cell with a 96 x 82 pictogram over the type.
export const emblems=[
  'M-32 -6 H27 V2 Q26 24 0 24 H-5 Q-32 24 -32 -6Z M27 -4 C53 -11 47 15 24 13 M-38 29 H39 M-14 -14 C-25 -22 -6 -25 -16 -33 M3 -14 C-9 -21 13 -24 2 -34',
  'M-38 16 C-35 -26 35 -26 38 16 Z M-45 23 H45 M0 -16 V-26 M-6 -26 H6 M-26 6 Q-22 -2 -16 -4',
  'M-44 14 Q-29 -33 22 -24 Q58 -18 38 9 C16 33 -50 37 -44 14 Z M-26 -7 Q-14 -6 -15 6 M-6 -19 Q8 -17 8 -1 M18 -22 Q29 -17 30 -8',
  'M0 -10 C-55 -33 -32 37 -8 28 Q0 24 9 28 C35 36 54 -34 0 -10 Z M0 -5 Q4 -19 -7 -30 M2 -15 Q5 -35 26 -29 Q19 -14 2 -15 M-21 5 Q-21 -1 -18 -4',
  'M-38 -6 H38 L29 27 H-29 Z M-25 -8 L-9 -30 M25 -8 L9 -30 M-16 3 L-13 17 M0 3 V17 M16 3 L13 17',
  'M-10 -30 H10 V-10 H30 V10 H10 V30 H-10 V10 H-30 V-10 H-10 Z',
  'M-6 4 L32 -29 Q24 -11 4 3 L-15 18 M6 4 L-32 -29 Q-24 -11 -4 3 L15 18 M-15 18 A10 10 0 1 0 -15 19 M15 18 A10 10 0 1 1 15 19',
  'M-32 -24 H32 L0 7 Z M0 7 V28 M-17 28 H17 M-19 -13 H19 M1 -6 L25 -33',
  'M-9 -18 A10 10 0 1 1 3 -10 L0 -4 V1 M0 1 L-39 19 Q-44 25 -37 25 H37 Q44 25 39 19 Z',
  'M-39 -13 L-18 -24 Q-12 -14 23 1 Q41 5 39 21 H-39 Z M-39 13 H35 M-14 -15 L-21 -6 M-2 -10 L-10 0 M11 -4 L4 6',
  'M-17 -30 H17 Q21 -30 21 -26 V26 Q21 30 17 30 H-17 Q-21 30 -21 26 V-26 Q-21 -30 -17 -30 M-6 -21 H6 M-3 22 H3',
  'M-34 -24 H34 V17 H-34 Z M-44 25 H44 M-18 -7 L-24 0 L-18 7 M18 -7 L24 0 L18 7 M-6 9 L5 -10',
  'M0 8 Q-28 -1 0 -33 Q28 -1 0 8 M-9 6 Q-36 1 -37 -19 Q-19 -15 -13 -7 M9 6 Q36 1 37 -19 Q19 -15 13 -7 M0 8 V32 M0 26 Q-22 29 -28 14 Q-4 13 0 26 M1 23 Q5 12 21 12',
  'M-35 -11 Q-26 -28 -8 -6 Q-3 -18 13 -28 Q26 -33 33 -8 C21 11 8 20 -3 28 Q-30 16 -35 -11 Z M-29 -5 Q-9 9 27 -6',
  'M0 -15 Q-21 -28 -36 -23 V19 Q-22 14 0 26 Q22 14 36 19 V-23 Q21 -28 0 -15 V26 M-28 -11 L-9 -5 M-28 0 L-9 6 M28 -11 L9 -5 M28 0 L9 6',
  'M-40 -7 L-22 -26 H22 L40 -7 L0 31 Z M-40 -7 H40 M-22 -26 L-14 -7 L0 31 L14 -7 L22 -26 M-14 -7 L0 -26 L14 -7',
  'M-37 -5 L15 -21 Q32 -18 37 -5 H-37 V24 H37 V-5 M-37 10 H37 M-43 30 H43 M-1 -17 A8 8 0 1 1 0 -17 Z M-1 -33 Q1 -40 9 -40'
];
function etching(c:CanvasRenderingContext2D,slot:number){
  const cell=etchingCells[slot];
  if(!cell)return;
  c.save();
  c.translate(cell.x+cell.w/2,cell.y+cell.h/2);
  c.scale(cell.w/384,cell.h/192);
  const bakery=slot===2||slot===16;
  const dark=slot===5?'#00443c':bakery?'#562911':'#152831';
  const warm=slot===0||slot===1||bakery||slot===7;
  const ivory=warm?'#ffeaba':'#fffefa';
  const colour=slot===5?'#96ffd5':warm?'#efbc78':'#d3f1f3';
  c.lineCap='round';c.lineJoin='round';c.textAlign='center';
  c.font=(warm?'bold 42px Georgia,serif':'bold 39px Arial,sans-serif');
  for(const outline of [true,false]){
    c.fillStyle=ivory;
    c.strokeStyle=outline?dark:ivory;c.lineWidth=outline?10:4;
    c.save();c.translate(0,-38);c.stroke(new Path2D(emblems[slot]));c.restore();
    if(outline)c.strokeText(words[slot],0,42,328);
    else c.fillText(words[slot],0,42,328);
    c.strokeStyle=outline?dark:colour;c.lineWidth=outline?7:3;
    c.stroke(new Path2D('M-148 -34 H-72 L-62 -39 L-72 -44 H-110 M148 -34 H72 L62 -39 L72 -44 H110 M-115 64 H-15 M115 64 H15 M-6 64 L0 58 L6 64 L0 70 Z'));
  }
  c.restore();
}

function plate(c:CanvasRenderingContext2D,raw:string,i:number){
  const rows=weeklyLines(raw), n=rows.length;
  c.save();c.translate((i%16)*96,768+Math.floor(i/16)*76);
  c.fillStyle='#122329';c.fillRect(2,2,92,72);
  c.strokeStyle='#ddc897';c.strokeRect(4.5,4.5,87,67);
  c.textAlign='center';c.font='bold 10px sans-serif';
  c.fillStyle='#ffe5a8';c.fillText('O R A R I',48,17);
  c.fillStyle='#fffdf3';
  if(n===1){
    c.font='bold 11px sans-serif';c.fillText(rows[0][0],48,35,75);
    c.font=raw==='24/7'?'bold 21px sans-serif':'bold 14px sans-serif';
    c.fillText(rows[0][1],48,57,79);
  }else rows.forEach(([label,span],j)=>{
    const y=48+(j-(n-1)*.5)*16;
    c.font='bold 9px sans-serif';c.textAlign='left';c.fillText(label,7,y,30);
    c.textAlign='right';c.fillText(span,89,y,50);
  });
  c.restore();
}
export function drawGlassAtlas(){
  if(typeof document==='undefined'||typeof Path2D==='undefined')return;
  const atlas=document.createElement('canvas');
  atlas.width=atlas.height=glassAtlasSize;
  const c=atlas.getContext('2d');
  if(!c)return;
  words.forEach((_,i)=>etching(c,i));
  schedules.forEach((raw,i)=>plate(c,raw,i));
  // The final row starts after the first 144 timetable cells.
  if(schedules.length<=144)for(const [i,text] of ['HAPUR','MBYLLUR'].entries()){
    c.save();
    c.translate(i*208,1452);
    c.fillStyle='#f2dcc0';c.fillRect(5,5,198,66);
    c.fillStyle=i?'#7e2b25':'#125248';c.fillRect(8,8,192,60);
    c.font='bold 32px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#fff6df';c.fillText(text,104,39,177);
    c.restore();
  }
  return atlas;
}

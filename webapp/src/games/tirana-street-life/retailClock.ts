import {doorHours,schedules} from './shopHours';

// Scheduling is purely visual. All hosts share the same minute of the
// simulated week, including shifts carried over from the preceding day.
const days=['Mo','Tu','We','Th','Fr','Sa','Su'];
const day=1440,week=day*7;

export function weeklyIntervals(text:string){
 const spans:number[]=[];
 if(text==='24/7')return [0,week];
 for(const row of text.split('; ')){
  const [label,hours]=row.includes(' ')?row.split(' '):['Mo-Su',row];
  if(hours==='off'||hours==='closed')continue;
  const [a,b=a]=label.split('-'),start=days.indexOf(a),end=days.indexOf(b);
  if(start<0||end<0)throw new Error('Unknown day '+label);
  for(const range of hours.split(',')){
   const [h,m,k,n]=range.split(/[:-]/).map(Number);
   const from=h*60+m,to=k*60+n;
   if(!(from>=0&&from<day&&to>=0&&to<=day))throw new Error('Unknown shift '+range);
   for(let i=0;i<=(end-start+7)%7;i++){
    const midnight=(start+i)%7*day;
    const until=midnight+to+(to<=from?day:0);
    spans.push(midnight+from,Math.min(week,until));
    if(until>week)spans.push(0,until-week);
   }
  }
 }
 return spans;
}
const openings=schedules.map(weeklyIntervals);
export function weekMinute(hour:number,weekday=2){
 return ((weekday*day+Math.floor(hour*60))%week+week)%week;
}

export function shopOpen(id:string,minute:number|undefined){
 if(minute===undefined||!Number.isFinite(minute))return;
 const slot=doorHours.get(id);
 if(slot===undefined)return;
 const shifts=openings[slot];
 for(let i=0;i<shifts.length;i+=2)if(minute>=shifts[i]&&minute<shifts[i+1])return true;
 return false;
}

// Only the last minute before a status change animates (three seconds on
// the city clock). Look ahead through midnight and Sunday, including split
// shifts. No clock or no schedule means no motion, even when the viewer moves.
export function shutterTravel(id:string,minute:number|undefined,open:boolean|undefined,fraction:number) {
 if (minute===undefined || open===undefined || !(fraction>0) ||
     shopOpen(id,(minute+1)%week)===open) return 0;
 const t=Math.min(fraction,1);
 return t*t*(3-2*t);
}

// Keep the printed face visible in daylight. Only its backlight follows
// the shutter, including the smooth transition on either side of midnight.
export function signPower(open:boolean|undefined,travel:number){
 return open===undefined?1:0.06+0.94*(open?1-travel:travel);
}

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

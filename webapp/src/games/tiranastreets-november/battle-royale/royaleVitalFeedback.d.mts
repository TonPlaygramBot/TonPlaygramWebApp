type Vitals={health:number;armor:number};
export function royaleVitals(health?:number,armor?:number):Vitals;
export function royaleVitalFeedback(previous:Vitals|null,current:Vitals|null):{
 health:number;armor:number;kind:'health-loss'|'shield-loss'|'recovery'
}|null;

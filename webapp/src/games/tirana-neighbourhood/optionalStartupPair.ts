/** Bounded atomic visual asset startup; late or missing members keep the old
 * material, while any late texture is disposed rather than installed. */
export function startOptionalStartupPair<T>(
 loaders:readonly [()=>Promise<T>,()=>Promise<T>],
 commit:(first:T,second:T)=>void,release:(value:T)=>void,timeoutMs=10_000,
){
 let closed=false,haveFirst=false,haveSecond=false;
 let first:T|undefined,second:T|undefined,resolveReady:(value:boolean)=>void=()=>{};
 const ready=new Promise<boolean>(resolve=>{resolveReady=resolve;});
 const timer=setTimeout(()=>cancel(),timeoutMs);
 function cancel(){
  if(closed)return;closed=true;clearTimeout(timer);
  if(haveFirst)release(first!);
  if(haveSecond&&(!haveFirst||second!==first))release(second!);
  first=second=undefined;haveFirst=haveSecond=false;resolveReady(false);
 }
 function accept(index:number,value:T){
  if(closed){release(value);return;}
  if(index===0){first=value;haveFirst=true;}else{second=value;haveSecond=true;}
  if(!haveFirst||!haveSecond)return;
  try{commit(first!,second!);}catch{cancel();return;}
  closed=true;clearTimeout(timer);first=second=undefined;haveFirst=haveSecond=false;resolveReady(true);
 }
 for(const [index,load] of loaders.entries()){
  if(closed)break;
  try{Promise.resolve(load()).then(value=>accept(index,value),cancel);}catch{cancel();}
 }
 return {ready,cancel};
}

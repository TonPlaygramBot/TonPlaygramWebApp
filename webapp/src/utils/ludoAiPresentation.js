// Presentation only; keep generated local AI identities distinct, preserving
// the first valid user-provided country overrides. Never touch online users.
export function chooseDistinctLudoAiFlags(overrides, available, count, nameOf, random=Math.random) {
  const result=[], flags=new Set(), names=new Set();
  const name=flag=>String(nameOf(flag)||flag||'').trim().toLowerCase();
  const availableSet=new Set(available);
  const canUse=flag=>availableSet.has(flag)&&!flags.has(flag)&&name(flag)&&!names.has(name(flag));
  const add=flag=>{flags.add(flag);names.add(name(flag));result.push(flag);};
  for(const flag of Array.isArray(overrides)?overrides:[]){
    if(result.length>=count)break;
    if(canUse(flag))add(flag);
  }
  while(result.length<count){
    const choices=available.filter(canUse);
    if(!choices.length)break;
    const i=Math.min(choices.length-1,Math.max(0,Math.floor(random()*choices.length)));
    add(choices[i]);
  }
  return result;
}

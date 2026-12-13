// Keep existing service vehicles, cycle slots and collection IDs stable as the
// city scales. Fill the shortfall evenly from plain sedans, without any new
// actors or random draws. Index by traffic ID so a partial save has the same mix.
export function cityFleet(count,bikeTypes){
  const fleet=[],sedans=[];
  let bikes=0;
  const nextBike=()=>bikeTypes[bikes++ % bikeTypes.length];
  for(let i=0;i<count;i++){
    const model=i%8===0?'motorbike':(i<96?i%19===0:i%211===0)?'police':
      i%5===0?'taxi':i%7===0?'sedan-sports':i%11===0?'city-car':'sedan';
    if(model==='sedan'&&i%10!==1)sedans.push(i);
    fleet.push({model,bike:model==='motorbike'?nextBike():null});
  }
  const missing=Math.min(sedans.length,Math.max(0,100*bikeTypes.length-bikes));
  for(let i=0;i<missing;i++){
    const slot=sedans[Math.floor((i+.5)*sedans.length/missing)];
    fleet[slot]={model:'motorbike',bike:nextBike()};
  }
  return fleet;
}

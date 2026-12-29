// Player-reported count opposite Shard Lounge (OSM node/7864214122).
// Authored offsets along the opposite verge, not eight inferred OSM pins.
export function shardBins(roads,ground) {
  const rows=[];
  for(const [id,slots] of [['676776821:24',[1.4,3.45,5.5]],['676776821:25',[.94,2.94,4.94,6.94,8.94]]]){
    const r=roads.find(road=>road.id===id);
    if(!r||r.name!=='Rruga Todi Shkurti'||r.walk||r.bridge||r.tunnel)return [];
    const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
    const verge=4.3;
    for(const d of slots){
      if(d>=len)return [];
      const x=r.a[0]+(dx*d+dz*verge)/len,z=r.a[1]+(dz*d-dx*verge)/len;
      rows.push({id:'shard-verge-'+rows.length,kind:'waste_container',x,z,y:ground(x,z)+.065,
        point:[x,z],yaw:Math.atan2(dz,-dx),placement:'Career · player-reported row, authored placement'});
    }
  }
  return rows;
}

export function unpackRecords({keys,defaults,rows}){
 return rows.map(row=>{
  const record={};
  let cursor=1;
  for(let i=0;i<keys.length;i++)record[keys[i]]=row[0]&(1<<i)?row[cursor++]:defaults[i];
  return record;
 });
}

// The generator provides a literal matching its archived schema. This keeps
// a single compact object shape on mobile instead of dynamically adding
// 27 properties per road. Each road still owns its two endpoint arrays.
export function unpackSegments({ways,segments,points},expand){
 const byId=new Map();
 for(const way of unpackRecords(ways))byId.set(way.way,way);
 return segments.map(row=>expand(byId.get(row[0]),row[1],points[row[2]],points[row[3]]));
}

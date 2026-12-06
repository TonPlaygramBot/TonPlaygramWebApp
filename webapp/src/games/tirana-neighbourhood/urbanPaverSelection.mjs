// Only mapped pedestrian paving stones qualify. Absence of a tag is not evidence.
export function usesMeasuredPavers(road){
 return road?.walk===true&&!road.bridge&&!road.tunnel&&road.highway!=='steps'&&road.tags?.highway!=='steps'&&road.tags?.surface==='paving_stones';
}

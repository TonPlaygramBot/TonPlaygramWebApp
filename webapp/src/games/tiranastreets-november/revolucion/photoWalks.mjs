import { directionsTo } from './cityWalk.mjs';

// Each assignment follows the existing walking graph. Reverse a chain when
// that gives a shorter walk from the player's position to the first stop.
export const photoWalks=[
 {title:'Përgjatë bulevardit',stops:[1,2,5]},
 {title:'Në këmbë në qendër',stops:[3,0,5]},
 {title:'Nga lindja në perëndim',stops:[4,5,0,6]},
 {title:'Shtatë zërat e Tiranës',stops:[1,2,4,5,0,3,6]}
];

const origin={x:0,z:0};
const leg=(a,b)=>directionsTo(a,origin,b).distance;
export function planWalk(index, distances) {
 const route=photoWalks[index];
 if(!Number.isInteger(index)||!route)return null;
 const stops=route.stops.slice();
 if(distances[stops.at(-1)]<distances[stops[0]])stops.reverse();
 let meters=distances[stops[0]];
 for(let i=1;i<stops.length;i++)meters+=leg(stops[i-1],stops[i]);
 return {index,stops,meters:Math.ceil(meters)};
}

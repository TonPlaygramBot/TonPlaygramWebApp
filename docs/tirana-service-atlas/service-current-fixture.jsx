import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CityMap as Career} from './src/games/tiranastreets-november/map/CityMapCore';
import {CityMap as Racing} from './src/games/tiranastreets/map/CityMapCore';
const mode=new URLSearchParams(location.search).get('mode')==='racing'?'racing':'career';
const Map=mode==='racing'?Racing:Career;
window.fixtureDestinations=[];
function Fixture(){
 const [dest,setDest]=useState(null);
 return <main style={{padding:8}}><Map large player={{x:-396.928,z:-314.259,heading:0}} state={null} route={[]} destination={dest} onDestination={(p,stop)=>{window.fixtureDestinations.push({p,stop});setDest(p)}}/></main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);

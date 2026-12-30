import * as T from 'three';
import { Parts } from '../../../tirana-environment/parkEquipment';
import type { CityVenue } from './venues.mjs';

function sign(place: CityVenue) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.fillStyle = '#10242b';
  c.fillRect(0, 0, 512, 128);
  c.fillStyle = '#6bf2ce';
  c.beginPath();
  c.arc(65, 64, 42, 0, 2*Math.PI);
  c.fill();
  c.fillStyle = '#10242b';
  c.beginPath();
  c.moveTo(54, 40);
  c.lineTo(89, 64);
  c.lineTo(54, 88);
  c.fill();
  c.fillStyle = '#fff6df';
  c.font = '900 45px system-ui';
  c.fillText('TonPlayGram', 130, 60, 354);
  c.font = 'bold 25px system-ui';
  c.fillStyle = '#7af0cc';
  const title = place.games[0].slug === 'poolroyale' ? 'BILARDO  /  SNOOKER' : place.games[0].name.toUpperCase();
  c.fillText(title, 132, 99, 354);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// Positive local Z points out of the shell. Even the cap and door pulls
// stay inside the existing pedestrian collision radius of the wall.
export function clubFront(place: CityVenue) {
  const group = new T.Group();
  group.name = 'TPG · ' + place.id + ' · entrance';
  const p = new Parts();
  const bronze = 0xba8956, trim = 0x1a282c;
  p.box([0,1.47,.052],[2.92,2.94,.09],trim);
  p.box([0,.045,.158],[2.88,.09,.262],0x998c76);
  p.box([0,2.27,.155],[2.90,.095,.25],0x493f34);
  p.box([0,2.935,.148],[2.92,.055,.265],bronze);
  p.box([0,2.21,.211],[2.82,.022,.035],0xffe2af);
  for (const side of [-1,1]) {
    for (let i=0;i<5;i++) {
      p.box([side*(.94+.108*i),1.15,.139],[.084,2.11,.08],i%2 ? 0x7b5138 : 0x996747);
    }
    p.box([side*.858,1.15,.152],[.047,2.124,.108],bronze);
    p.box([side*.431,1.205,.107],[.774,1.976,.015],0x284a51);
    p.box([side*.431,1.337,.124],[.778,.059,.019],0x7bb4ad);
    p.box([side*.431,.173,.13],[.777,.141,.03],0x536166);
    p.box([side*.022,1.15,.143],[.038,2.12,.066],trim);
    const x = side*.144;
    for (const y of [.776,1.346]) p.rod([x,y,.116],[x,y,.218],.016,bronze);
    p.rod([x,.713,.223],[x,1.405,.223],.021,0xe4b672,10);
  }
  const shell = new T.Mesh(p.finish(), new T.MeshStandardMaterial({ vertexColors:true, roughness:.47, metalness:.21 }));
  shell.receiveShadow = true;
  const fascia = new T.Mesh(new T.PlaneGeometry(2.3,.575),
    new T.MeshBasicMaterial({ map:sign(place) ?? null, toneMapped:false }));
  fascia.position.set(0,2.61,.125);
  group.add(shell,fascia);
  group.rotation.y = place.door!.yaw;
  return group;
}

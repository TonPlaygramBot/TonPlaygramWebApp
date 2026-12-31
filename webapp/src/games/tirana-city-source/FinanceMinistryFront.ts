import type {BufferGeometry} from 'three';
import {Exterior, face, type Face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';

// Bulevardi Dëshmorët e Kombit, way 460695437 v16 (2026-02-07).
// The split between edges 10 and 11 is entrance node 11194659187.
// Detail interpreted from Gklea, October 2019, city-finance.jpg. Number
// and spacing of the more distant bays are estimates, not a survey.
export function financeMinistryFront(edges: FacadeEdge[], h: number, trim: number, glass: number,
  add: (color: number, geometry: BufferGeometry) => void) {
  const anchors = [[4.62,165.57],[1.35,150.4],[3.13,150.01],[1.54,142.66],
    [.01,135.54],[-1.64,135.9],[-4.96,120.52]];
  if (h !== 15 || edges.length !== 35 || !anchors.every(([x,z], i) =>
    Math.hypot(edges[8+i].a[0]-x,edges[8+i].a[1]-z) < .04)) return;

  const o = new Exterior(), ochre = 0xdfc782, shutter = 0x355545;
  const owned = new Set(edges.slice(8,14));
  const south = face(edges[10]), north = face(edges[11]);
  const portal: Face = (x,y,d) => x < 0 ? south(x+edges[10].length/2,y,d) : north(x-edges[11].length/2,y,d);

  function window(f: Face, x: number, y: number, w: number, height: number, closed: boolean) {
    o.pane(f,trim,x,y,w+.21,height+.22,.146);
    if (!closed) o.pane(f,glass,x,y,w,height,.171);
    for (const side of [-1,1]) {
      const width = closed ? w*.49 : .29;
      o.pane(f,shutter,x+side*(closed ? w/4 : w/2+.138),y,width,height,.2);
    }
    o.pane(f,trim,x,y,.045,height,.213);
    o.ledge(f,trim,x,y-height/2-.093,w+.345,.12,.307,.094);
  }

  function roundHead(f: Face, x: number, panel=true) {
    const local: Face = (u,y,d) => f(u+x,y,d);
    if (panel) {
      o.pane(f,ochre,x,9.486,1.92,3.51,.073);
      o.ledge(f,trim,x,11.264,2.115,.18,.271,.054);
      o.pane(f,trim,x,11.082,1.985,.143,.117);
    }
    o.arch(local,trim,.63,8.207,9.896,.137,8);
    o.arch(local,shutter,.535,8.31,9.896,.164,8);
    o.pane(f,trim,x,9.357,.035,2.12,.181);
    o.ledge(f,trim,x,8.245,1.33,.118,.325,.072);
  }

  for (const e of owned) {
    const f = face(e), width = e.length;
    // The old second string course ran straight across the tall shutters.
    // Keep both courses in the masonry, including on the two short returns.
    const centre = e === edges[10] || e === edges[11];
    const end = e === edges[10] ? -1 : 1;
    // Extend to the outer skin of the perpendicular returns at each corner.
    o.pane(f,ochre,centre ? .033*end : 0,3.757,centre ? width+.066 : width,7.514,.066);
    o.pane(f,trim,centre ? .049*end : 0,.614,centre ? width+.098 : width,1.228,.098);
    for (const [y,height,depth] of [[3.56,.16,.174],[7.52,.238,.343],[14.73,.485,.356]]) {
      o.ledge(f,trim,0,y,width,height,depth);
    }
    o.pane(f,trim,0,7.239,width,.157,.119);
    o.pane(f,trim,0,14.245,width,.177,.114);
    if (width < 3) continue;
    const bays = centre ? 2 : 4;
    for (let i=0; i<bays; i++) {
      const x = centre ? end*(3.606+2.501*i) : ((i+.5)/bays-.5)*width;
      const side = centre ? portal : f;
      window(side,x,2.187,1.01,1.452,i%2 === 1);
      window(side,x,5.437,1.082,2.071,i%2 === 0);
      roundHead(side,x);
      window(side,x,12.715,1.237,1.166,false);
    }
  }

  // The bow above the paired columns has a closed soffit. Its upper bays
  // and the portico use the same finish batches as the wings.
  const f = portal;
  const bow: Face = (x,y,d) => f(x,y,d+1.184-.132*x*x);
  for (let i=-4; i<4; i++) {
    const l = i*.56, r = l+.56;
    o.quad(ochre,bow(l,7.52,0),bow(r,7.52,0),bow(r,11.21,0),bow(l,11.21,0));
    for (const y of [7.52,11.21]) {
      o.quad(trim,bow(l,y-.14,.12),bow(r,y-.14,.12),bow(r,y+.14,.12),bow(l,y+.14,.12));
      o.quad(trim,f(l,y-.14,0),f(r,y-.14,0),bow(r,y-.14,.12),bow(l,y-.14,.12));
      o.quad(trim,bow(l,y+.14,.12),bow(r,y+.14,.12),f(r,y+.14,0),f(l,y+.14,0));
    }
  }
  for (const s of [-1,1]) {
    const end = 2.24*s;
    const low = s > 0 ? 7.38 : 11.35, high = s > 0 ? 11.35 : 7.38;
    o.quad(ochre,f(end,low,0),f(end,high,0),bow(end,high,.12),bow(end,low,.12));
    // Flat local tangents keep each pair of shutter leaves coplanar.
    const bay: Face = (x,y,d) => f(x+s*.98,y,1.058-.259*s*x+d);
    roundHead(bay,0,false);
    window(f,s*.98,12.715,1.237,1.166,false);
    const x = 1.54*s;
    for (let j=0; j<10; j++) {
      const at = (k: number, y: number) => f(x+.205*Math.cos(k*Math.PI/5),y,.67+.205*Math.sin(k*Math.PI/5));
      o.quad(ochre,at(j,1.078),at(j,7.185),at(j+1,7.185),at(j+1,1.078));
    }
    for (const y of [1.082,7.205]) o.ledge(f,trim,x,y,.555,.364,.951,.382);
  }

  window(f,0,5.329,1.561,1.868,false);
  o.pane(f,trim,0,2.205,2.303,2.753,.128);
  o.pane(f,glass,0,2.179,1.879,2.554,.164);
  o.pane(f,trim,0,2.179,.063,2.554,.19);
  for (const x of [-.117,.117]) o.pane(f,trim,x,2.086,.055,.449,.218);
  for (let j=0; j<6; j++) {
    const height = .15*(6-j);
    o.ledge(f,trim,0,height/2,4.072+j*.179,height,1.028+j*.259);
  }

  o.finish((color,g) => {
    if (color === glass) {
      // Each daylight opening uses the civic shader's local pane UVs.
      const uv = g.getAttribute('uv').array;
      const pane = [0,0,1,0,1,1,1,1,0,1,0,0];
      for (let i=0; i<uv.length; i+=12) uv.set(pane,i);
    }
    add(color,g);
  });
  return owned;
}

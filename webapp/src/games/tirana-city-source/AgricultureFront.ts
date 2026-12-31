import type { BufferGeometry } from 'three';
import { Exterior, face, type Face } from './CentralArchitecture';
import type { FacadeEdge } from './sourceCore.mjs';

type Add = (color: number, geometry: BufferGeometry) => void;

// OSM way 460696070 v13 (2026-02-07), entrance node 11194680686.
// The two long square faces meet at the door. Keep rear bays and fall
// back to generic treatment if either wing or the reviewed height changes.
export function agricultureFront(edges: FacadeEdge[], height: number, trim: number, glass: number, add: Add) {
  const outline = [[-41.57,72.46],[-42.23,69.36],[-66.03,74.44],[-61.57,95.39],[-57.22,115.8],
    [-5.19,104.71],[-7.95,91.77],[-11.01,92.42],[-27.08,81.93]];
  if (height !== 12 || edges.length !== outline.length || !outline.every(([x,z],i) =>
    Math.hypot(edges[i].a[0]-x,edges[i].a[1]-z) < .04)) return;

  // Original relief after Radoslaw Botev, city-agriculture.jpg, 10 June
  // 2018. Depths, shutter states and foliage-obscured openings estimated.
  const o = new Exterior(), panels = new Exterior();
  const green = 0x355545, ochre = 0xdfc782;
  const street = [edges[5],edges[6],edges[7],edges[8],edges[0],edges[1]];

  // Intersect the offset lines at every kink so each stone band closes
  // without stacked end caps or gaps at the two short, blind returns.
  function joint(a: FacadeEdge, b: FacadeEdge) {
    const scale = 1/(1+a.nx*b.nx+a.nz*b.nz);
    return (y: number, depth: number): [number,number,number] =>
      [b.a[0]+(a.nx+b.nx)*depth*scale,y,b.a[1]+(a.nz+b.nz)*depth*scale];
  }
  for (const [i,e] of street.entries()) {
    const f = face(e);
    const start = joint(street[i-1] ?? edges[4],e);
    const end = joint(e,street[i+1] ?? edges[2]);
    for (const [lo,hi,d] of [[0,.79,.082],[.79,.91,.216],[4.27,4.46,.39],[8.04,8.25,.414],[11.78,12,.314]]) {
      // Stop the low stone courses inside the jambs, clear of both door leaves.
      const left = hi < 1 && e === edges[8] ? (y: number,z: number) => f(1.18-e.length/2,y,z) : start;
      const right = hi < 1 && e === edges[7] ? (y: number,z: number) => f(e.length/2-1.18,y,z) : end;
      o.quad(trim,left(lo,d),right(lo,d),right(hi,d),left(hi,d));
      if (hi < 12) o.quad(trim,left(hi,d),right(hi,d),right(hi,0),left(hi,0));
      if (lo > 0) o.quad(trim,left(lo,0),right(lo,0),right(lo,d),left(lo,d));
    }
    for (const y of [4.144,7.918]) o.pane(f,trim,0,y,e.length,.108,.147);
    if (e.length < 4) plinth(f,0,e.length-.598);
  }

  function plinth(f: Face, x: number, width: number) {
    o.pane(f,trim,x,2.501,width+.318,3.19,.089);
    panels.pane(f,ochre,x,2.236,width,2.282,.119);
    o.pane(f,trim,x,3.426,width+.184,.109,.198);
  }

  function window(f: Face, x: number, y: number, w: number, h: number, closed: boolean) {
    o.pane(f,trim,x,y,w+.214,h+.182,.104);
    if (!closed) o.pane(f,glass,x,y,w,h,.137);
    const leaf = closed ? .498*w : .294;
    for (const side of [-1,1]) {
      const offset = closed ? w/4 : w/2+leaf/2;
      o.pane(f,green,x+side*offset,y,leaf,h,.164);
    }
    o.pane(f,trim,x,y,.055,h,.181);
    const a = x-w/2-.161, b = x+w/2+.161, sill = y-h/2-.066;
    o.quad(trim,f(a,sill-.079,.281),f(b,sill-.079,.281),f(b,sill,.281),f(a,sill,.281));
    o.quad(trim,f(a,sill,.281),f(b,sill,.281),f(b,sill,.06),f(a,sill,.06));
  }

  function arch(f: Face, x: number) {
    const y = 6.558;
    const at = (a: number,r: number,d: number) => f(x+r*Math.cos(a),y+r*Math.sin(a),d);
    // Segmented limestone eyebrow and a central roundel above the lintel.
    for (let j=0; j<8; j++) {
      const a = j*Math.PI/8, b = (j+1)*Math.PI/8;
      o.quad(trim,at(a,1.19,.267),at(b,1.19,.267),at(b,1.023,.176),at(a,1.023,.176));
      o.triangle(ochre,f(x,y,.144),at(a,1.023,.176),at(b,1.023,.176));
    }
    const circle = (i: number) => f(x+.163*Math.cos(i*Math.PI/3),y+.662+.163*Math.sin(i*Math.PI/3),.212);
    for (let j=1; j<5; j++) o.triangle(green,circle(0),circle(j),circle(j+1));
    o.pane(f,trim,x,y,2.442,.143,.279);
    for (const side of [-1,1]) {
      const u = x+side*1.047;
      o.pane(f,trim,u,5.533,.243,2.043,.186);
      for (const v of [4.821,5.489,6.157]) o.pane(f,trim,u,v,.358,.229,.238);
    }
  }

  function wing(f: Face, bays: number[]) {
    for (const [i,x] of bays.entries()) {
      window(f,x,9.379,1.277,1.536,i===5);
      window(f,x,5.526,1.259,1.712,false);
      arch(f,x);
      if (x !== 0 || f !== centre) {
        window(f,x,2.163,1.344,1.679,i%4===1);
        o.pane(f,green,x,.429,.961,.406,.108);
        for (const dx of [-.256,0,.256]) o.pane(f,trim,x+dx,.429,.036,.403,.122);
        for (let j=0; j<6; j++) {
          const point = (a: number,r: number) => f(x+r*Math.cos(a),3.608+r*Math.sin(a),.107);
          const a = Math.PI*j/3;
          o.triangle(ochre,point(a-.63,.097),point(a,.257),point(a+.63,.097));
        }
      }
      if (f === centre && i > 0) plinth(f,(bays[i-1]+x)/2,1.33);
    }
  }
  const l = edges[7], r = edges[8], left = face(l), right = face(r);
  const centre: Face = (x,y,d) => x < 0 ? left(x+l.length/2,y,d) : right(x-r.length/2,y,d);
  wing(centre,[-3,-2,-1,0,1,2,3].map(i=>i*(i<0?l.length:r.length)/3.566));
  for (const [e,count] of [[edges[5],3],[edges[1],6]] as const) {
    wing(face(e),Array.from({length:count},(_,i)=>e.length*((i+.5)/count-.5)));
  }

  // The entrance is mapped, but partly hidden by foliage in the photo.
  // Keep the closed doors within the centre bay and a shallow threshold.
  o.pane(centre,trim,0,1.977,2.717,3.412,.108);
  o.pane(centre,green,0,1.953,2.143,3.157,.15);
  o.pane(centre,glass,0,3.168,1.935,.432,.178);
  o.pane(centre,trim,0,1.954,.057,3.155,.218);
  for (const side of [-1,1]) {
    o.pane(centre,glass,side*.519,1.68,.83,2.178,.191);
    o.pane(centre,trim,side*.141,1.436,.047,.472,.218);
    o.ledge(centre,trim,side*1.218,1.972,.256,3.207,.314,.081);
  }
  o.ledge(centre,trim,0,3.704,2.963,.172,.432);
  for (let i=0; i<3; i++) {
    const h = .134*(3-i);
    o.ledge(centre,trim,0,h/2,2.934+i*.194,h,.461+i*.268);
  }

  o.finish(add,glass);
  // tintMinistryPanels bakes these accents into the shared plaster batch
  // before the real-world texture coordinates replace the marker UVs.
  panels.finish((color,g) => {
    g.getAttribute('uv').array.fill(-1);
    add(color,g);
  });
  return new Set(street);
}

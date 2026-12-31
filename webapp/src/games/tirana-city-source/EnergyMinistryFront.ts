import { Uint8BufferAttribute, type BufferGeometry } from 'three';
import { Exterior, face, type Face } from './CentralArchitecture';
import type { FacadeEdge } from './sourceCore.mjs';

// Temporary markers in the existing plaster batch. The final vertex colours
// are linear multipliers for #dfc782, not an additional texture or material.
const rose=-1, door=-2, raised=-3, bronze=-4;
const finishes: Record<number, [number,number,number]> = {
  [rose]:[180,77,168], [door]:[6,25,24], [raised]:[14,50,40], [bronze]:[123,81,72]
};

// OSM way 462244352 v14, 2026-02-07. Node 11194743987 (2023-09-15)
// marks the entrance, splitting the two long faces towards Sheshi Skënderbej.
// Leave the normal civic fallback in place if the reviewed outline changes.
export function energyMinistryFront(edges: FacadeEdge[], height: number, trim: number, glass: number,
  add: (color: number, g: BufferGeometry) => void) {
  if (edges.length !== 19 || height !== 12) return;
  const anchors = [[24.64,97.34],[22.14,84.06],[25.17,83.5],[34.84,68.65],
    [44.55,53.75],[43.91,50.57],[57.2,47.71]];
  if (!anchors.every(([x,z], i) => Math.hypot(edges[11+i].a[0]-x, edges[11+i].a[1]-z) < .04)) return;

  // city-infrastructure.jpg, 17 Aug 2014, Pudelek / Marcin Szala.
  // Original interpretation of the square elevation. Bay counts, relief
  // and heights are estimates within the existing 12 m visual shell.
  const o = new Exterior(), panels = new Exterior(), green = 0x355545, ochre = 0xdfc782;
  const owned = new Set(edges.slice(11,17));
  for (const e of owned) {
    const f = face(e), w = e.length;
    o.pane(f,trim,0,.5,w,1,.057);
    // Continuous ledges meet the next wall. Skip the buried end caps.
    function belt(y: number,h: number,d: number) {
      const l = -w/2, r = w/2, b = y-h/2, t = y+h/2;
      o.pane(f,trim,0,y,w,h,d);
      o.quad(trim,f(l,t,d),f(r,t,d),f(r,t,0),f(l,t,0));
      o.quad(trim,f(l,b,0),f(r,b,0),f(r,b,d),f(l,b,d));
    }
    belt(1.035,.09,.135);
    for (const y of [4.31,8.38]) {
      belt(y,.22,.38);
      o.pane(f,trim,0,y-.174,w,.106,.175);
    }
    belt(11.85,.25,.26);
    if (w < 4) {
      // The two short returns at the change of alignment are blind.
      panels.pane(f,rose,0,2.08,w-.66,1.96,.072);
      for (const side of [-1,1]) o.pane(f,trim,side*(w/2-.15),2.6,.28,3.07,.105);
    }
  }

  // The full-size Commons original (cityBuildingCatalog, 2014-08-17)
  // shows shuttered openings above and below, gridded lights in between.
  // A bevel with two triangular ends replaces each box sill.
  function window(f: Face, x: number, y: number, width: number, h: number, state: 'closed'|'open'|'grille') {
    const l=x-width/2, r=x+width/2, b=y-h/2, t=y+h/2;
    o.pane(f,trim,x,y,width+.26,h+.24,.088);
    if(state!=='closed'){
      o.pane(f,glass,x,y,width,h,.113);
      o.pane(f,trim,x,y,.045,h,.131);
    }
    if(state==='grille'){
      for(const dy of [-.44,0,.44])o.pane(f,trim,x,y+dy,width,.025,.142);
    }else if(state==='closed'){
      for(const side of [-1,1])o.pane(f,green,x+side*width*.25,y,width*.492,h,.154);
    }else{
      // Hinge at the jamb and swing the outer edge slightly towards the street.
      o.quad(green,f(l-.39,b,.22),f(l,b,.125),f(l,t,.125),f(l-.39,t,.22));
      o.quad(green,f(r,b,.125),f(r+.39,b,.22),f(r+.39,t,.22),f(r,t,.125));
    }
    const a=f(l-.21,b-.047,.296), c=f(r+.21,b-.047,.296);
    const left=f(l-.21,b,.07), right=f(r+.21,b,.07);
    const lo=f(l-.21,b-.168,.07), hi=f(r+.21,b-.168,.07);
    o.quad(trim,a,c,right,left);
    o.quad(trim,lo,hi,c,a);
    o.triangle(trim,lo,a,left);
    o.triangle(trim,c,hi,right);
  }

  function relief(f: Face,x: number,y: number,r: number,d: number) {
    // Faceted bosses catch raking light; no portrait or lettering inferred.
    const rim=(i:number)=>f(x+r*Math.cos(i*Math.PI/5),y+r*Math.sin(i*Math.PI/5),d);
    const peak=f(x,y-.024,d+.091);
    for(let j=0;j<10;j++)panels.triangle(bronze,peak,rim(j),rim(j+1));
  }

  function arch(f: Face, x: number) {
    const y=6.79;
    const at=(a:number)=>f(x+1.172*Math.cos(a),y+1.172*Math.sin(a),.158);
    for(let j=0;j<10;j++)o.triangle(trim,f(x,y,.234),at(j*Math.PI/10),at((j+1)*Math.PI/10));
    relief(f,x,y+.545,.228,.242);
    o.ledge(f,trim,x,y,2.52,.157,.335,.113);
    for(const side of [-1,1]){
      // Split moulding flanking the ornament, with a sloping underside.
      const l=x+(side<0?-1.08:.287),r=x+(side>0?1.08:-.287);
      const a=y+(side<0?.084:.67),b=y+(side>0?.084:.67);
      o.quad(trim,f(l,a,.203),f(r,b,.203),f(r,b+.096,.324),f(l,a+.096,.324));
      o.pane(f,trim,x+side*.919,5.87,.4,1.84,.19);
      for(const dy of [-.63,0,.63])o.pane(f,trim,x+side*.919,5.87+dy,.563,.312,.251);
    }
  }

  function lowerBay(f: Face, x: number, closed: boolean) {
    o.pane(f,green,x,.532,1.01,.483,.087);
    for (const dx of [-.32,-.16,0,.16,.32]) o.pane(f,trim,x+dx,.532,.025,.468,.107);
    for(const dy of [-.085,.085])o.pane(f,trim,x,.532+dy,1.01,.025,.118);
    // The tapered apron sits in front of the plinth belt at each vent.
    o.quad(trim,f(x-.213,.774,.093),f(x+.213,.774,.093),
      f(x+.35,1.28,.241),f(x-.35,1.28,.241));
    window(f,x,2.207,1.543,1.68,closed?'closed':'open');
    // Small radial wall ornaments above the ground-floor openings.
    for (let j=0;j<8;j++) {
      const a = j*Math.PI/4;
      const point = (t: number,r: number) => f(x+Math.cos(t)*r,3.64+Math.sin(t)*r,.082);
      o.triangle(green,point(a-.65,.057),point(a,.256),point(a+.65,.057));
    }
  }

  function elevation(f: Face, width: number, count: number, portal: boolean) {
    const pitch = width/count;
    for (let j=0;j<count;j++) {
      const x = (j-(count-1)/2)*pitch;
      window(f,x,9.65,1.22,1.406,j%3===0?'closed':'open');
      window(f,x,5.878,1.389,1.536,'grille');
      arch(f,x);
      if (!portal || x!==0) lowerBay(f,x,j%4===0);
    }
    for (let j=0;j<=count;j++) {
      const x = (j-count/2)*pitch+(j===0?.32:j===count?-.32:0);
      if(portal && j>0 && j<count) {
        o.pane(f,trim,x,2.598,1.34,3.071,.108);
        panels.pane(f,rose,x,2.08,1.073,1.96,.123);
        o.pane(f,trim,x,3.116,1.269,.119,.18);
      }else o.pane(f,trim,x,2.598,.385,3.071,.108);
      o.pane(f,trim,x,1.072,.642,.261,.16);
      o.pane(f,trim,x,4.003,.703,.256,.186);
    }
  }

  const left = face(edges[14]), right = face(edges[13]);
  const halfLeft = edges[14].length/2, halfRight = edges[13].length/2;
  // Follow each mapped segment, with the centre bay on the entrance node.
  const f: Face = (u,y,d) => u<0 ? left(u+halfLeft,y,d) : right(u-halfRight,y,d);
  elevation(f,4*Math.min(halfLeft,halfRight),7,true);
  for (const i of [11,16]) elevation(face(edges[i]),edges[i].length,3,false);

  // The photographed entrance has green panelled timber leaves under a
  // gridded fanlight, three roundels per jamb and a broad stepped canopy.
  // Still a closed entrance. The existing steps remain the furthest point.
  o.pane(f,trim,0,2.28,3.84,3.475,.102);
  panels.pane(f,door,0,1.753,1.79,2.29,.142);
  o.pane(f,glass,0,3.14,1.79,.391,.153);
  for(let i=-4;i<=4;i++)o.pane(f,trim,.182*i,3.14,.024,.39,.172);
  o.pane(f,trim,0,3.14,1.79,.024,.186);
  panels.pane(f,raised,0,1.754,.052,2.287,.192);
  for(const side of [-1,1]){
    for(const u of [.25,.657])for(let i=0;i<5;i++){
      const x=side*u, y=.879+.437*i;
      panels.pane(f,raised,x,y,.342,.376,.168);
      panels.pane(f,door,x,y,.274,.294,.181);
    }
    panels.pane(f,bronze,side*.107,1.702,.039,.293,.208);
    o.ledge(f,trim,side*1.012,1.99,.198,2.74,.274,.096);
    const x=side*1.501;
    o.ledge(f,trim,x,2.21,.627,3.165,.392,.092);
    o.ledge(f,trim,x,.746,.754,.239,.463,.089);
    for(const y of [1.141,2.221,3.301])relief(f,x,y,.247,.399);
  }
  o.quad(trim,f(-.32,3.29,.264),f(.32,3.29,.264),f(.67,3.91,.552),f(-.67,3.91,.552));
  o.ledge(f,trim,0,3.813,3.941,.168,.592,.079);
  o.ledge(f,trim,0,3.962,4.209,.13,.812,.079);
  o.ledge(f,trim,0,4.072,4.374,.09,.963,.077);
  for (let step=0;step<4;step++) {
    const h = (4-step)*.155;
    o.ledge(f,trim,0,h/2,3.37+.22*step,h,.5+.26*step);
  }

  o.finish(add,glass);
  // Retain the same five batches and the Agriculture panel convention.
  panels.finish((color,g)=>{
    g.getAttribute('uv').array.fill(color);
    add(ochre,g);
  });
  return owned;
}

// These vertices already share the ochre batch with the rear plinths.
// Bake local colour before financeFinishUV overwrites temporary UVs.
export function tintMinistryPanels(geometry: BufferGeometry) {
  const uv = geometry.getAttribute('uv');
  if (!uv.array.includes(-1)) return false;
  const tint = new Uint8Array(uv.count*3).fill(255);
  for(let i=0;i<uv.count;i++) {
    const rgb=finishes[uv.getX(i)];
    if(rgb)tint.set(rgb,3*i);
  }
  geometry.setAttribute('color',new Uint8BufferAttribute(tint,3,true));
  return true;
}

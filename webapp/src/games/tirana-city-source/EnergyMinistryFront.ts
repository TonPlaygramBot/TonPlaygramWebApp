import { Uint8BufferAttribute, type BufferGeometry } from 'three';
import { Exterior, face, type Face } from './CentralArchitecture';
import type { FacadeEdge } from './sourceCore.mjs';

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
      panels.pane(f,ochre,0,2.08,w-.66,1.96,.072);
      for (const side of [-1,1]) o.pane(f,trim,side*(w/2-.15),2.6,.28,3.07,.105);
    }
  }

  function window(f: Face, x: number, y: number, width: number, h: number, closed: boolean) {
    o.pane(f,trim,x,y,width+.26,h+.24,.088);
    o.pane(f,glass,x,y,width,h,.113);
    o.pane(f,trim,x,y,.052,h,.131);
    o.ledge(f,trim,x,y-h/2-.085,width+.43,.127,.294,.062);
    for (const s of [-1,1]) {
      const w = closed ? width*.493 : .37;
      o.pane(f,green,x+s*(closed ? width*.25 : width/2+.18),y,w,h-.035,.154);
    }
  }

  function arch(f: Face, x: number) {
    // Projecting archivolt and keystone over the middle-storey opening.
    const y = 6.79;
    const at = (a: number, r: number, depth: number) =>
      f(x+r*Math.cos(a),y+r*Math.sin(a),depth);
    for (let j=0;j<10;j++) {
      const a = j*Math.PI/10, b = (j+1)*Math.PI/10;
      o.quad(trim,at(a,1.2,.278),at(b,1.2,.278),at(b,1.024,.19),at(a,1.024,.19));
      o.triangle(ochre,f(x,y,.17),at(a,1.024,.19),at(b,1.024,.19));
    }
    o.ledge(f,trim,x,y,2.52,.157,.335,.113);
    for (const s of [-1,1]) {
      o.pane(f,trim,x+s*1.037,5.87,.271,1.84,.19);
      for (const dy of [-.51,.51]) o.pane(f,trim,x+s*1.037,5.87+dy,.414,.33,.251);
    }
    o.quad(trim,f(x-.15,y+.27,.245),f(x+.15,y+.27,.245),
      f(x+.32,y+.82,.226),f(x-.32,y+.82,.226));
    o.quad(green,f(x-.076,y+.41,.255),f(x+.076,y+.41,.255),
      f(x+.152,y+.706,.241),f(x-.152,y+.706,.241));
  }

  function lowerBay(f: Face, x: number, closed: boolean) {
    o.pane(f,green,x,.532,1.01,.483,.087);
    for (const dx of [-.32,-.16,0,.16,.32]) o.pane(f,trim,x+dx,.532,.025,.468,.107);
    window(f,x,2.207,1.543,1.68,closed);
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
      window(f,x,9.65,1.22,1.406,j%3===0);
      window(f,x,5.878,1.389,1.536,false);
      arch(f,x);
      if (!portal || x!==0) lowerBay(f,x,j%4===0);
    }
    for (let j=0;j<=count;j++) {
      const x = (j-count/2)*pitch+(j===0?.32:j===count?-.32:0);
      if(portal && j>0 && j<count) {
        o.pane(f,trim,x,2.598,1.34,3.071,.108);
        panels.pane(f,ochre,x,2.08,1.073,1.96,.123);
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

  // Closed portal, dark double leaves, paired jambs and the splayed head.
  // Only the outermost tread reaches 1.28 m from the retained wall.
  o.pane(f,trim,0,2.34,3.41,3.51,.096);
  o.pane(f,green,0,1.92,1.861,2.684,.14);
  o.pane(f,glass,0,3.39,1.874,.33,.15);
  o.pane(f,trim,0,1.915,.046,2.67,.178);
  for (const s of [-1,1]) {
    o.ledge(f,trim,s*1.187,1.976,.415,2.806,.417,.069);
    for (const y of [.791,3.283]) o.ledge(f,trim,s*1.187,y,.597,.261,.51,.069);
    for(const y of [1.255,2.495]) o.pane(f,glass,s*.467,y,.727,1.076,.166);
    o.pane(f,trim,s*.135,1.81,.046,.361,.201);
  }
  o.quad(trim,f(-.42,3.51,.32),f(.42,3.51,.32),f(.9,4.14,.39),f(-.9,4.14,.39));
  o.ledge(f,trim,0,3.58,3.08,.147,.522,.083);
  for (let step=0;step<4;step++) {
    const h = (4-step)*.155;
    o.ledge(f,trim,0,h/2,3.37+.22*step,h,.5+.26*step);
  }

  o.finish((color,g)=>{
    if (color===glass) {
      // The shared civic sky and frame shader require local pane UVs.
      const uv=g.getAttribute('uv').array;
      const corners=[0,0,1,0,1,1,1,1,0,1,0,0];
      for(let i=0;i<uv.length;i+=corners.length)uv.set(corners,i);
    }
    add(color,g);
  });
  // Mark only the rose-coloured insets before the shared plaster UV pass.
  panels.finish((color,g)=>{
    g.getAttribute('uv').array.fill(-1);
    add(color,g);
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
    if(uv.getX(i)===-1) {
      tint[3*i]=180;
      tint[3*i+1]=77;
      tint[3*i+2]=168;
    }
  }
  geometry.setAttribute('color',new Uint8BufferAttribute(tint,3,true));
  return true;
}

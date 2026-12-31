import type {BufferGeometry} from 'three';
import {Exterior, face, type Face} from './CentralArchitecture';
import type {FacadeEdge} from './sourceCore.mjs';

// Sheshi Nënë Tereza, OSM 410277122 v17. The square elevation is split
// at entrance node 11177778663. Keep the old treatment on a changed shell.
export function artsFront(edge: FacadeEdge, edges: FacadeEdge[], height: number, trim: number,
  add: (color: number, geometry: BufferGeometry) => void): boolean {
  const north = edges[16], south = edges[17];
  if (height !== 9.6 || edges.length !== 26 || (edge !== north && edge !== south)) return false;
  if (Math.hypot(north.a[0]-123.38,north.a[1]-1049.64) > .04 ||
      Math.hypot(north.b[0]-129.97,north.b[1]-1081.27) > .04 ||
      Math.hypot(south.b[0]-136.44,south.b[1]-1112.3) > .04) return false;

  // Draw both segments together, once. No window courses behind the portico.
  if (edge === south) return true;
  const left = face(south), right = face(north);
  const f: Face = (x,y,d) => x < 0 ? left(x+south.length/2,y,d) : right(x-north.length/2,y,d);
  const o = new Exterior(), green = 0x244333, metal = 0x536262;

  // Ergys Veliu, university-arts-2017.jpg (3 Dec 2017). Original geometry.
  // Five bays each side and a bare centre above five rectangular portals.
  // Relief, shutter positions and tread dimensions are visual estimates.
  function window(x: number, y: number, w: number, h: number, row: number, i: number) {
    const a = w/2, b = h/2;
    o.pane(f,green,x,y,w,h,.042);
    // A continuous stone reveal with a small outward bevel around the panes.
    // The shell remains intact behind the dark back, also at oblique angles.
    const inner = [[-a,-b],[a,-b],[a,b],[-a,b]];
    for (let k=0; k<4; k++) {
      const point = (j: number, offset: number, d: number) => {
        const [u,v] = inner[j%4];
        return f(x+u+Math.sign(u)*offset,y+v+Math.sign(v)*offset,d);
      };
      o.quad(trim,point(k,.042,.156),point(k+1,.042,.156),point(k+1,0,.042),point(k,0,.042));
      o.quad(trim,point(k,.135,.004),point(k+1,.135,.004),point(k+1,.042,.156),point(k,.042,.156));
    }
    if (row === 2) o.ledge(f,trim,x,y-b-.068,w+.252,.099,.317,.008);
    const open = row === 0 || (i+row)%3 !== 1;
    if (open) {
      const fraction = row === 0 ? .88 : row === 1 ? .36 : .27;
      const base = y-b+h*fraction;
      o.pane(f,trim,x,base,w,.045,.074);
    }
    o.pane(f,green,x,y,.04,h,.086);
  }

  for (const side of [-1,1]) {
    const width = side < 0 ? south.length : north.length;
    const x = side*width/2;
    o.ledge(f,trim,x,9.468,width,.253,.238);
    o.ledge(f,trim,x,9.184,width,.105,.13);
    o.ledge(f,trim,x,.328,width,.656,.089);
    for (let i=0; i<5; i++) {
      const centre = side*(10.23+i*(width-13.41)/4);
      window(centre,1.59,1.693,1.282,0,i);
      window(centre,4.445,1.395,2.246,1,i);
      window(centre,7.512,1.342,1.807,2,i);
    }
  }

  // A single continuous soffit and six rectangular piers frame the five
  // gridded leaves. The existing institution layer still owns signs/flags.
  const pitch = 2.944;
  for (let i=-2; i<=2; i++) {
    const centre = i*pitch;
    o.pane(f,green,centre,2.128,pitch,3.252,.118);
    for (let j=-3; j<=3; j++) o.pane(f,metal,centre+j*.328,2.125,.044,3.228,.134);
    for (let j=0; j<9; j++) o.pane(f,metal,centre,.854+j*.331,2.573,.043,.145);
    for (const side of [-1,1]) {
      o.pane(f,trim,centre+side*1.207,2.151,.083,3.227,.159);
      o.pane(f,trim,centre+side*.099,1.55,.043,.426,.189);
    }
    o.ledge(f,trim,centre,.572,pitch-.347,.112,.245,.106);
  }
  for (let i=0; i<6; i++) {
    o.ledge(f,trim,(i-2.5)*pitch,2.138,.352,3.276,.835,.024);
  }
  o.ledge(f,trim,0,3.822,5*pitch+.371,.132,.839);
  for (let i=0; i<4; i++) {
    const h = (4-i)*.13;
    o.ledge(f,trim,0,h/2,15.456+i*.38,h,1.001+i*.318);
  }

  o.finish(add);
  return true;
}

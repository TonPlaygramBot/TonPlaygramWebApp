// Node 22.18+ from webapp: ./node_modules/.bin/vite-node scripts/tirana/auditCareerRooms.ts [--rows]
// Instanced furnishings only. This measures candidate rooms, not street reachability,
// WebGL draw calls, sign planes, attendants or the accuracy of real-world layouts.
import assert from 'node:assert/strict';
import { InstancedMesh, TextureLoader, Texture } from 'three';
import { auditCareerStorefronts } from './auditCareerStorefronts.mjs';
import type { BusinessDoor } from '../../src/games/tirana-street-life/businessDoor.mjs';
import { BusinessRoom } from '../../src/games/tiranastreets-november/street-career/city/BusinessRoom';
import {
  furnish,
  tradeWelcome
} from '../../src/games/tiranastreets-november/street-career/city/businessFittings';
import { tradeDisplay } from '../../src/games/tiranastreets-november/street-career/city/tradeDisplays';
import { shopReference } from '../../src/games/tiranastreets-november/street-career/city/localShop';

const { rows, summary } = auditCareerStorefronts();
const candidates = rows.filter((row) => row.doorXZ);
assert(candidates.length && candidates.length === summary.candidates);

function measure(row: (typeof candidates)[number]) {
  const { id, trade } = row;
  // Interior furnishing uses room-local axes, independent of the street orientation.
  const door: BusinessDoor = {
    id,
    trade,
    name: row.name ?? '',
    kind: row.room,
    street: row.street ?? '',
    x: 0,
    z: 0,
    nx: 0,
    nz: 1
  };
  let seed = 0;
  for (const letter of id) seed = (Math.imul(seed, 31) + letter.charCodeAt(0)) >>> 0;
  const room = new BusinessRoom(seed, () => {});
  room.panel = () => {};
  try {
    assert(tradeWelcome(door).every(Boolean), id);
    furnish(room, door, 0.5);
    let triangles = 0,
      batches = 0,
      instances = 0;
    room.group.traverse((mesh) => {
      if (!(mesh instanceof InstancedMesh)) return;
      batches++;
      instances += mesh.count;
      triangles += (mesh.count * (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count)) / 3;
    });
    assert(triangles > 0 && triangles < 28000 && batches <= 10, id + ' exceeds room budget');
    for (const x of [-1.1, 0, 1.1]) {
      for (let i = 0; i <= 19; i++) assert(room.clear(x, 2.85 - i * 0.2), id + ' blocked aisle');
    }
    return {
      id,
      name: door.name,
      trade,
      kind: door.kind,
      display: !!tradeDisplay(trade),
      reference: shopReference(door),
      triangles,
      batches,
      instances
    };
  } finally {
    room.dispose();
  }
}

function sweep() {
  const load = TextureLoader.prototype.load;
  const blank = new Texture();
  TextureLoader.prototype.load = () => blank;
  try {
    return candidates.map(measure);
  } finally {
    TextureLoader.prototype.load = load;
    blank.dispose();
  }
}

const rooms = sweep();
const references = rooms.filter((room) => room.reference);
const detailed = rooms.filter((room) => room.display);
const coverage = (list: typeof rooms) => ({
  rooms: list.length,
  tags: new Set(list.map((room) => room.trade)).size
});
const report = {
  attribution: summary.attribution,
  total: coverage(rooms),
  tradeDisplays: coverage(detailed),
  // Local accents can also appear on trade displays. These counts overlap.
  referenceMatches: references.length,
  overlap: references.filter((room) => room.display).length,
  byReference: Object.fromEntries(
    Object.entries(Object.groupBy(references, (room) => room.reference!)).map(([key, matches]) => [
      key,
      matches!.length
    ])
  ),
  meanTriangles: rooms.reduce((sum, room) => sum + room.triangles, 0) / rooms.length,
  peakBatches: Math.max(...rooms.map((room) => room.batches)),
  peakInstances: Math.max(...rooms.map((room) => room.instances)),
  heaviest: rooms.reduce((a, b) => (a.triangles >= b.triangles ? a : b))
};
console.log(JSON.stringify(process.argv.includes('--rows') ? { ...report, rooms } : report, null, 2));

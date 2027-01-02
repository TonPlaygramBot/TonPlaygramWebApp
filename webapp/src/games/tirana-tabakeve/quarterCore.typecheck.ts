// Compile-only regression, included by tsconfig.street-career.json.
// The runtime filter retains the input record, not a reduced host-shell type.
import { currentQuarterFacadeBuildings } from './quarterCore.mjs';
import { nearbyIndex } from '../tirana-street-life/streetModels.mjs';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends
  (<T>() => T extends B ? 1 : 2) ? true : false;
type Assert<T extends true> = T;

export function checkQuarterFacadeTypes() {
  const records = [{
    id: '651919188', h: 16, x: 4, z: 9,
    edges: [{ a: [0, 0], b: [1, 1] }], seed: 17, kind: 'school'
  }] as const;
  const hosts = [{ id: '651919188', h: 16, p: [[0, 0], [1, 1]] }] as const;

  const retained = currentQuarterFacadeBuildings(records, hosts);
  type Record = typeof records[number];
  type RetainedRecord = Assert<Equal<typeof retained[number], Record>>;
  const selectNearby = nearbyIndex(retained);
  const nearby = selectNearby({ x: 4, z: 9 }, 120, 16);
  type IndexedRecord = Assert<Equal<typeof nearby[number], Record>>;

  // These properties are consumed by the actual streamed façade layer.
  const verify: readonly [Record['id'], Record['edges'], Record['seed']] =
    [nearby[0].id, nearby[0].edges, nearby[0].seed];
  const proofs: readonly [RetainedRecord, IndexedRecord] = [true, true];

  // @ts-expect-error A host must supply its height.
  currentQuarterFacadeBuildings(records, [{ id: '651919188' }]);
  // @ts-expect-error A record must supply its id.
  currentQuarterFacadeBuildings([{ h: 16, x: 4, z: 9 }], hosts);
  // @ts-expect-error Raw numeric ids do not match the declared string-world contract.
  currentQuarterFacadeBuildings(records, [{ id: 651919188, h: 16 }]);

  return { verify, proofs };
}

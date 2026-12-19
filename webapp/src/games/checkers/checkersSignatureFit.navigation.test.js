// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ARENA_SIGNATURE_SETS, arenaSignatureTableOptions } from '../shared/arenaSignatureCollection.js';
import { createMurlanStyleTable, TABLE_SHAPE_OPTIONS } from '../../utils/murlanTable.js';
import { CHECKERS_TABLE_FOOTPRINTS, fitCheckersTable } from './checkersTableFit.ts';
import { readFileSync } from 'node:fs';

describe('Signature furniture preserves the Checkers play area', () => {
  it('keeps all ten sets on the authored surface and fitted table footprint', () => {
    const originalDocument = globalThis.document;
    try {
      // This check is geometry only, without generation/loading of textures.
      globalThis.document = undefined;
      const arenaScale = .48 * .68;
      const modelScale = .75 * arenaScale;
      const thickness = .09 * modelScale * 1.02 * arenaScale;
      const surfaceY = .63 * modelScale + thickness * .15;
      const shapeOption = TABLE_SHAPE_OPTIONS.find(shape => shape.id === 'classicOctagon');
      for (const set of ARENA_SIGNATURE_SETS) {
        const table = createMurlanStyleTable({
          arena: new THREE.Group(), tableRadius: 2.6 * modelScale, tableHeight: surfaceY,
          floorY: -.44 - .012 * modelScale, flushPlayingSurface: true, pedestalHeightScale: 1.14,
          ...arenaSignatureTableOptions(set), shapeOption, textures: false
        });
        fitCheckersTable(table.group, { tableId:'murlan-default', surfaceY });
        const bounds = new THREE.Box3().setFromObject(table.group);
        const [wide,deep] = CHECKERS_TABLE_FOOTPRINTS['murlan-default'];
        expect(table.surfaceY).toBe(surfaceY);
        expect(bounds.getSize(new THREE.Vector3()).x).toBeCloseTo(wide, 5);
        expect(bounds.getSize(new THREE.Vector3()).z).toBeCloseTo(deep, 5);
        expect(table.group.userData.arenaSignature).toBe(set.id);
        expect(table.group.userData.checkersTableFit.version).toBe(1);
        table.dispose();
      }
    } finally {
      globalThis.document = originalDocument;
    }
  });

  it('makes the actual Checkers setup and rebuilding paths use the frozen owned set', () => {
    const route = readFileSync(new URL('../../pages/Games/CheckersBattleRoyal.jsx', import.meta.url), 'utf8');
    expect(route).toMatch(/createCheckersArenaTable\(scene, renderer, appearance, signatureSet\)/);
    expect(route).toMatch(/createCheckersArenaTable\(scene, rendererRef\.current, appearance, signatureSet\)/);
    expect(route).toMatch(/buildArenaSignatureChair\(signatureSet, dimensions\)/);
    expect(route).toMatch(/<ArenaSignatureScene readAccountId=\{chessBattleAccountId\}>/);
  });
});

describe('Chess Signature finishes preserve original lift and floor', () => {
  it('uses the existing registered table geometries and changes only the finish options', () => {
    const route = readFileSync(new URL('../../pages/Games/ChessBattleRoyal.jsx', import.meta.url), 'utf8');
    const finishFn=route.slice(route.indexOf('function chessSignatureFinishes('),route.indexOf('async function buildTableFromTheme('));
    expect(finishFn).not.toMatch(/shapeOption|floorY|pedestalStyle|tableHeight/);
    expect(route).toMatch(/boardLift: legacyGeometry \? getPolyhavenBoardLift\(selectedTheme\) : 0/);
    for (const shapeOption of TABLE_SHAPE_OPTIONS.slice(0,4)) {
      const arena=new THREE.Group();
      const options={arena,tableHeight:.77,tableRadius:.8,shapeOption,textures:false,flushPlayingSurface:true};
      const base=createMurlanStyleTable(options);
      const {woodOption,clothOption,baseOption}=arenaSignatureTableOptions(ARENA_SIGNATURE_SETS[1]);
      const finish=createMurlanStyleTable({...options,woodOption,clothOption,baseOption});
      expect(finish.surfaceY).toBe(base.surfaceY);
      expect(finish.radius).toBe(base.radius);
      expect(new THREE.Box3().setFromObject(finish.group).min.y).toBeCloseTo(new THREE.Box3().setFromObject(base.group).min.y,6);
      finish.dispose();
      base.dispose();
    }
  });
  });

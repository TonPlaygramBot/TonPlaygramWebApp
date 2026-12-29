// Node 22.18+ · node webapp/scripts/tirana/auditCareerStorefronts.mjs [--rows]
// Offline artist inventory of full Career shop layers with their normal owners.
// Counts candidates before streaming, not simultaneous or guaranteed reachable rooms.
// Public map searches are for manual review only. No Places requests or photos.
import { pathToFileURL } from 'node:url';
import {
  businessDoor,
  careerWindowPlan,
  unitTwoDoor
} from '../../src/games/tirana-street-life/businessDoor.mjs';
import { nineShops, kavajeShops } from '../../src/games/tirana-street-life/nineShops.ts';
import { STREET_SOURCE } from '../../src/games/tirana-street-life/streetSourceData.mjs';
import { VERIFIED_STOREFRONT_BOARDS } from '../../src/games/tirana-street-life/verifiedStorefrontBoards.mjs';
import { buildingAccessSites } from '../../src/games/tiranastreets-november/shared/buildingAccess.mjs';
import { TOWN_HALL_2 } from '../../src/games/tirana-neighbourhood/DistrictTwo.ts';
import { LAMCE_ID } from '../../src/games/tirana-tabakeve/lamceFrontage.ts';
import { BIG_LONDON_TENANT } from '../../src/games/tirana-tabakeve/bigLondonFacade.ts';
import { LEJ_LAJ_ID } from '../../src/games/tirana-tabakeve/lejLajFrontage.mjs';
import { signReferenceFor } from '../../src/games/tirana-street-life/signReferences.mjs';
import { petroNiniFrontages } from '../../src/games/tirana-tabakeve/petroNiniFrontages.mjs';
import { PETRO_VJOSA_ID, petroMarketRow } from '../../src/games/tirana-tabakeve/petroMarketRow.mjs';
import { STREET_LIFE } from '../../src/games/tirana-street-life/registry.mjs';
import { ADDITIONAL_COMMERCIAL_FRONTAGES } from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import { ARTERIAL_FRONTAGES } from '../../src/games/tirana-street-life/arterialFrontageData.mjs';
import { LOCAL_SHOPS } from '../../src/games/tirana-street-life/districtShops.mjs';
import { NEIGHBOURHOOD } from '../../src/games/tirana-neighbourhood/data.mjs';
import { WORLD } from '../../src/games/tiranastreets/shared/world.mjs';
import { pointInUrbanBounds } from '../../src/games/tiranastreets/shared/urbanBounds.mjs';
import { reviewedRetailSites } from '../../src/games/tirana-street-life/reviewedRetailSites.mjs';
import { buildStreetModel } from '../../src/games/tirana-street-life/streetModels.mjs';
import { windowPlan } from '../../src/games/tirana-street-life/shopWindows.mjs';
import { regionalMarketFrontage } from '../../src/games/tirana-neighbourhood/marketFrontages.mjs';
import { MARKET_FRONTAGE_WIDTHS } from '../../src/games/tirana-neighbourhood/marketFrontagesData.mjs';
import { withVerifiedNeighbourhoodStorefront } from '../../src/games/tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import { arterialFrontageModel } from '../../src/games/tirana-street-life/arterialFrontageModel.mjs';
import { reviewedPetroFrontage } from '../../src/games/tirana-street-life/reviewedPetroFrontage.mjs';
import {
  reviewedMyslymModels,
  REVIEWED_MYSLYM_FRONTS
} from '../../src/games/tirana-street-life/reviewedMyslymFronts.mjs';
import {
  BAR_WEST_ID,
  LAGUNA_BOULEVARD_ID,
  TOWER_SUSHI,
  boulevardStorefronts
} from '../../src/games/tirana-street-life/boulevardBusinesses.mjs';
import { doorHours, schedules } from '../../src/games/tirana-street-life/shopHours.ts';

// These bespoke models own their frontage ahead of NeighbourhoodLayer's kits.
// Count them once in the inventory but never propose a second generic room.
const reserved = new Set([
  TOWN_HALL_2,
  LAMCE_ID,
  BIG_LONDON_TENANT,
  LEJ_LAJ_ID,
  PETRO_VJOSA_ID,
  'node/6824084783'
]);
const inCity = (site) => pointInUrbanBounds(site, 4);

function collectFronts(add) {
  const base = reviewedRetailSites(
    boulevardStorefronts([...STREET_LIFE.storefronts, ...ADDITIONAL_COMMERCIAL_FRONTAGES])
  );
  const city = [...base, ...reviewedPetroFrontage(WORLD, base), ...nineShops(), ...kavajeShops()];
  const arterial = [...ARTERIAL_FRONTAGES, ...LOCAL_SHOPS];
  for (const site of city.filter(inCity)) {
    const { parts } = buildStreetModel(site, 'storefront');
    if (site.id === BAR_WEST_ID) {
      const { id, buildingId, width } = site;
      add('bespoke', site, windowPlan({ id, buildingId, width, kind: 'cafe' }, parts));
    } else if (site.id === LAGUNA_BOULEVARD_ID) {
      add('bespoke', site, windowPlan(site, parts, { tile: 5, flip: false }));
    } else {
      add('city', site, site.wallPlaque || site.facadeEntrance ? null : careerWindowPlan(site, parts));
    }
  }
  add(
    'bespoke',
    TOWER_SUSHI,
    windowPlan(TOWER_SUSHI, buildStreetModel(TOWER_SUSHI, 'storefront').parts, { tile: 2, flip: false })
  );
  for (const model of reviewedMyslymModels(WORLD, [...city, ...arterial]).filter(inCity)) {
    const source = REVIEWED_MYSLYM_FRONTS.find((s) => 'reviewed-front/' + s.id === model.id);
    add(
      'bespoke',
      {
        ...model,
        buildingId: source.host,
        name: source.name,
        street: 'Rruga Myslym Shyri',
        evidence: source.evidence
      },
      model.display
    );
  }
  // The reviewed downstairs shop is independent of the window and kit batches.
  const paired = petroNiniFrontages();
  const bays = petroMarketRow(NEIGHBOURHOOD);
  if (paired?.bakery.releasedPose && paired.office.releasedPose && bays.length === 6) {
    const door = unitTwoDoor(bays);
    if (door) {
      const bay = bays.find((b) => b.name === 'BYREKTORE');
      add(
        'reviewed',
        {
          ...door,
          kind: door.trade,
          buildingId: bay.buildingId,
          placement: 'Authored bay on mapped wall',
          evidence: 'docs/tirana-petro-nini-shop-fittings.md'
        },
        null,
        door
      );
    }
  }
  for (const site of reviewedRetailSites(arterial).filter(inCity)) {
    add('arterial', site, arterialFrontageModel(site).display);
  }
  for (const site of reviewedRetailSites(NEIGHBOURHOOD.storefronts)
    .map(withVerifiedNeighbourhoodStorefront)
    .filter(inCity)) {
    if (reserved.has(site.id)) {
      add('bespoke', site, null);
      continue;
    }
    const width = !site.wallPlaque && MARKET_FRONTAGE_WIDTHS.get(site.id);
    if (width) {
      add('market', site, windowPlan(site, regionalMarketFrontage(site, width).parts));
    } else {
      const hasKit =
        site.model &&
        !site.facadeEntrance &&
        !site.wallPlaque &&
        !['greengrocer', 'supermarket', 'convenience', 'marketplace'].includes(site.shop || site.kind);
      add('kit', site, hasKit ? windowPlan(site) : null);
    }
  }
}

export function auditCareerStorefronts() {
  const rows = [];
  const access = new Map(buildingAccessSites().map((a) => [a.buildingId, a.kind]));
  const archive = new Map(STREET_SOURCE.places.map((p) => [p.id, p]));
  collectFronts((layer, site, plan, reviewedDoor) => {
    const { id, buildingId, x, z } = site;
    const osm = id.match(/(?:^|\/)((?:node|way|relation)\/\d+)$/)?.[1];
    const source = archive.get(osm);
    const board = VERIFIED_STOREFRONT_BOARDS.find(
      (b) => b.id === id && b.buildingId === buildingId && b.mappedName === site.name
    );
    const name = site.name?.trim() || null;
    const street = site.street || null;
    const door =
      reviewedDoor ?? (layer !== 'bespoke' && businessDoor(site, plan, layer === 'kit' ? site.width / 4 : 1));
    rows.push({
      id,
      layer,
      name,
      street,
      buildingId,
      x,
      z,
      trade: site.shop || site.kind || null,
      placement: site.placementAccuracy || site.placementMatch || site.placement || null,
      panes: plan?.panes.length ?? 0,
      room: door ? door.kind : null,
      doorXZ: door ? [door.x, door.z] : null,
      hostAccess: access.get(buildingId) ?? null,
      simulatedHours: schedules[doorHours.get(id)] ?? null,
      osm: osm ? 'https://www.openstreetmap.org/' + osm : null,
      osmEditedAt: source?.editedAt ?? null,
      exteriorReference: site.evidence ?? board?.source ?? site.frontageSource ?? null,
      // A sign reference may be an association, a chain or another branch.
      // It must never be promoted to branch-specific evidence.
      signNameMatch: name ? (signReferenceFor(name)?.source ?? null) : null,
      manualSearch:
        name && !reviewedDoor
          ? 'https://www.google.com/maps/search/?api=1&query=' +
            encodeURIComponent([name, street, 'Tiranë', 'Albania'].filter(Boolean).join(', '))
          : null
    });
  });
  const rooms = rows.filter((r) => r.room);
  const by = (list, key) =>
    Object.fromEntries(Object.entries(Object.groupBy(list, (r) => r[key])).map(([k, v]) => [k, v.length]));
  const summary = {
    scope:
      'Career storefront inventory. Mapped uses and artist layouts, no verification of current tenants, hours or interiors.',
    attribution: STREET_SOURCE.attribution,
    license: STREET_SOURCE.license,
    origin: WORLD.origin,
    records: rows.length,
    byLayer: by(rows, 'layer'),
    windowPlans: rows.filter((r) => r.panes).length,
    candidates: rooms.length,
    byRoom: by(rooms, 'room'),
    byDoorLayer: by(rooms, 'layer'),
    distinctHosts: new Set(rooms.map((r) => r.buildingId)).size,
    distinctStreetLabels: new Set(rooms.map((r) => r.street).filter(Boolean)).size,
    withSimulatedHours: rooms.filter((r) => r.simulatedHours).length,
    sharingHostWithExistingAccess: rooms.filter((r) => r.hostAccess).length,
    withExteriorReference: rows.filter((r) => r.exteriorReference).length,
    withSignNameMatch: rows.filter((r) => r.signNameMatch).length,
    unnamed: rooms.filter((r) => !r.name).length
  };
  return { summary, rows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = auditCareerStorefronts();
  console.log(JSON.stringify(process.argv.includes('--rows') ? report : report.summary, null, 2));
}

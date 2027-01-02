// packRecords stores up to 30 columns. Copying one shape per table avoids
// building a property dictionary for each 22-column road in the archive.
function recordReader({keys, defaults}) {
  const base = Object.fromEntries(keys.map((key, i) => [key, defaults[i]]));
  return row => {
    const record = {...base};
    let mask = row[0], cursor = 1;
    // Overrides are packed in column order. Read and clear the lowest set
    // bit each time, skipping columns already supplied by the defaults.
    while (mask) {
      const column = 31 - Math.clz32(mask & -mask);
      record[keys[column]] = row[cursor++];
      mask &= mask - 1;
    }
    return record;
  };
}

export function unpackRecords(table) {
  return table.rows.map(recordReader(table));
}

// Keep the generated road constructor and independently owned endpoints.
// Decode directly into the lookup table. Adjacent segments usually belong
// to the same OSM way, but the input need not be sorted by way ID.
export function unpackSegments({ways, segments, points}, expand) {
  const read = recordReader(ways);
  const byId = new Map();
  for (const row of ways.rows) {
    const way = read(row);
    byId.set(way.way, way);
  }
  let way;
  return segments.map(row => {
    if (!way || way.way !== row[0]) way = byId.get(row[0]);
    return expand(way, row[1], points[row[2]], points[row[3]]);
  });
}

import { readFile, writeFile } from 'node:fs/promises';
import { feature } from 'topojson-client';
import { NEIGHBOR_OFFSETS, gridPoint, interpolatePoint } from '../public/js/world.js';
const topology = JSON.parse(await readFile('node_modules/world-atlas/land-110m.json', 'utf8'));
const land = feature(topology, topology.objects.land);
const geometries =
  land.type === 'FeatureCollection' ? land.features.map((f) => f.geometry) : [land.geometry];
const polygons = geometries
  .flatMap((g) => (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]))
  .map((rings) => ({
    rings,
    bounds: [
      Math.min(...rings[0].map((p) => p[0])),
      Math.min(...rings[0].map((p) => p[1])),
      Math.max(...rings[0].map((p) => p[0])),
      Math.max(...rings[0].map((p) => p[1])),
    ],
  }));
function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0])
      inside = !inside;
  }
  return inside;
}
function onLand(p) {
  return polygons.some(
    ({ rings, bounds: b }) =>
      p[0] >= b[0] &&
      p[0] <= b[2] &&
      p[1] >= b[1] &&
      p[1] <= b[3] &&
      inRing(p, rings[0]) &&
      !rings.slice(1).some((r) => inRing(p, r)),
  );
}
const mask = { step: 2.5, lonStart: -180, latStart: -82.5, cols: 144, rows: 67, edges: [] };
const count = mask.cols * mask.rows,
  water = Array.from({ length: count }, (_, i) => !onLand(gridPoint(mask, i)));
for (let index = 0; index < count; index++) {
  let edges = 0;
  const y = Math.floor(index / mask.cols),
    x = index % mask.cols;
  if (water[index])
    NEIGHBOR_OFFSETS.forEach(([dx, dy], bit) => {
      const row = y + dy;
      if (row < 0 || row >= mask.rows) return;
      const next = row * mask.cols + ((x + dx + mask.cols) % mask.cols);
      if (
        water[next] &&
        [0.25, 0.5, 0.75].every(
          (t) => !onLand(interpolatePoint(gridPoint(mask, index), gridPoint(mask, next), t)),
        )
      )
        edges |= 1 << bit;
    });
  mask.edges.push(edges);
}
await writeFile('public/land.json', JSON.stringify(land));
await writeFile('public/ocean-grid.json', JSON.stringify(mask));
console.log(`World land and ${water.filter(Boolean).length} ocean cells written`);

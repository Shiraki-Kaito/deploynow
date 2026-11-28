import test from 'node:test';
import assert from 'node:assert/strict';
import mask from '../public/ocean-grid.json' with { type: 'json' };
import {
  SEA_PLACES,
  oceanRoute,
  routeMetrics,
  positionOnJourney,
  distanceKm,
  NEIGHBOR_OFFSETS,
  nearestWaterCell,
  wrapLongitude,
  currentAt,
} from '../public/js/world.js';
import {
  createPet,
  advancePet,
  validateAppearance,
  DEFAULT_APPEARANCE,
  setDestination,
  encounterPets,
  ownPet,
} from '../src/server/domain.js';
test('全16海域の組合せで海上セルを通る経路がある', () => {
  for (const from of SEA_PLACES)
    for (const to of SEA_PLACES) {
      const points = oceanRoute(mask, from.point, to.point);
      assert.ok(points.length >= 2);
      assert.ok(distanceKm(points[0], from.point) < 0.001);
      assert.ok(distanceKm(points.at(-1), to.point) < 0.001);
      for (let i = 1; i < points.length; i++) {
        const a = nearestWaterCell(mask, points[i - 1]),
          b = nearestWaterCell(mask, points[i]);
        if (a === b) continue;
        const dx = wrapLongitude(((b % mask.cols) - (a % mask.cols)) * mask.step) / mask.step,
          dy = Math.floor(b / mask.cols) - Math.floor(a / mask.cols);
        const direction = NEIGHBOR_OFFSETS.findIndex((pair) => pair[0] === dx && pair[1] === dy);
        assert.ok(direction >= 0 && mask.edges[a] & (1 << direction), from.id + ' → ' + to.id);
      }
    }
});
test('経度180度を跨ぐ距離と補間、時刻の境界', () => {
  assert.ok(distanceKm([179, 0], [-179, 0]) < 230);
  const points = [
      [179, 0],
      [-179, 0],
    ],
    journey = { points, ...routeMetrics(points), startedAt: 1000 };
  assert.deepEqual(positionOnJourney(journey, 0), [179, 0]);
  assert.deepEqual(positionOnJourney(journey, 1000 + journey.durationMs), [-179, 0]);
  assert.ok(Math.abs(positionOnJourney(journey, 1000 + journey.durationMs / 2)[0]) > 179);
});
test('海流に沿う進路は逆方向より速い', () => {
  const a = [130, 29],
    b = [140, 35];
  assert.ok(currentAt(a).strength > 0);
  assert.ok(routeMetrics([a, b]).durationMs < routeMetrics([b, a]).durationMs);
});
test('名前・色・模様・サイズを境界で検証する', () => {
  assert.equal(validateAppearance(DEFAULT_APPEARANCE).name, 'しおまる');
  for (const patch of [
    { name: '' },
    { name: 'x'.repeat(21) },
    { name: 'a\nb' },
    { size: Infinity },
    { size: 0.1 },
    { color: 'red' },
    { species: 'unknown' },
    { pattern: 'code' },
    { tint: 2 },
  ])
    assert.throws(() => validateAppearance({ ...DEFAULT_APPEARANCE, ...patch }));
});
test('閉じていた30日も旅が進み履歴は上限内', () => {
  const pet = createPet('one', 0);
  advancePet(pet, 30 * 86400000);
  assert.ok(pet.journey.startedAt > 0);
  assert.ok(pet.journey.startedAt + pet.journey.durationMs > 30 * 86400000);
  assert.ok(pet.history.length <= 100);
  assert.ok(ownPet(pet, 30 * 86400000).position.every(Number.isFinite));
});
test('他の個体だけとすれ違い、同じ日の重複履歴を作らない', () => {
  const a = createPet('a', 0),
    b = createPet('b', 0);
  assert.equal(encounterPets(a, [a, b], 100).length, 0);
  setDestination(a, { place: 'hawaii' }, 100);
  setDestination(b, { place: 'hawaii' }, 100);
  assert.equal(encounterPets(a, [a], 100).length, 0);
  assert.equal(encounterPets(a, [a, b], 100).length, 1);
  encounterPets(a, [a, b], 200);
  assert.equal(a.history.filter((event) => event.type === 'encounter').length, 1);
});
test('目的地を指定でき、不正な座標を拒否する', () => {
  const pet = createPet('one', 0);
  const before = positionOnJourney(pet.journey, 500);
  setDestination(pet, { place: 'hawaii' }, 500);
  assert.ok(distanceKm(before, positionOnJourney(pet.journey, 500)) < 0.01);
  assert.equal(pet.revision, 1);
  assert.equal(pet.journey.destination, 'ハワイの海');
  for (const point of [
    [NaN, 0],
    [1000, 0],
    [0, 90],
    [90, 40],
  ])
    assert.throws(() => setDestination(pet, { point }, 600));
});
test('10年間閉じていても現在時刻まで周回できる', () => {
  const pet = createPet('decade', 0),
    now = 10 * 365 * 86400000;
  advancePet(pet, now);
  assert.ok(pet.journey.startedAt <= now);
  assert.ok(pet.journey.startedAt + pet.journey.durationMs > now);
  assert.equal(pet.history.length, 100);
});

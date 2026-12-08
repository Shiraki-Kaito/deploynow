import test from 'node:test';
import assert from 'node:assert/strict';
import { growthAt, DAY_MS, HOME_STAY_MS, MAX_TRIP_MS } from '../public/js/life.js';
import {
  createPet,
  advancePet,
  setHome,
  returnHome,
  setDestination,
  ownPet,
} from '../src/server/domain.js';
import { distanceKm, positionOnJourney } from '../public/js/world.js';

test('30日間で滑らかに成長し、過去と成人以降の大きさを制限する', () => {
  assert.equal(growthAt(100, 0).scale, 0.55);
  assert.equal(growthAt(0, 30 * DAY_MS).scale, 1);
  assert.equal(growthAt(0, 300 * DAY_MS).stage, 'おとな');
  let previous = 0;
  for (let day = 0; day <= 30; day += 0.25) {
    const growth = growthAt(0, day * DAY_MS);
    assert.ok(growth.scale >= previous && growth.scale <= 1);
    previous = growth.scale;
  }
});
test('水槽で休憩→出発→帰路→帰宅が、画面を閉じていても進む', () => {
  const pet = createPet('home-cycle', 0);
  assert.equal(pet.phase, 'home');
  advancePet(pet, HOME_STAY_MS - 1);
  assert.equal(pet.phase, 'home');
  advancePet(pet, HOME_STAY_MS);
  assert.equal(pet.phase, 'outbound');
  advancePet(pet, pet.journey.startedAt + pet.journey.durationMs);
  assert.equal(pet.phase, 'visiting');
  advancePet(pet, pet.journey.startedAt + pet.journey.durationMs);
  assert.equal(pet.phase, 'returning');
  advancePet(pet, pet.journey.startedAt + pet.journey.durationMs);
  assert.equal(pet.phase, 'home');
  assert.ok(distanceKm(ownPet(pet, pet.journey.startedAt).position, pet.home.point) < 0.01);
});
test('水槽の見た目だけなら居場所を変えず保存し、不正設定は変更しない', () => {
  const pet = createPet('decor', 0),
    journey = structuredClone(pet.journey);
  setHome(pet, { sand: 'dark', decor: 'coral', light: 'moon' }, 10);
  assert.equal(pet.home.decor, 'coral');
  assert.deepEqual(pet.journey, journey);
  setHome(pet, { light: 'auto' }, 15);
  assert.equal(pet.home.light, 'auto');
  assert.deepEqual(pet.journey, journey);
  const before = structuredClone(pet);
  assert.throws(() => setHome(pet, { sand: 'gold', light: 'script' }, 20));
  assert.deepEqual(pet, before);
});
test('引越しと帰宅は現在地から泳ぎ、瞬間移動しない', () => {
  const pet = createPet('move', 0);
  setDestination(pet, { place: 'hawaii' }, 10);
  const before = positionOnJourney(pet.journey, 50000);
  setHome(pet, { place: 'maldives' }, 50000);
  assert.equal(pet.phase, 'returning');
  assert.equal(pet.home.name, 'モルディブの海');
  assert.ok(distanceKm(before, positionOnJourney(pet.journey, 50000)) < 0.01);
  setDestination(pet, { place: 'palau' }, 60000);
  const away = positionOnJourney(pet.journey, 70000);
  returnHome(pet, 70000);
  assert.ok(distanceKm(away, positionOnJourney(pet.journey, 70000)) < 0.01);
  assert.equal(pet.phase, 'returning');
});
test('古い保存データには旅と外見を保ってホームを追加する', () => {
  const pet = createPet('old', 0);
  setDestination(pet, { place: 'hawaii' }, 10);
  delete pet.home;
  delete pet.phase;
  const journey = structuredClone(pet.journey);
  advancePet(pet, 20);
  assert.equal(pet.home.name, '沖縄の海');
  assert.equal(pet.phase, 'outbound');
  assert.deepEqual(pet.journey, journey);
});

test('出発直後の呼び戻しは往路の速さを保ち、水槽の座標まで泳ぐ', () => {
  for (const elapsed of [0, 10000, 60000, 120000]) {
    const pet = createPet('short-return', 0);
    setDestination(pet, { place: 'hawaii' }, 0);
    const before = positionOnJourney(pet.journey, elapsed);
    returnHome(pet, elapsed);
    assert.ok(distanceKm(positionOnJourney(pet.journey, elapsed), before) < 0.001);
    assert.ok(distanceKm(pet.journey.points.at(-1), pet.home.point) < 0.001);
    assert.ok(pet.journey.durationMs >= 60000);
    assert.ok(pet.journey.durationMs <= Math.max(60000, elapsed * 2));
    const arrival = elapsed + pet.journey.durationMs;
    const justBefore = positionOnJourney(pet.journey, arrival - 1);
    advancePet(pet, arrival);
    assert.equal(pet.phase, 'home');
    assert.ok(distanceKm(justBefore, positionOnJourney(pet.journey, arrival)) < 0.1);
  }
});
test('旧版の長い旅は現在地と経路を保ち、新しい移動時間へ切り替わる', () => {
  const pet = createPet('legacy-duration', 0);
  setDestination(pet, { place: 'hawaii' }, 0);
  pet.journey.durationMs = 6 * 3600000;
  const now = 2 * 3600000;
  const before = positionOnJourney(pet.journey, now);
  const points = structuredClone(pet.journey.points);
  assert.equal(advancePet(pet, now), true);
  assert.equal(pet.journey.durationMs, MAX_TRIP_MS);
  assert.ok(distanceKm(before, positionOnJourney(pet.journey, now)) < 0.0001);
  assert.deepEqual(pet.journey.points, points);
  advancePet(pet, pet.journey.startedAt + pet.journey.durationMs);
  assert.equal(pet.phase, 'visiting');
  advancePet(pet, pet.journey.startedAt + pet.journey.durationMs);
  assert.equal(pet.phase, 'returning');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createPet, ownPet, advancePet } from '../src/server/domain.js';
import { recordCare, ensureCare, careSummary, CARE_ACTIONS } from '../src/server/care.js';
import { DAY_MS } from '../public/js/life.js';

test('時間経過だけで育たず、3つのお世話を30日分でおとなになる', () => {
  const start = Date.parse('2026-12-08T06:00:00Z');
  const pet = createPet('care', start);
  assert.equal(ownPet(pet, start + 365 * DAY_MS).growth.progress, 0);
  for (let day = 0; day < 30; day++) {
    for (const action of CARE_ACTIONS)
      assert.equal(recordCare(pet, action, start + day * DAY_MS), true);
  }
  const grown = ownPet(pet, start + 30 * DAY_MS);
  assert.equal(grown.growth.stage, 'おとな');
  assert.equal(grown.growth.scale, 1);
  assert.equal(grown.care.points, 90);
  assert.equal(grown.care.daysTogether, 30);
  assert.equal(grown.care.bond, '大切な相棒');
});

test('連打・別端末からの同じお世話を重複加算せず、日本時間0時で更新する', () => {
  const before = Date.parse('2026-12-08T14:59:59Z');
  const after = before + 1000;
  const pet = createPet('daily', before);
  recordCare(pet, 'play', before);
  assert.equal(recordCare(pet, 'play', before), false);
  assert.deepEqual(careSummary(pet, after).actions, []);
  assert.equal(recordCare(pet, 'play', after), true);
  assert.equal(pet.care.points, 2);
  assert.equal(pet.care.daysTogether, 2);
  assert.throws(() => recordCare(pet, 'unknown', after));
});

test('休んでもきずなが減らず、旅を進めても成長分は変わらない', () => {
  const pet = createPet('rest', Date.now());
  recordCare(pet, 'visit', pet.createdAt);
  const growth = pet.care.growthDays;
  advancePet(pet, pet.createdAt + 40 * DAY_MS);
  assert.equal(pet.care.growthDays, growth);
  assert.equal(pet.care.points, 1);
  assert.equal(careSummary(pet, pet.createdAt + 40 * DAY_MS).actions.length, 0);
});

test('旧ペットは切替時点の大きさを維持し、再読み込みで再加算しない', () => {
  const switchAt = Date.parse('2026-12-08T06:02:00Z');
  for (const days of [10, 90]) {
    const pet = createPet('old', switchAt - days * DAY_MS);
    delete pet.care;
    ensureCare(pet, switchAt + 20 * DAY_MS);
    assert.equal(pet.care.growthDays, Math.min(30, days));
    const persisted = JSON.parse(JSON.stringify(pet));
    ensureCare(persisted, switchAt + 100 * DAY_MS);
    assert.equal(persisted.care.growthDays, Math.min(30, days));
  }
});

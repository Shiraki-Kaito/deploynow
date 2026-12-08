import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPet,
  advancePet,
  setDestination,
  ownPet,
  encounterPets,
  setHome,
} from '../src/server/domain.js';
import { ensureMemories, rememberEvent, recordMemoryRead } from '../src/server/memories.js';
import { recordCare } from '../src/server/care.js';
import { DAY_MS } from '../public/js/life.js';
import { DESTINATION_STAY_MS, companionTraits } from '../public/js/memory-catalog.js';
import { JourneySwim } from '../public/js/journey-swim.js';
import { neighborPose } from '../public/js/neighbor-motion.js';

test('最初のお世話だけで1日成長、追加はきずな・30日のごあいさつで成魚', () => {
  const pet = createPet('daily', Date.parse('2026-12-08T00:00:00Z'));
  recordCare(pet, 'visit', pet.createdAt);
  recordCare(pet, 'play', pet.createdAt);
  recordCare(pet, 'feed', pet.createdAt);
  assert.equal(pet.care.growthDays, 1);
  assert.equal(pet.care.points, 3);
  for (let day = 1; day < 30; day++) recordCare(pet, 'visit', pet.createdAt + day * DAY_MS);
  assert.equal(ownPet(pet, pet.createdAt + 29 * DAY_MS).growth.stage, 'おとな');
  assert.equal(pet.memories.milestones.growing, pet.createdAt + 7 * DAY_MS);
  assert.equal(pet.memories.milestones.adult, pet.createdAt + 29 * DAY_MS);
});
test('移行前に今日のお世話済みなら成長を重複付与せず次の日から1日分', () => {
  const pet = createPet('legacy', Date.now());
  recordCare(pet, 'visit', pet.createdAt);
  pet.care.growthDays = 1 / 3;
  recordCare(pet, 'play', pet.createdAt);
  assert.equal(pet.care.growthDays, 1 / 3);
  recordCare(pet, 'visit', pet.createdAt + DAY_MS);
  assert.equal(pet.care.growthDays, 1 + 1 / 3);
});
test('到着・10分滞在・発見・帰宅の順、途中の読み込みは発見を重複しない', () => {
  const pet = createPet('traveler', Date.now());
  setDestination(pet, { place: 'hawaii' }, pet.createdAt);
  const arrived = pet.journey.startedAt + pet.journey.durationMs;
  advancePet(pet, arrived);
  assert.equal(pet.phase, 'visiting');
  assert.equal(pet.journey.durationMs, DESTINATION_STAY_MS);
  assert.equal(pet.memories.seas.hawaii.discoveredAt, null);
  advancePet(pet, arrived + DESTINATION_STAY_MS - 1);
  assert.equal(pet.phase, 'visiting');
  advancePet(pet, arrived + DESTINATION_STAY_MS);
  assert.equal(pet.phase, 'returning');
  assert.equal(pet.memories.letters.length, 1);
  advancePet(pet, arrived + DESTINATION_STAY_MS);
  assert.equal(pet.memories.letters.length, 1);
  setHome(pet, { souvenir: 'hawaii' }, arrived + DESTINATION_STAY_MS);
  assert.equal(pet.home.decorations.length, 7); // 既存の庭を残して追加
  setHome(pet, { souvenir: 'hawaii' }, arrived + DESTINATION_STAY_MS);
  assert.equal(pet.home.decorations.length, 7);
  assert.throws(() => setHome(pet, { souvenir: 'arctic' }, arrived), /発見/);
});
test('旧履歴を一度だけ移行し、100件を超えても初到着と再会を残す', () => {
  const pet = createPet('old', Date.now());
  delete pet.memories;
  pet.history = [{ type: 'arrival', at: 100, text: 'ハワイの海に到着。' }];
  const memory = ensureMemories(pet);
  const sea = Object.keys(memory.seas)[0];
  assert.ok(sea);
  pet.history = [];
  assert.equal(ensureMemories(pet).seas[sea].firstAt, 100);
  for (let i = 0; i < 130; i++)
    rememberEvent(pet, {
      type: 'encounter',
      petId: 'friend',
      petName: 'なぎ',
      at: 1000 + DAY_MS * i,
      text: '再会',
    });
  assert.equal(memory.friends.friend.count, 130);
  assert.equal(memory.letters.length, 20);
  recordMemoryRead(pet, 'letter', 140 * DAY_MS);
  assert.equal(memory.letters.filter((letter) => letter.at > memory.readAt).length, 0);
  recordMemoryRead(pet, 'letter', 140 * DAY_MS);
  assert.equal(memory.metrics.letter.days, 1);
  recordMemoryRead(pet, 'visit', 140 * DAY_MS);
  recordMemoryRead(pet, 'visit', 141 * DAY_MS);
  recordMemoryRead(pet, 'visit', 143 * DAY_MS);
  assert.equal(memory.metrics.visit.days, 3);
  assert.equal(memory.metrics.visit.nextDayReturns, 1);
});

test('代表海域以外の外洋も発見を保存し、記念品を配置できる', () => {
  const pet = createPet('open-ocean', Date.now());
  rememberEvent(pet, {
    type: 'arrival',
    at: 10,
    seaId: '太平洋',
    seaName: '北緯30.0° · 太平洋',
    biome: 'blue',
    text: '外洋に到着',
  });
  rememberEvent(pet, { type: 'discovery', at: 20, seaId: '太平洋', text: '外洋を探検' });
  setHome(pet, { souvenir: '太平洋' }, pet.createdAt);
  assert.equal(pet.home.decorations.length, 7);
  assert.equal(pet.memories.seas['太平洋'].discoveredAt, 20);
});

test('旧形式の出会いから相手名を復元し、移行済みの匿名表示も修復する', () => {
  const pet = createPet('old-name', Date.now());
  const event = {
    type: 'encounter',
    petId: 'friend',
    at: 100,
    text: 'ととと沖縄の海ですれ違いました。',
  };
  pet.history = [event];
  delete pet.memories;
  assert.equal(ensureMemories(pet).friends.friend.name, 'とと');
  pet.memories.friends.friend.name = '海で出会った仲間';
  delete pet.memories.legacyNamesRecovered;
  assert.equal(ensureMemories(pet).friends.friend.name, 'とと');
  assert.equal(pet.memories.friends.friend.count, 1);
});
test('同じ相手は1日以内は重複せず、翌日の再会で並泳相手になる', () => {
  const now = Date.now();
  const pet = createPet('one', now),
    other = createPet('two', now);
  pet.phase = other.phase = 'visiting';
  assert.equal(encounterPets(pet, [pet, other], now)[0].familiar, false);
  assert.equal(pet.memories.friends.two.count, 1);
  encounterPets(pet, [other], now + 100);
  assert.equal(pet.memories.friends.two.count, 1);
  assert.equal(encounterPets(pet, [other], now + DAY_MS)[0].familiar, true);
  assert.equal(pet.memories.friends.two.count, 2);
});
test('船の接近では深さを取り、沈没船では減速し、入力がなくなると通常へ戻る', () => {
  const swimmer = new JourneySwim('test');
  swimmer.depthFraction = 1;
  swimmer.height = 2.5;
  swimmer.remaining = 100;
  let pose;
  for (let i = 0; i < 200; i++)
    pose = swimmer.update(0.05, 5, 1.5, true, false, 'fish', { ship: { x: 1, z: 1 } });
  assert.ok(pose.height < 2.5);
  assert.equal(pose.behavior, 'under-ship');
  pose = swimmer.update(0.05, 5, 1.5, true, false, 'fish', {
    landmark: { x: 8, z: 3, kind: 'wreck' },
  });
  assert.equal(pose.behavior, 'inspect-wreck');
  assert.notEqual(swimmer.update(0.05, 5, 1.5).behavior, 'inspect-wreck');
});
test('きずなで近さと滞在時間が変わり、性格は同じ個体で安定する', () => {
  const first = companionTraits('same', 0),
    trusted = companionTraits('same', 60);
  assert.equal(first.personality, trusted.personality);
  assert.ok(trusted.approachZ > first.approachZ);
  assert.ok(trusted.greetingSeconds > first.greetingSeconds);
});
test('並泳への出入りは連続し、野生は元の遊泳帯を維持する', () => {
  let previous = neighborPose(0, 0, { heading: -0.9, height: 0.3 });
  let seen = false;
  for (let t = 0.05; t < 100; t += 0.05) {
    const pose = neighborPose(t, 0, { heading: -0.9, height: 0.3 });
    assert.ok(Math.hypot(pose.x - previous.x, pose.z - previous.z) < 0.3);
    seen ||= pose.parallel;
    previous = pose;
  }
  assert.ok(seen);
  assert.ok(neighborPose(27, 0).z < -10);
  const parallel = neighborPose(27, 0, { heading: -0.9, height: 0.3, speed: 1.4 });
  assert.ok(Math.abs(parallel.heading + 0.9) < 1e-9);
  assert.ok(Math.abs(parallel.speed - 1.4) < 1e-9);
});

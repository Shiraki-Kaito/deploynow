import test from 'node:test';
import assert from 'node:assert/strict';
import { PetReaction, headingTo, reactionProfile } from '../public/js/pet-reaction.js';

test('呼びかけは気づく→近寄る→そばに滞在→遊泳の順に進む', () => {
  const reaction = new PetReaction();
  reaction.start('call', 0);
  assert.equal(reaction.update(0.1, 2, 1), 'noticing');
  assert.equal(reaction.update(0.11, 2, 1), 'approaching');
  assert.equal(reaction.update(1, 0.1, 0.8), 'approaching', '横向きのまま滞在しない');
  assert.equal(reaction.update(0.1, 0.1, 0.1), 'greeting');
  assert.equal(reaction.update(3, 0, 0), 'greeting');
  assert.equal(reaction.update(1, 0, 0), 'swimming');
});

test('ごはんは到着後に食事へ切り替わり、呼び直しで取り消せる', () => {
  const reaction = new PetReaction();
  reaction.start('feed', 1);
  assert.equal(reaction.update(0.4, 0, 0), 'noticing');
  assert.equal(reaction.update(0.2, 0, 0), 'approaching');
  assert.equal(reaction.update(1, 1, 0), 'approaching');
  assert.equal(reaction.update(0.1, 0.1, 0.1), 'eating');
  reaction.start('call');
  assert.equal(reaction.phase, 'noticing');
  assert.equal(reaction.kind, 'call');
  reaction.update(0.6, 5, 0);
  assert.equal(reaction.update(17, 5, 0), 'swimming', '接近が終わらない場合も復帰する');
});

test('写真モデルの頭が四方向の進行方向を向く', () => {
  for (const [x, z] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    const angle = headingTo(x, z);
    assert.ok(Math.abs(Math.sin(angle) - x) < 1e-10);
    assert.ok(Math.abs(Math.cos(angle) - z) < 1e-10);
  }
  assert.equal(headingTo(0, 0, 0.7), 0.7);
});

test('追加8種は専用の距離感と食事動作を持ち、設定を汚染しない', () => {
  for (const id of [
    'great_white',
    'reef_shark',
    'hammerhead',
    'whale_shark',
    'zebra_shark',
    'humpback',
    'manta',
    'jellyfish',
  ]) {
    const profile = reactionProfile(id);
    assert.ok(profile.speed > 0 && profile.speed <= 1.1);
    assert.ok(profile.turnSpeed > 0 && profile.foodSize > 0);
    assert.ok(Number.isFinite(profile.greetingYaw) && Number.isFinite(profile.greetingPitch));
    assert.equal(
      profile.feedMotion,
      id === 'manta' ? 'swim' : id === 'jellyfish' ? 'hover' : 'bite',
    );
    profile.speed = 0;
    assert.ok(reactionProfile(id).speed > 0);
  }
  assert.equal(reactionProfile('constructor').feedMotion, 'bite');
});

test('反応の不正入力を拒否する', () => {
  const reaction = new PetReaction();
  assert.throws(() => reaction.start('unknown'), TypeError);
  assert.throws(() => reaction.start('call', NaN), TypeError);
  assert.throws(() => reaction.update(-1, 0, 0), TypeError);
  assert.throws(() => reaction.update(0, Infinity, 0), TypeError);
});

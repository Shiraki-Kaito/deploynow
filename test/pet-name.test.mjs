import test from 'node:test';
import assert from 'node:assert/strict';
import { petNameError } from '../public/js/pet-name.js';
import { validateAppearance, DEFAULT_APPEARANCE } from '../src/server/domain.js';
import { wrapTravelDepth } from '../public/js/travel-motion.js';

test('通常の名前と短い禁止語に似た名前を誤検出しない', () => {
  for (const name of [
    'なぎ',
    'しおまる',
    'ころすけ',
    'シネマ',
    'パチンコ',
    '海🌊',
    'Essex',
    'あ'.repeat(20),
  ])
    assert.equal(petNameError(name), '', name);
});
test('表記揺れ・記号による分割と制御文字を拒否する', () => {
  for (const name of [
    '死ね',
    '死 ね',
    'シ・ネ',
    'ＦＵＣＫ',
    'f.u.c.k',
    'ちんぽ丸',
    '強姦',
    'うんこ',
    '海\u200b',
    '',
    'あ'.repeat(21),
    '🌊',
  ]) {
    assert.ok(petNameError(name), name);
    assert.throws(() => validateAppearance({ ...DEFAULT_APPEARANCE, name }));
  }
});
test('旅の景色は一定速度で進み、カメラ後方を抜けたら遠方へ戻る', () => {
  assert.equal(wrapTravelDepth(10, -24, 48), 10);
  assert.equal(wrapTravelDepth(10.5, -24, 48), 10.5);
  assert.equal(wrapTravelDepth(48, -24, 48), -24);
  assert.equal(wrapTravelDepth(48 + 72 * 100, -24, 48), -24);
  for (let depth = -100; depth < 300; depth += 0.7) {
    const wrapped = wrapTravelDepth(depth, -24, 48);
    assert.ok(wrapped >= -24 && wrapped < 48);
  }
});

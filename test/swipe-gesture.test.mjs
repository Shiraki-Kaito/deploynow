import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwipeGesture } from '../public/js/swipe-gesture.js';
const point = (pointerId, clientX, clientY = 0, button = 0) => ({
  pointerId,
  clientX,
  clientY,
  button,
});

test('魚の横スワイプは左右を判別し、短い動きと縦スクロールを除外する', () => {
  const gesture = createSwipeGesture();
  for (const [x, y, expected] of [
    [-100, 5, 1],
    [100, 5, -1],
    [40, 0, 0],
    [20, 0, 0],
    [50, 60, 0],
  ]) {
    gesture.begin(point(1, 0));
    assert.equal(gesture.finish(point(1, x, y)), expected);
  }
});

test('二本指・キャンセル・画面終了・右ボタンでは選択せず、次の一指操作へ復帰する', () => {
  const gesture = createSwipeGesture();
  gesture.begin(point(1, 0));
  gesture.begin(point(2, 0));
  assert.equal(gesture.finish(point(2, 100)), 0);
  assert.equal(gesture.finish(point(1, -100)), 0);
  gesture.begin(point(3, 0));
  gesture.cancel(point(3, 0));
  assert.equal(gesture.finish(point(3, -100)), 0);
  gesture.begin(point(4, 0));
  gesture.reset();
  assert.equal(gesture.finish(point(4, -100)), 0);
  assert.equal(gesture.begin(point(5, 0, 0, 2)), false);
  assert.equal(gesture.finish(point(5, -100, 0, 2)), 0);
  gesture.begin(point(6, 0));
  assert.equal(gesture.finish(point(6, -100)), 1);
});

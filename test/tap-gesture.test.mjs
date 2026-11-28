import test from 'node:test';
import assert from 'node:assert/strict';
import { createTapGesture } from '../public/js/tap-gesture.js';
const event = (pointerId, x = 10, y = 10) => ({ pointerId, clientX: x, clientY: y });
test('軽い指の揺れはタップとみなし、ドラッグとキャンセルは発火しない', () => {
  const gesture = createTapGesture();
  gesture.begin(event(1));
  assert.equal(gesture.finish(event(1, 14, 13)), true);
  gesture.begin(event(1));
  assert.equal(gesture.finish(event(1, 40, 10)), false);
  gesture.begin(event(1));
  gesture.move(event(1, 40, 10));
  gesture.move(event(1));
  assert.equal(gesture.finish(event(1)), false);
  gesture.begin(event(1));
  gesture.cancel(event(1));
  assert.equal(gesture.finish(event(1)), false);
});
test('二本指で拡大しても指を離す時に魚を呼ばず、次の一指タップは受け付ける', () => {
  const gesture = createTapGesture();
  gesture.begin(event(1));
  gesture.begin(event(2, 50));
  assert.equal(gesture.finish(event(2, 50)), false);
  assert.equal(gesture.finish(event(1)), false);
  gesture.begin(event(3));
  assert.equal(gesture.finish(event(3)), true);
});

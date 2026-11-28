import test from 'node:test';
import assert from 'node:assert/strict';
import { databaseConnectionString } from '../src/server/store.js';

test('DBパスワードの記号・空白・日本語を壊さず接続URIに含める', () => {
  const base = 'postgresql://example@localhost:5432/postgres?sslmode=verify-full';
  for (const password of ['a@:/?#[]% x', '日本語の値', '%20', 'simple']) {
    const result = new URL(databaseConnectionString(base, password));
    assert.equal(decodeURIComponent(result.password), password);
    assert.equal(result.hostname, 'localhost');
    assert.equal(result.searchParams.get('sslmode'), 'verify-full');
  }
});
test('既存の接続URIと誤った接続方式を扱う', () => {
  const original = 'postgresql://example:encoded%40value@localhost:5432/postgres';
  assert.equal(databaseConnectionString(original), original);
  assert.throws(() => databaseConnectionString('https://localhost', 'example'));
});

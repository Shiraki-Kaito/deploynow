import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
const directory = await mkdtemp(path.join(tmpdir(), 'uminoco-test-'));
process.env.OCEAN_DATA_FILE = path.join(directory, 'state.json');
process.env.ALLOW_LOCAL_STORE = '1';
delete process.env.DATABASE_URL;
const { handle } = await import('../src/server/api.js');
const { DEFAULT_APPEARANCE } = await import('../src/server/domain.js');
function client() {
  const values = new Map();
  return {
    values,
    async call(action, method = 'GET', body, origin = 'http://localhost:8003') {
      const request = new Request('http://localhost:8003/api/' + action, {
        method,
        headers: { origin, 'content-type': 'application/json' },
        body: method === 'GET' ? undefined : JSON.stringify(body),
      });
      const response = await handle({
        request,
        params: { action },
        cookies: {
          get: (key) => (values.has(key) ? { value: values.get(key) } : undefined),
          set: (key, value, options) => {
            assert.equal(options.httpOnly, true);
            assert.equal(options.sameSite, 'strict');
            values.set(key, value);
          },
        },
      });
      return { status: response.status, data: await response.json() };
    },
  };
}
test('匿名所有権、共有、永続化、入力拒否を2利用者で確認', async () => {
  const a = client(),
    b = client(),
    stranger = client();
  assert.equal((await stranger.call('me')).status, 401);
  const first = await a.call('session', 'POST', {});
  assert.equal(first.status, 200);
  assert.equal(first.data.pet.onboardingComplete, false);
  assert.equal((await a.call('me')).data.pet.onboardingComplete, false);
  const aId = first.data.pet.id;
  const second = await b.call('session', 'POST', {});
  assert.notEqual(second.data.pet.id, aId);
  assert.equal(second.data.neighbors[0].id, aId);
  assert.equal(JSON.stringify(first.data).includes(a.values.get('ocean_owner')), false);
  const edited = await a.call('pet', 'PATCH', {
    ...DEFAULT_APPEARANCE,
    name: 'テストのサメ',
    species: 'whale_shark',
    revision: 0,
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.pet.onboardingComplete, true);
  assert.equal((await a.call('me')).data.pet.onboardingComplete, true);
  assert.equal(
    (await b.call('me')).data.neighbors.find((item) => item.id === aId).name,
    'テストのサメ',
  );
  const attack = await b.call('pet', 'PATCH', {
    ...DEFAULT_APPEARANCE,
    name: '自分だけ',
    id: aId,
    revision: 0,
  });
  assert.equal(attack.status, 200);
  assert.equal(attack.data.pet.id, second.data.pet.id);
  assert.equal((await a.call('me')).data.pet.name, 'テストのサメ');
  assert.equal((await a.call('pet', 'PATCH', { ...DEFAULT_APPEARANCE, revision: 0 })).status, 409);
  assert.equal(
    (await a.call('pet', 'PATCH', { ...DEFAULT_APPEARANCE, size: -1, revision: 1 })).status,
    400,
  );
  assert.equal((await a.call('pet', 'PATCH', null)).status, 400);
  assert.equal(
    (
      await a.call(
        'pet',
        'PATCH',
        { ...DEFAULT_APPEARANCE, revision: 1 },
        'https://elsewhere.example',
      )
    ).status,
    403,
  );
  assert.equal((await a.call('destination', 'POST', { place: 'hawaii', revision: 1 })).status, 200);
  const saved = JSON.parse(await readFile(process.env.OCEAN_DATA_FILE, 'utf8'));
  assert.equal(Object.keys(saved.owners).length, 2);
  assert.equal(
    Object.values(saved.owners).find((pet) => pet.id === aId).journey.destination,
    'ハワイの海',
  );
});
test.after(async () => {
  await unlink(process.env.OCEAN_DATA_FILE);
  await rmdir(directory);
});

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
  assert.equal(second.data.neighbors.length, 0);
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
  assert.equal((await a.call('me')).data.pet.name, 'テストのサメ');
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
  assert.equal((await b.call('destination', 'POST', { place: 'hawaii', revision: 1 })).status, 200);
  const shared = (await b.call('me')).data.neighbors.find((pet) => pet.id === aId);
  assert.equal(shared.name, 'テストのサメ');
  assert.equal(shared.species, 'whale_shark');
  const saved = JSON.parse(await readFile(process.env.OCEAN_DATA_FILE, 'utf8'));
  assert.equal(Object.keys(saved.owners).length, 2);
  assert.equal(
    Object.values(saved.owners).find((pet) => pet.id === aId).journey.destination,
    'ハワイの海',
  );
});
test('水槽設定・引越し・帰宅を保存し、競合や不正入力で上書きしない', async () => {
  const owner = client();
  const initial = (await owner.call('session', 'POST', {})).data.pet;
  const saved = await owner.call('home', 'PATCH', {
    revision: initial.revision,
    sand: 'dark',
    decor: 'coral',
    light: 'moon',
    place: 'hawaii',
    decorations: [{ id: 'placed-rock', type: 'rock', x: 1.25, z: -2, scale: 1.4, rotation: 125 }],
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.pet.phase, 'returning');
  assert.equal(saved.data.pet.home.name, 'ハワイの海');
  assert.equal(saved.data.pet.home.decorations[0].rotation, 125);
  assert.equal(saved.data.pet.createdAt, initial.createdAt);
  assert.equal((await owner.call('home', 'PATCH', { revision: 0, sand: 'gold' })).status, 409);
  assert.equal((await owner.call('home', 'PATCH', { revision: 1, light: 'invalid' })).status, 400);
  assert.deepEqual((await owner.call('me')).data.pet.home, saved.data.pet.home);
  const returned = await owner.call('return', 'POST', { revision: 1 });
  assert.equal(returned.status, 200);
  assert.equal(returned.data.pet.journey.destination, '自分の水槽');
  assert.equal(returned.data.pet.revision, 2);
  assert.equal((await owner.call('return', 'POST', { revision: 1 })).status, 409);
});
test('NGワードをAPIへ直接送っても拒否し、保存済みの名前を変えない', async () => {
  const owner = client();
  const initial = (await owner.call('session', 'POST', {})).data.pet;
  const rejected = await owner.call('pet', 'PATCH', {
    ...DEFAULT_APPEARANCE,
    name: '死 ね',
    revision: initial.revision,
  });
  assert.equal(rejected.status, 400);
  const after = (await owner.call('me')).data.pet;
  assert.equal(after.name, initial.name);
  assert.equal(after.revision, initial.revision);
});

test.after(async () => {
  await unlink(process.env.OCEAN_DATA_FILE);
  await rmdir(directory);
});

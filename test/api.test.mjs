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
  let petId;
  return {
    values,
    async call(action, method = 'GET', body, origin = 'http://localhost:8003') {
      if (
        body &&
        ['pet', 'home', 'destination', 'return', 'recovery', 'care', 'memory'].includes(action)
      )
        body = { expectedPetId: petId, ...body };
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
      const data = await response.json();
      if (data.pet) petId = data.pet.id;
      return { status: response.status, data };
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

test('コードで別端末へ復元し、成長・水槽・旅を保持して両端末から同じ子を編集できる', async () => {
  const a = client(),
    b = client(),
    stranger = client();
  const original = (await a.call('session', 'POST', {})).data.pet;
  await a.call('pet', 'PATCH', { ...DEFAULT_APPEARANCE, name: '引き継ぐ子', revision: 0 });
  await a.call('home', 'PATCH', {
    revision: 1,
    sand: 'dark',
    decor: 'coral',
    light: 'moon',
    place: 'hawaii',
  });
  const issued = await a.call('recovery', 'POST', { revision: 2 });
  assert.equal(issued.status, 200);
  const { recoveryCode, pet } = issued.data;
  assert.match(recoveryCode, /^([A-F0-9]{4}-){7}[A-F0-9]{4}$/);
  const saved = await readFile(process.env.OCEAN_DATA_FILE, 'utf8');
  assert.equal(saved.includes(recoveryCode.replaceAll('-', '')), false);
  assert.equal(JSON.stringify((await a.call('me')).data).includes('recoveryCode'), false);
  assert.equal((await stranger.call('recovery', 'POST', { revision: 0 })).status, 401);
  const restored = await b.call('restore', 'POST', {
    code: recoveryCode.toLowerCase().replaceAll('-', ' '),
  });
  assert.equal(restored.status, 200);
  assert.equal(restored.data.pet.id, original.id);
  assert.equal(restored.data.pet.createdAt, original.createdAt);
  assert.deepEqual(restored.data.pet.home, pet.home);
  assert.deepEqual(restored.data.pet.journey, pet.journey);
  assert.notEqual(a.values.get('ocean_owner'), b.values.get('ocean_owner'));
  assert.equal(
    (
      await b.call('pet', 'PATCH', {
        ...DEFAULT_APPEARANCE,
        name: '同じ子',
        revision: pet.revision,
      })
    ).status,
    200,
  );
  assert.equal((await a.call('me')).data.pet.name, '同じ子');
  const next = await b.call('recovery', 'POST', { revision: pet.revision + 1 });
  assert.equal(next.status, 200);
  assert.notEqual(next.data.recoveryCode, recoveryCode);
  assert.equal((await stranger.call('restore', 'POST', { code: recoveryCode })).status, 400);
  assert.equal((await a.call('me')).data.pet.id, original.id);
  assert.equal((await b.call('me')).data.pet.id, original.id);
  assert.equal(
    (await stranger.call('restore', 'POST', { code: next.data.recoveryCode })).data.pet.id,
    original.id,
  );
});

test('復元失敗と他サイト送信は現在の子を変えず、切替後も以前の子を残す', async () => {
  const a = client(),
    b = client(),
    savedDevice = client();
  const first = (await a.call('session', 'POST', {})).data.pet;
  const second = (await b.call('session', 'POST', {})).data.pet;
  const oldCode = (await b.call('recovery', 'POST', { revision: 0 })).data.recoveryCode;
  const code = (await a.call('recovery', 'POST', { revision: 0 })).data.recoveryCode;
  for (const invalid of [null, '', 'X'.repeat(39), '0'.repeat(32), ['bad']])
    assert.equal((await b.call('restore', 'POST', { code: invalid })).status, 400);
  assert.equal(
    (await b.call('restore', 'POST', { code }, 'https://elsewhere.example')).status,
    403,
  );
  assert.equal((await b.call('me')).data.pet.id, second.id);
  assert.equal((await b.call('restore', 'POST', { code })).data.pet.id, first.id);
  assert.equal(
    (await b.call('pet', 'PATCH', { ...DEFAULT_APPEARANCE, expectedPetId: second.id, revision: 1 }))
      .status,
    409,
  );
  assert.equal(
    (await b.call('pet', 'PATCH', { ...DEFAULT_APPEARANCE, expectedPetId: undefined, revision: 1 }))
      .status,
    409,
  );
  assert.equal(
    (await savedDevice.call('restore', 'POST', { code: oldCode })).data.pet.id,
    second.id,
  );
  const shared = await savedDevice.call('me');
  assert.equal(JSON.stringify(shared.data.neighbors).includes('recovery'), false);
});

test('お世話APIは所有者・版・入力を検証し、同じ日の記録を一度だけ保存する', async () => {
  const owner = client();
  let pet = (await owner.call('session', 'POST', {})).data.pet;
  assert.equal(
    (await owner.call('care', 'POST', { revision: pet.revision, kind: 'visit' })).status,
    400,
  );
  pet = (await owner.call('pet', 'PATCH', { ...DEFAULT_APPEARANCE, revision: pet.revision })).data
    .pet;
  assert.equal(
    (await owner.call('care', 'POST', { revision: pet.revision, kind: 'bad' })).status,
    400,
  );
  assert.equal(
    (
      await owner.call('care', 'POST', {
        revision: pet.revision,
        kind: 'visit',
        expectedPetId: 'another',
      })
    ).status,
    409,
  );
  const first = await owner.call('care', 'POST', { revision: pet.revision, kind: 'visit' });
  assert.equal(first.status, 200);
  assert.equal(first.data.pet.care.points, 1);
  assert.equal(
    (await owner.call('care', 'POST', { revision: pet.revision, kind: 'play' })).status,
    409,
  );
  pet = first.data.pet;
  const repeated = await owner.call('care', 'POST', { revision: pet.revision, kind: 'visit' });
  assert.equal(repeated.data.pet.care.points, 1);
  assert.equal(repeated.data.pet.revision, pet.revision);
  assert.deepEqual((await owner.call('me')).data.pet.care.actions, ['visit']);
  assert.equal(
    (
      await owner.call(
        'care',
        'POST',
        { revision: pet.revision, kind: 'play' },
        'https://elsewhere.example',
      )
    ).status,
    403,
  );
});

test('思い出APIは所有権・版・種類を検証し、便り受取はごあいさつとして重複せず育つ', async () => {
  const owner = client();
  let pet = (await owner.call('session', 'POST', {})).data.pet;
  pet = (await owner.call('pet', 'PATCH', { ...DEFAULT_APPEARANCE, revision: pet.revision })).data
    .pet;
  assert.equal(
    (await owner.call('memory', 'POST', { revision: pet.revision, kind: 'invalid' })).status,
    400,
  );
  assert.equal(
    (
      await owner.call('memory', 'POST', {
        revision: pet.revision,
        kind: 'letter',
        expectedPetId: 'other',
      })
    ).status,
    409,
  );
  let result = await owner.call('memory', 'POST', { revision: pet.revision, kind: 'letter' });
  assert.equal(result.status, 200);
  assert.equal(result.data.pet.care.growthDays, 1);
  pet = result.data.pet;
  result = await owner.call('memory', 'POST', { revision: pet.revision, kind: 'letter' });
  assert.equal(result.data.pet.care.growthDays, 1);
  assert.equal(result.data.pet.memories.metrics.letter.days, 1);
  assert.equal(
    (await owner.call('memory', 'POST', { revision: pet.revision, kind: 'album' })).status,
    409,
  );
  assert.equal(
    (await owner.call('home', 'PATCH', { revision: result.data.pet.revision, souvenir: 'arctic' }))
      .status,
    400,
  );
});

test.after(async () => {
  await unlink(process.env.OCEAN_DATA_FILE);
  await rmdir(directory);
});

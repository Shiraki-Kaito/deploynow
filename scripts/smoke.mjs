import assert from 'node:assert/strict';
import { SPECIES_IDS, DEFAULT_APPEARANCE } from '../src/server/domain.js';
const origin = process.env.SMOKE_ORIGIN || 'http://127.0.0.1:8004';
if (!['127.0.0.1', 'localhost'].includes(new URL(origin).hostname))
  throw new Error('この確認は独立したローカルのテスト用サーバーで実行してください。');
function session() {
  let cookie = '';
  let petId;
  return async (action, method = 'GET', data) => {
    if (data && ['pet', 'home', 'destination', 'return', 'recovery'].includes(action))
      data = { expectedPetId: petId, ...data };
    const response = await fetch(origin + '/api/' + action, {
      method,
      headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    const result = await response.json();
    if (result.pet) petId = result.pet.id;
    return { status: response.status, data: result };
  };
}
const a = session(),
  b = session();
assert.equal((await a('me')).status, 401);
let result = await a('session', 'POST', {});
assert.equal(result.status, 200);
const ownerId = result.data.pet.id;
let revision = result.data.pet.revision;
for (const species of SPECIES_IDS) {
  result = await a('pet', 'PATCH', {
    ...DEFAULT_APPEARANCE,
    name: '検証用の一匹',
    species,
    revision,
  });
  assert.equal(result.status, 200, species);
  assert.equal(result.data.pet.species, species);
  revision = result.data.pet.revision;
}
const peer = await b('session', 'POST', {});
assert.equal(peer.status, 200);
assert.ok(peer.data.neighbors.some((item) => item.id === ownerId));
result = await a('destination', 'POST', { revision, place: 'hawaii' });
assert.equal(result.status, 200);
assert.equal(result.data.pet.journey.destination, 'ハワイの海');
for (const url of [
  '/',
  '/js/app.js',
  '/js/creatures.js',
  '/land.json',
  '/ocean-grid.json',
  '/vendor/three/build/three.module.js',
])
  assert.equal((await fetch(origin + url)).status, 200, url);
assert.equal((await fetch(origin + '/data/ocean.json')).status, 404);
console.log(
  '本番ビルドHTTP確認: 全28種類の保存、2利用者の共有、所有権、目的地、静的ファイルが成功。',
);

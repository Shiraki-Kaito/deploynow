import { recordMemoryRead } from './memories.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { CARE_ACTIONS, recordCare } from './care.js';
import {
  tokenHash,
  resolveOwner,
  issueRecovery,
  restoreOwner,
  SESSION_SECONDS,
} from './recovery.js';
import { transact, storageKind } from './store.js';
import {
  createPet,
  advancePet,
  ownPet,
  encounterPets,
  validateAppearance,
  setDestination,
  setHome,
  returnHome,
  InputError,
} from './domain.js';
const COOKIE = 'ocean_owner';
const MAX_OWNERS = 500;
const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
async function body(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    throw new InputError('JSON形式で送信してください。', 415);
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin)
    throw new InputError('この画面から操作してください。', 403);
  const text = await request.text();
  if (text.length > 4096) throw new InputError('入力が長すぎます。', 413);
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InputError('入力を読み込めません。');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new InputError('入力の形式が正しくありません。');
  return parsed;
}
export async function handle(context) {
  try {
    const { request, cookies, params } = context;
    const action = params.action;
    const now = Date.now();
    if (
      ![
        'session',
        'me',
        'pet',
        'destination',
        'home',
        'return',
        'recovery',
        'restore',
        'care',
        'memory',
      ].includes(action)
    )
      return json({ error: '見つかりません。' }, 404);
    const method = request.method;
    const allowed = {
      session: 'POST',
      me: 'GET',
      pet: 'PATCH',
      destination: 'POST',
      home: 'PATCH',
      return: 'POST',
      recovery: 'POST',
      restore: 'POST',
      care: 'POST',
      memory: 'POST',
    };
    if (allowed[action] !== method) return json({ error: '対応していない操作です。' }, 405);
    const input = method === 'GET' ? null : await body(request);
    let token = cookies.get(COOKIE)?.value;
    if (token && !/^[a-f0-9]{64}$/.test(token)) token = undefined;
    if (!token && !['session', 'restore'].includes(action))
      throw new InputError('ページを開き直してください。', 401);
    let fresh = !token;
    if (fresh) token = randomBytes(32).toString('hex');
    const result = await transact((state) => {
      let ownerKey = resolveOwner(state, token, now);
      if (action === 'restore') {
        const restored = restoreOwner(state, input.code, now);
        ownerKey = restored.ownerKey;
        token = restored.token;
        fresh = true;
      }
      let pet = state.owners[ownerKey];
      if (!pet) {
        if (action !== 'session')
          throw new InputError('ペットが見つかりません。ページを開き直してください。', 401);
        if (Object.keys(state.owners).length >= MAX_OWNERS)
          throw new InputError('ただいま新しい旅の受付を休止しています。', 503);
        pet = createPet(randomUUID(), now);
        // 失効した追加端末キーを新しい所有者として再利用しない。
        token = randomBytes(32).toString('hex');
        ownerKey = tokenHash(token);
        fresh = true;
        state.owners[ownerKey] = pet;
      }
      for (const traveler of Object.values(state.owners)) advancePet(traveler, now);
      let recoveryCode;
      if (['pet', 'destination', 'home', 'return', 'recovery', 'care', 'memory'].includes(action)) {
        if (input.expectedPetId !== pet.id)
          throw new InputError(
            'この端末のうちの子が変わりました。ページを開き直してください。',
            409,
          );
        if (input.revision !== pet.revision)
          throw new InputError(
            '別の画面で設定が変わりました。画面を開き直してから編集してください。',
            409,
          );
        if (action === 'memory') {
          if (!['letter', 'album', 'visit', 'souvenir'].includes(input.kind))
            throw new InputError('選べない記録です。');
          recordMemoryRead(pet, input.kind, now);
          if (input.kind === 'letter' && pet.onboardingComplete) recordCare(pet, 'visit', now);
          pet.revision++;
        } else if (action === 'care') {
          if (!pet.onboardingComplete) throw new InputError('先にうちの子を迎えてください。');
          if (!CARE_ACTIONS.includes(input.kind)) throw new InputError('選べないお世話です。');
          if (input.kind === 'feed' && pet.phase !== 'home')
            throw new InputError('ごはんは水槽にいる時にあげられます。');
          if (recordCare(pet, input.kind, now)) pet.revision++;
        } else if (action === 'pet') {
          Object.assign(pet, validateAppearance(input));
          pet.onboardingComplete = true;
          pet.revision++;
        } else if (action === 'recovery') recoveryCode = issueRecovery(pet, now);
        else if (action === 'home') setHome(pet, input, now);
        else if (action === 'return') returnHome(pet, now);
        else setDestination(pet, input, now);
      }
      const neighbors = encounterPets(pet, Object.values(state.owners), now);
      return {
        pet: ownPet(pet, now),
        neighbors,
        serverTime: now,
        storage: storageKind(),
        ...(recoveryCode ? { recoveryCode } : {}),
      };
    });
    if (fresh)
      cookies.set(COOKIE, token, {
        httpOnly: true,
        sameSite: 'strict',
        secure: new URL(request.url).protocol === 'https:',
        path: '/',
        maxAge: SESSION_SECONDS,
      });
    return json(result);
  } catch (error) {
    if (error instanceof InputError) return json({ error: error.message }, error.status);
    console.error('海の保存処理でエラーが発生しました。', error.code || error.name);
    return json({ error: '海に接続できませんでした。少し待ってから再試行してください。' }, 503);
  }
}

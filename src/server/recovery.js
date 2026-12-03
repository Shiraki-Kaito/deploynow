import { randomBytes, createHash } from 'node:crypto';
import { InputError } from './domain.js';

export const SESSION_SECONDS = 365 * 24 * 60 * 60;
const MAX_LINKED_DEVICES = 32;
export const tokenHash = (value) => createHash('sha256').update(value).digest('hex');

/** 元の所有キーは移動せず、追加端末の独立した鍵から同じ所有者を参照する。 */
export function resolveOwner(state, token, now) {
  if (!token) return undefined;
  const key = tokenHash(token);
  if (state.owners[key]) return key;
  const session = state.sessions?.[key];
  return session?.expiresAt > now && state.owners[session.ownerKey] ? session.ownerKey : undefined;
}

export function issueRecovery(pet, now) {
  // 128ビットの乱数。表示の区切りは転記用で、原文は保存しない。
  const code = randomBytes(16).toString('hex').toUpperCase();
  pet.recovery = { hash: tokenHash(code), issuedAt: now };
  pet.revision++;
  return code.match(/.{4}/g).join('-');
}

export function restoreOwner(state, input, now) {
  const invalid = () => new InputError('コードが正しくないか、再発行によって無効になっています。');
  if (typeof input !== 'string' || input.length > 100) throw invalid();
  const code = input.normalize('NFKC').replace(/[\s-]/g, '').toUpperCase();
  if (!/^[A-F0-9]{32}$/.test(code)) throw invalid();
  const digest = tokenHash(code);
  const ownerKey = Object.keys(state.owners).find(
    (key) => state.owners[key].recovery?.hash === digest,
  );
  if (!ownerKey) throw invalid();
  state.sessions ??= {};
  for (const [key, session] of Object.entries(state.sessions))
    if (session.expiresAt <= now) delete state.sessions[key];
  const linked = Object.values(state.sessions).filter((session) => session.ownerKey === ownerKey);
  if (linked.length >= MAX_LINKED_DEVICES)
    throw new InputError('接続できる端末数の上限に達しています。', 429);
  const token = randomBytes(32).toString('hex');
  state.sessions[tokenHash(token)] = { ownerKey, expiresAt: now + SESSION_SECONDS * 1000 };
  return { ownerKey, token };
}

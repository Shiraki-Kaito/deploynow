import { DAY_MS, GROWTH_DAYS } from '../../public/js/life.js';

export const CARE_ACTIONS = ['visit', 'play', 'feed'];
// 公開切替前までの成長を残す。旧データも初回アクセスの遅さで余分に成長させない。
const CARE_SWITCH_AT = Date.parse('2026-12-08T06:02:00Z');
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const dayKey = (now) => Math.floor((now + JST_OFFSET_MS) / DAY_MS);

export function ensureCare(pet, now) {
  if (pet.care) return;
  pet.care = {
    growthDays: Math.min(
      GROWTH_DAYS,
      Math.max(0, (Math.min(now, CARE_SWITCH_AT) - pet.createdAt) / DAY_MS),
    ),
    points: 0,
    day: dayKey(now),
    actions: [],
    daysTogether: 0,
  };
}

/** サーバーの日本時間で、各お世話を1日1回だけ成長ときずなへ加える。 */
export function recordCare(pet, action, now) {
  ensureCare(pet, now);
  if (!CARE_ACTIONS.includes(action)) throw new Error('Unknown care action');
  const care = pet.care;
  if (care.day !== dayKey(now)) {
    care.day = dayKey(now);
    care.actions = [];
  }
  if (care.actions.includes(action)) return false;
  if (care.actions.length === 0) care.daysTogether++;
  care.actions.push(action);
  care.points++;
  care.growthDays = Math.min(GROWTH_DAYS, care.growthDays + 1 / CARE_ACTIONS.length);
  // 浮動小数点の丸めで90回目のお世話が「おとな」直前に留まらないようにする。
  if (GROWTH_DAYS - care.growthDays < 1e-9) care.growthDays = GROWTH_DAYS;
  return true;
}

export function careSummary(pet, now) {
  const care = pet.care;
  return {
    growthDays: care.growthDays,
    points: care.points,
    daysTogether: care.daysTogether,
    actions: care.day === dayKey(now) ? [...care.actions] : [],
    bond:
      care.points >= 60
        ? '大切な相棒'
        : care.points >= 30
          ? 'なかよし'
          : care.points >= 9
            ? '顔なじみ'
            : 'はじめまして',
  };
}

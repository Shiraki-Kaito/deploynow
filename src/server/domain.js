import {
  ensureMemories,
  rememberEvent,
  memorySummary,
  souvenirFor,
  recordMemoryRead,
} from './memories.js';
import {
  DESTINATION_STAY_MS,
  DISCOVERIES,
  souvenirDecorationId,
} from '../../public/js/memory-catalog.js';
import { petNameError } from '../../public/js/pet-name.js';
import { ensureCare, careSummary } from './care.js';
import {
  growthAt,
  DEFAULT_TANK,
  TANK_OPTIONS,
  HOME_STAY_MS,
  MIN_TRIP_MS,
  MAX_TRIP_MS,
} from '../../public/js/life.js';
import mask from '../../public/ocean-grid.json' with { type: 'json' };
import { validateDecorations, decorationsFor, DECOR_TYPES } from '../../public/js/tank-layout.js';
import {
  SEA_PLACES,
  oceanRoute,
  routeMetrics,
  positionOnJourney,
  seaDescription,
  currentAt,
  nearestWaterCell,
  gridPoint,
  distanceKm,
} from '../../public/js/world.js';

export const SPECIES_IDS = [
  'aji',
  'seabass',
  'mebaru',
  'kasago',
  'saba',
  'tachiuo',
  'sawara',
  'kamasu',
  'buri',
  'hiramasa',
  'kihada',
  'magochi',
  'kurodai',
  'madai',
  'katakuchi',
  'isaki',
  'isaki_young',
  'onagagure',
  'kuchibuto',
  'shibudai',
  'reef_shark',
  'hammerhead',
  'whale_shark',
  'humpback',
  'jellyfish',
  'manta',
  'great_white',
  'zebra_shark',
];
export const DEFAULT_APPEARANCE = {
  name: 'しおまる',
  species: 'reef_shark',
  size: 1,
  color: '#ffffff',
  tint: 0,
  pattern: 'natural',
  patternColor: '#89d5cf',
  patternStrength: 0.4,
};
const MAX_HISTORY = 100;
// 個体ごとに巡る向きを変える。指定した旅が終わると、この外洋の周回へ戻る。
const ITINERARY = [
  'okinawa',
  'palau',
  'coral',
  'tasman',
  'southern',
  'cape',
  'maldives',
  'palau',
  'hawaii',
  'galapagos',
  'patagonia',
  'caribbean',
  'sargasso',
  'azores',
  'norway',
  'arctic',
  'azores',
  'cape',
  'southern',
  'tasman',
  'bering',
];
const routeCache = new Map();
export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function validateAppearance(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new InputError('設定の形式が正しくありません。');
  const result = {};
  const nameError = petNameError(input.name);
  if (nameError) throw new InputError(nameError);
  result.name = input.name.trim();
  if (!SPECIES_IDS.includes(input.species)) throw new InputError('選べない生きものです。');
  result.species = input.species;
  for (const [key, min, max] of [
    ['size', 0.65, 1.6],
    ['tint', 0, 1],
    ['patternStrength', 0, 1],
  ]) {
    if (
      typeof input[key] !== 'number' ||
      !Number.isFinite(input[key]) ||
      input[key] < min ||
      input[key] > max
    )
      throw new InputError('大きさや色の設定が範囲外です。');
    result[key] = input[key];
  }
  for (const key of ['color', 'patternColor']) {
    if (typeof input[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(input[key]))
      throw new InputError('色の形式が正しくありません。');
    result[key] = input[key];
  }
  if (!['natural', 'spots', 'stripes', 'gradient'].includes(input.pattern))
    throw new InputError('選べない模様です。');
  result.pattern = input.pattern;
  return result;
}
function place(id) {
  return SEA_PLACES.find((item) => item.id === id);
}
function plan(from, to, startedAt, destination) {
  const key = JSON.stringify([from, to]);
  let geometry = routeCache.get(key);
  if (!geometry) {
    const points = oceanRoute(mask, from, to);
    geometry = { points, ...routeMetrics(points) };
    if (routeCache.size > 200) routeCache.clear();
    routeCache.set(key, geometry);
  }
  return {
    ...geometry,
    durationMs: Math.min(MAX_TRIP_MS, geometry.durationMs),
    startedAt,
    destination,
  };
}
function addHistory(pet, event) {
  rememberEvent(pet, event);
  pet.history.unshift(event);
  pet.history = pet.history.slice(0, MAX_HISTORY);
}
export function createPet(id, now) {
  const itineraryDirection =
    [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 2 ? 1 : -1;
  const pet = {
    id,
    ...DEFAULT_APPEARANCE,
    revision: 0,
    onboardingComplete: false,
    createdAt: now,
    care: { growthDays: 0, points: 0, day: -1, actions: [], daysTogether: 0 },
    history: [],
    itineraryIndex: 0,
    itineraryDirection,
    home: { point: [...place('okinawa').point], name: place('okinawa').name, ...DEFAULT_TANK },
    phase: 'home',
    journey: restingJourney(place('okinawa').point, now),
  };
  addHistory(pet, { type: 'birth', at: now, text: '沖縄の海で、旅がはじまりました。' });
  return pet;
}
function restingJourney(point, now) {
  return {
    points: [[...point], [...point]],
    cumulative: [0, HOME_STAY_MS],
    distanceKm: 0,
    durationMs: HOME_STAY_MS,
    startedAt: now,
    destination: '自分の水槽',
  };
}
function ensureHome(pet) {
  if (pet.home) return false;
  pet.home = { point: [...place('okinawa').point], name: place('okinawa').name, ...DEFAULT_TANK };
  pet.phase = 'outbound';
  return true;
}
export function advancePet(pet, now) {
  ensureCare(pet, now);
  ensureMemories(pet);
  let changed = ensureHome(pet),
    steps = 0;
  const visited = new Map();
  while (now >= pet.journey.startedAt + pet.journey.durationMs && steps < 400) {
    const key = JSON.stringify([
      pet.phase,
      pet.itineraryIndex,
      pet.journey.points[0],
      pet.journey.points.at(-1),
    ]);
    const previousStart = visited.get(key);
    if (previousStart !== undefined) {
      const cycleMs = pet.journey.startedAt - previousStart;
      // 1周最大84件の履歴。最新100件を再現できる2周を残して長期間の不在を進める。
      const skip =
        cycleMs > 0 ? Math.max(0, Math.floor((now - pet.journey.startedAt) / cycleMs) - 2) : 0;
      if (skip) {
        pet.journey.startedAt += cycleMs * skip;
        visited.clear();
      }
    } else visited.set(key, pet.journey.startedAt);
    const at = pet.journey.startedAt + pet.journey.durationMs;
    if (pet.phase === 'home') {
      pet.itineraryIndex =
        (pet.itineraryIndex + (pet.itineraryDirection || 1) + ITINERARY.length) % ITINERARY.length;
      const next = place(ITINERARY[pet.itineraryIndex]);
      pet.journey = plan(pet.home.point, next.point, at, next.name);
      pet.phase = 'outbound';
      addHistory(pet, { type: 'departure', at, text: `${next.name}へ遊びに出かけました。` });
    } else if (pet.phase === 'outbound') {
      addHistory(pet, {
        type: 'arrival',
        at,
        seaId: seaDescription(pet.journey.points.at(-1)).id,
        seaName: seaDescription(pet.journey.points.at(-1)).name,
        biome: seaDescription(pet.journey.points.at(-1)).biome,
        text: `${pet.journey.destination}に到着。しばらく海を探検します。`,
      });
      const destination = pet.journey.destination;
      pet.journey = {
        ...restingJourney(pet.journey.points.at(-1), at),
        durationMs: DESTINATION_STAY_MS,
        destination,
      };
      pet.phase = 'visiting';
    } else if (pet.phase === 'visiting') {
      const sea = seaDescription(pet.journey.points.at(-1));
      const discovery = DISCOVERIES[sea.biome] || DISCOVERIES.blue;
      if (!ensureMemories(pet).seas[sea.id]?.discoveredAt)
        addHistory(pet, {
          type: 'discovery',
          seaId: sea.id,
          at,
          text: `${sea.name}を探検。「${discovery.name}」を思い出に残しました。`,
        });
      else
        addHistory(pet, {
          type: 'exploration',
          seaId: sea.id,
          at,
          text: `${sea.name}で約10分の探検を終え、水槽へ帰るところです。`,
        });
      pet.journey = plan(pet.journey.points.at(-1), pet.home.point, at, '自分の水槽');
      pet.phase = 'returning';
    } else {
      pet.journey = restingJourney(pet.home.point, at);
      pet.phase = 'home';
      addHistory(pet, { type: 'home', at, text: `${pet.home.name}の水槽へ帰ってきました。` });
    }
    changed = true;
    steps++;
  }
  if (!['home', 'visiting'].includes(pet.phase) && pet.journey.durationMs > MAX_TRIP_MS) {
    // 旧版の数時間の旅を、現在の進捗・位置を保ったまま新しい時間へ移行する。
    const progress = Math.max(
      0,
      Math.min(1, (now - pet.journey.startedAt) / pet.journey.durationMs),
    );
    pet.journey.durationMs = MAX_TRIP_MS;
    pet.journey.startedAt = now - progress * MAX_TRIP_MS;
    changed = true;
  }
  return changed;
}
export function publicPet(pet, now) {
  ensureCare(pet, now);
  const position = positionOnJourney(pet.journey, now);
  return {
    id: pet.id,
    name: pet.name,
    species: pet.species,
    size: pet.size,
    growth: growthAt(pet.createdAt, now, pet.care.growthDays),
    phase: pet.phase || 'outbound',
    color: pet.color,
    tint: pet.tint,
    pattern: pet.pattern,
    patternColor: pet.patternColor,
    patternStrength: pet.patternStrength,
    position,
    sea: seaDescription(position),
  };
}
export function ownPet(pet, now) {
  return {
    ...publicPet(pet, now),
    recoveryIssuedAt: pet.recovery?.issuedAt || null,
    revision: pet.revision,
    createdAt: pet.createdAt,
    care: careSummary(pet, now),
    home: pet.home || {
      point: [...place('okinawa').point],
      name: place('okinawa').name,
      ...DEFAULT_TANK,
    },
    onboardingComplete: pet.onboardingComplete !== false,
    journey: pet.journey,
    history: pet.history,
    memories: memorySummary(pet, now),
    current: currentAt(positionOnJourney(pet.journey, now)),
  };
}
function resolveSea(input) {
  let destination, point;
  if (typeof input.place === 'string') {
    const selected = place(input.place);
    if (!selected) throw new InputError('目的地が見つかりません。');
    point = selected.point;
    destination = selected.name;
  } else if (
    Array.isArray(input.point) &&
    input.point.length === 2 &&
    input.point.every(Number.isFinite) &&
    Math.abs(input.point[0]) <= 180 &&
    Math.abs(input.point[1]) <= 82.5
  ) {
    const cell = nearestWaterCell(mask, input.point);
    if (cell < 0 || distanceKm(input.point, gridPoint(mask, cell)) > 220)
      throw new InputError('海の上を選んでください。沿岸は少し沖を選べます。');
    point = gridPoint(mask, cell);
    destination = seaDescription(point).name;
  } else throw new InputError('目的地の形式が正しくありません。');
  return { point, name: destination };
}
export function setDestination(pet, input, now) {
  ensureHome(pet);
  const selected = resolveSea(input);
  redirect(pet, selected.point, selected.name, now);
  pet.phase = 'outbound';
  addHistory(pet, { type: 'departure', at: now, text: `${selected.name}へ向かっています。` });
  pet.revision++;
}
function redirect(pet, point, destination, now, timeScale = 1) {
  const from = positionOnJourney(pet.journey, now);
  try {
    // いまの海上区間の端を経由するため、行き先変更で位置が瞬間移動しない。
    const elapsed =
      (Math.max(0, now - pet.journey.startedAt) / pet.journey.durationMs) *
      pet.journey.cumulative.at(-1);
    let segment = pet.journey.cumulative.findIndex((value, index) => index > 0 && value >= elapsed);
    if (segment < 1) segment = pet.journey.points.length - 1;
    const ends = pet.journey.points.slice(segment - 1, segment + 1);
    const anchor = ends.sort((a, b) => distanceKm(from, a) - distanceKm(from, b))[0];
    const planned = plan(anchor, point, now, destination);
    const points =
      distanceKm(from, planned.points[0]) > 0.001 ? [from, ...planned.points] : planned.points;
    const metrics = routeMetrics(points);
    pet.journey = {
      ...planned,
      points,
      ...metrics,
      durationMs: Math.max(MIN_TRIP_MS, Math.min(MAX_TRIP_MS, metrics.durationMs * timeScale)),
    };
  } catch (error) {
    throw new InputError(error.message);
  }
}
export function setHome(pet, input, now) {
  ensureHome(pet);
  const next = { ...pet.home };
  if (input.souvenir !== undefined) {
    const souvenir = souvenirFor(pet, input.souvenir);
    if (!souvenir) throw new InputError('まだ発見していない思い出です。');
    const existing = decorationsFor(pet.home);
    if (
      existing.length >= 18 &&
      !existing.some((item) => item.id === souvenirDecorationId(input.souvenir))
    )
      throw new InputError('水槽がいっぱいです。飾りをひとつ減らしてから置いてください。');
    const id = souvenirDecorationId(input.souvenir);
    if (!existing.some((item) => item.id === id)) {
      // 奥から空き場所を探し、既存の飾りに重ねない。移動は配置エディタで変更できる。
      const scale = 0.7;
      const candidates = [-3.6, -2.4, -1.2, 0].flatMap((z) =>
        [-2.4, 2.4, -1.2, 1.2, 0].map((x) => ({ x, z })),
      );
      const spot = candidates.find((point) =>
        existing.every(
          (item) =>
            Math.hypot(item.x - point.x, item.z - point.z) >=
            DECOR_TYPES[item.type].radius * item.scale +
              DECOR_TYPES[souvenir.type].radius * scale +
              0.1,
        ),
      );
      if (!spot)
        throw new InputError('飾れる場所が足りません。配置を少し空けてから試してください。');
      next.decorations = validateDecorations([
        ...existing,
        {
          id,
          type: souvenir.type,
          color: souvenir.color,
          ...spot,
          scale,
          rotation: 30,
        },
      ]);
    }
  }
  if (input.decorations !== undefined) {
    try {
      next.decorations = validateDecorations(input.decorations);
    } catch (error) {
      throw new InputError(error.message);
    }
  }
  for (const [key, values] of Object.entries(TANK_OPTIONS)) {
    if (input[key] !== undefined) {
      if (!values.includes(input[key])) throw new InputError('選べない水槽の設定です。');
      next[key] = input[key];
    }
  }
  const relocated = input.place !== undefined || input.point !== undefined;
  if (relocated) Object.assign(next, resolveSea(input));
  // 全入力の検証が終わってから状態を書き換える。
  if (relocated) redirect(pet, next.point, '自分の水槽', now);
  pet.home = next;
  if (input.souvenir !== undefined) recordMemoryRead(pet, 'souvenir', now);
  if (relocated) {
    pet.phase = 'returning';
    addHistory(pet, {
      type: 'home',
      at: now,
      text: `${next.name}に水槽を置きました。新しいホームへ向かいます。`,
    });
  }
  pet.revision++;
}
export function returnHome(pet, now) {
  ensureHome(pet);
  if (pet.phase !== 'home') {
    // 長い往路をゲーム時間へ圧縮した速さを、呼び戻した帰路にも引き継ぐ。
    const weightedTime = pet.journey.cumulative.at(-1);
    const timeScale = weightedTime > 0 ? Math.min(1, pet.journey.durationMs / weightedTime) : 1;
    redirect(pet, pet.home.point, '自分の水槽', now, timeScale);
    pet.phase = 'returning';
    addHistory(pet, { type: 'home', at: now, text: '呼びかけに気づいて、水槽へ帰っています。' });
  } else pet.journey = restingJourney(pet.home.point, now);
  pet.revision++;
}
export function encounterPets(pet, others, now) {
  if (pet.phase === 'home') return [];
  const own = publicPet(pet, now),
    neighbors = [];
  for (const other of others) {
    if (other.id === pet.id || other.phase === 'home') continue;
    const view = publicPet(other, now);
    const distance = distanceKm(own.position, view.position);
    if (distance > 600) continue;
    const friend = ensureMemories(pet).friends[other.id];
    neighbors.push({
      ...view,
      familiar: !!friend && (friend.count > 1 || now - friend.lastAt >= 86400000),
      distanceKm: Math.round(distance),
    });
    if (!friend || now - friend.lastAt >= 86400000)
      addHistory(pet, {
        type: 'encounter',
        petId: other.id,
        petName: view.name,
        at: now,
        text: `${view.name}と${own.sea.name}で${friend ? '再会しました' : '出会いました'}。`,
      });
  }
  return neighbors.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 6);
}

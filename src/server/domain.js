import mask from '../../public/ocean-grid.json' with { type: 'json' };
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
  if (
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    [...input.name.trim()].length > 20 ||
    /[\u0000-\u001f\u007f]/u.test(input.name)
  )
    throw new InputError('名前は1〜20文字で入力してください。');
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
  return { ...geometry, startedAt, destination };
}
function addHistory(pet, event) {
  pet.history.unshift(event);
  pet.history = pet.history.slice(0, MAX_HISTORY);
}
export function createPet(id, now) {
  const itineraryDirection =
    [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 2 ? 1 : -1;
  const firstStop = place(ITINERARY[itineraryDirection === 1 ? 1 : ITINERARY.length - 1]);
  const pet = {
    id,
    ...DEFAULT_APPEARANCE,
    revision: 0,
    onboardingComplete: false,
    createdAt: now,
    history: [],
    itineraryIndex: 0,
    itineraryDirection,
    journey: plan(place('okinawa').point, firstStop.point, now, firstStop.name),
  };
  addHistory(pet, { type: 'birth', at: now, text: '沖縄の海で、旅がはじまりました。' });
  return pet;
}
export function advancePet(pet, now) {
  let changed = false,
    steps = 0;
  const visited = new Map();
  while (now >= pet.journey.startedAt + pet.journey.durationMs && steps < 300) {
    const key = JSON.stringify([
      pet.itineraryIndex,
      pet.journey.points[0],
      pet.journey.points.at(-1),
    ]);
    const previousStart = visited.get(key);
    if (previousStart !== undefined) {
      const cycleMs = pet.journey.startedAt - previousStart;
      // 最後の100件を実際に計算し直せる5周を残して、長年の不在を一定時間で進める。
      const skipCycles = Math.max(0, Math.floor((now - pet.journey.startedAt) / cycleMs) - 5);
      if (cycleMs > 0 && skipCycles > 0) {
        pet.journey.startedAt += cycleMs * skipCycles;
        visited.clear();
      }
    } else visited.set(key, pet.journey.startedAt);
    const arrivedAt = pet.journey.startedAt + pet.journey.durationMs;
    const from = pet.journey.points.at(-1);
    addHistory(pet, {
      type: 'arrival',
      at: arrivedAt,
      text: `${pet.journey.destination}に到着しました。`,
    });
    const direction = pet.itineraryDirection || 1;
    pet.itineraryIndex = (pet.itineraryIndex + direction + ITINERARY.length) % ITINERARY.length;
    const next = place(
      ITINERARY[(pet.itineraryIndex + direction + ITINERARY.length) % ITINERARY.length],
    );
    pet.journey = plan(from, next.point, arrivedAt, next.name);
    changed = true;
    steps++;
  }
  return changed;
}
export function publicPet(pet, now) {
  const position = positionOnJourney(pet.journey, now);
  return {
    id: pet.id,
    name: pet.name,
    species: pet.species,
    size: pet.size,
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
    revision: pet.revision,
    onboardingComplete: pet.onboardingComplete !== false,
    journey: pet.journey,
    history: pet.history,
    current: currentAt(positionOnJourney(pet.journey, now)),
  };
}
export function setDestination(pet, input, now) {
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
    pet.journey = { ...planned, points, ...routeMetrics(points) };
  } catch (error) {
    throw new InputError(error.message);
  }
  addHistory(pet, { type: 'departure', at: now, text: `${destination}へ向かっています。` });
  pet.revision++;
}
export function encounterPets(pet, others, now) {
  const own = publicPet(pet, now),
    neighbors = [];
  for (const other of others) {
    if (other.id === pet.id) continue;
    const view = publicPet(other, now);
    const distance = distanceKm(own.position, view.position);
    if (distance > 600) continue;
    neighbors.push({ ...view, distanceKm: Math.round(distance) });
    if (
      !pet.history.some(
        (event) =>
          event.type === 'encounter' && event.petId === other.id && now - event.at < 86400000,
      )
    )
      addHistory(pet, {
        type: 'encounter',
        petId: other.id,
        at: now,
        text: `${view.name}と${own.sea.name}ですれ違いました。`,
      });
  }
  return neighbors.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 6);
}

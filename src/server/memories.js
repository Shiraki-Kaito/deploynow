import { SEA_PLACES } from '../../public/js/world.js';
import { DISCOVERIES } from '../../public/js/memory-catalog.js';

function encounterName(event) {
  if (event.petName) return event.petName;
  // 旧記録には名前の独立欄がないため、保存済みの定型文から復元する。
  const divider = event.text?.lastIndexOf('と') ?? -1;
  return divider > 0 && /で(すれ違いました|出会いました|再会しました)。$/.test(event.text)
    ? event.text.slice(0, divider)
    : null;
}

// 有限の海・成長段階は永久保存。相手は受付上限500人、便りは最新20通に制限する。
export function ensureMemories(pet) {
  if (pet.memories) {
    if (!pet.memories.legacyNamesRecovered) {
      for (const event of [...pet.history].reverse()) {
        const friend = pet.memories.friends[event.petId];
        const name = event.type === 'encounter' && encounterName(event);
        if (friend && name && friend.name === '海で出会った仲間') friend.name = name;
      }
      pet.memories.legacyNamesRecovered = true;
    }
    return pet.memories;
  }
  pet.memories = {
    seas: {},
    friends: {},
    milestones: {},
    letters: [],
    readAt: 0,
    metrics: {},
    legacyNamesRecovered: true,
  };
  for (const event of [...pet.history].reverse()) rememberEvent(pet, event, true);
  return pet.memories;
}
export function rememberEvent(pet, event, migrating = false) {
  const memory = ensureMemories(pet);
  if (event.type === 'birth') memory.milestones.birth ??= event.at;
  if (event.type === 'arrival') {
    let sea = event.seaId
      ? SEA_PLACES.find((place) => place.id === event.seaId)
      : SEA_PLACES.find((place) => event.text.includes(place.name));
    if (!sea && event.seaId && Object.hasOwn(DISCOVERIES, event.biome))
      sea = { id: event.seaId, name: event.seaName, biome: event.biome };
    if (!sea) return;
    memory.seas[sea.id] ??= {
      firstAt: event.at,
      discoveredAt: null,
      name: sea.name,
      biome: sea.biome,
    };
    memory.seas[sea.id].lastAt = event.at;
  }
  if (event.type === 'discovery' && memory.seas[event.seaId]) {
    memory.seas[event.seaId].discoveredAt ??= event.at;
  }
  if (event.type === 'encounter' && event.petId) {
    const friend = (memory.friends[event.petId] ??= { firstAt: event.at, count: 0 });
    if (friend.lastAt === undefined || event.at - friend.lastAt >= 86400000) {
      friend.count++;
      friend.lastAt = event.at;
    }
    friend.name = encounterName(event) || friend.name || '海で出会った仲間';
  }
  if (!migrating && ['discovery', 'exploration', 'encounter'].includes(event.type)) {
    memory.letters.unshift({
      ...event,
      id: `${event.type}:${event.at}:${event.seaId || event.petId}`,
    });
    memory.letters = memory.letters.slice(0, 20);
  }
}
export function memorySummary(pet, now) {
  const memory = ensureMemories(pet);
  for (const [name, threshold] of [
    ['growing', 7.5],
    ['adult', 30],
  ]) {
    if (pet.care.growthDays >= threshold && memory.milestones[name] === undefined) {
      memory.milestones[name] = now;
      (memory.observedMilestones ??= {})[name] = true;
    }
  }
  return memory;
}
export function souvenirFor(pet, seaId) {
  const sea = SEA_PLACES.find((place) => place.id === seaId) || ensureMemories(pet).seas[seaId];
  if (!sea || !ensureMemories(pet).seas[seaId]?.discoveredAt) return null;
  return DISCOVERIES[sea.biome] || DISCOVERIES.blue;
}
/** 閲覧指標はこのペットの保存領域だけに保持し、外部解析へ送信しない。 */
export function recordMemoryRead(pet, kind, now) {
  const memory = ensureMemories(pet);
  const day = Math.floor((now + 9 * 3600000) / 86400000);
  const metric = (memory.metrics[kind] ??= { days: 0, lastDay: -1 });
  if (metric.lastDay !== day) {
    if (kind === 'visit' && metric.lastDay === day - 1)
      metric.nextDayReturns = (metric.nextDayReturns || 0) + 1;
    metric.days++;
    metric.lastDay = day;
  }
  if (kind === 'letter') memory.readAt = now;
}

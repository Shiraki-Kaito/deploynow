import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES_GUIDE } from '../public/js/species-guide.js';
import { SPECIES_IDS, createPet, ownPet } from '../src/server/domain.js';

test('選べる全種類に特徴と泳ぎ方を用意する', () => {
  assert.deepEqual(Object.keys(SPECIES_GUIDE).sort(), [...SPECIES_IDS].sort());
  for (const guide of Object.values(SPECIES_GUIDE)) {
    for (const field of ['tag', 'look', 'swim']) {
      assert.equal(typeof guide[field], 'string');
      assert.ok(guide[field].trim().length > 0);
    }
  }
});

test('新規の子は選択から始まり、従来の保存データはそのまま海を開く', () => {
  const now = Date.now();
  const pet = createPet('onboarding-test', now);
  assert.equal(ownPet(pet, now).onboardingComplete, false);
  delete pet.onboardingComplete;
  assert.equal(ownPet(pet, now).onboardingComplete, true);
});

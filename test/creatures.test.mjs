import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { EXTRA_SPECIES, createCreature } from '../public/js/creatures.js';

test('eight original marine creatures have owned geometry and valid animations', () => {
  assert.equal(new Set(EXTRA_SPECIES.map((species) => species.id)).size, 8);
  for (const species of EXTRA_SPECIES) {
    const actor = createCreature(species.id);
    const initialBounds = new THREE.Box3().setFromObject(actor.object);
    const size = initialBounds.getSize(new THREE.Vector3());
    const measured =
      species.kind === 'jellyfish' ? size.y : species.kind === 'ray' ? size.x : size.z;
    assert.ok(Math.abs(measured - actor.length) < 0.0001, `${species.id} length contract`);
    let meshCount = 0,
      tintable = 0,
      disposed = 0;
    actor.object.traverse((item) => {
      if (item.isMesh) {
        meshCount++;
        if (item.material.userData.petTint) tintable++;
        item.geometry.addEventListener('dispose', () => disposed++);
      }
    });
    assert.ok(meshCount > 10);
    assert.ok(tintable > 0);
    for (const detail of ['high', 'low']) {
      actor.setDetail(detail);
      for (const motion of [
        'swim',
        'power',
        'hover',
        'turn',
        'range',
        'bite',
        'hooked',
        'tired',
        'air',
        'landed',
      ]) {
        actor.setMotion(motion);
        for (let step = 0; step < 120; step++) actor.update(1 / 60);
        actor.object.traverse((item) => {
          if (item.isMesh)
            assert.ok(
              ['position', 'normal'].every((name) =>
                item.geometry.attributes[name].array.every(Number.isFinite),
              ),
              `${species.id} ${motion} finite geometry`,
            );
        });
        const animatedSize = new THREE.Box3()
          .setFromObject(actor.object)
          .getSize(new THREE.Vector3());
        assert.ok(animatedSize.length() < actor.length * 2.5, `${species.id} bounded animation`);
      }
    }
    actor.setDetail('low');
    actor.update(0);
    actor.update(NaN);
    actor.update(-1);
    const scene = new THREE.Scene();
    scene.add(actor.object);
    actor.dispose();
    actor.dispose();
    assert.equal(scene.children.length, 0);
    assert.ok(disposed > 0);
  }
});

test('unknown creature identifiers are rejected', () => {
  assert.throws(() => createCreature('unknown'), RangeError);
});

test('ホホジロザメは軽量時も目と五対のえらを保ち、通常・軽量で全動作が成立する', () => {
  const actor = createCreature('great_white');
  for (const detail of ['high', 'low']) {
    actor.setDetail(detail);
    let visibleGills = 0;
    actor.object.traverse((mesh) => {
      if (mesh.name === 'gill-slit' && mesh.visible) visibleGills++;
      if (mesh.name === 'eye') assert.equal(mesh.material.userData.petTint, false);
    });
    assert.equal(visibleGills, 10);
    for (const motion of [
      'swim',
      'power',
      'turn',
      'hover',
      'range',
      'bite',
      'hooked',
      'tired',
      'air',
      'landed',
    ]) {
      actor.setMotion(motion);
      for (let frame = 0; frame < 180; frame++) actor.update(1 / 60);
      actor.object.traverse((mesh) => {
        if (!mesh.isMesh) return;
        for (const name of ['position', 'normal'])
          assert.ok(
            mesh.geometry.attributes[name].array.every(Number.isFinite),
            `${detail}/${motion}/${name}`,
          );
      });
      const bounds = new THREE.Box3().setFromObject(actor.object);
      assert.ok(bounds.getSize(new THREE.Vector3()).length() < actor.length * 2);
    }
  }
  actor.dispose();
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function geometry(id, suffix) {
  const bytes = readFileSync(new URL(`../public/fish/${id}${suffix}.glb`, import.meta.url));
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
  const primitive = gltf.meshes[0].primitives[0];
  const binaryStart = 28 + jsonLength;
  function vectors(name) {
    const accessor = gltf.accessors[primitive.attributes[name]];
    const view = gltf.bufferViews[accessor.bufferView];
    assert.equal(accessor.componentType, 5126);
    return Array.from({ length: accessor.count }, (_, i) =>
      Array.from({ length: 3 }, (_, axis) =>
        bytes.readFloatLE(
          binaryStart +
            (view.byteOffset ?? 0) +
            (accessor.byteOffset ?? 0) +
            i * (view.byteStride ?? 12) +
            axis * 4,
        ),
      ),
    );
  }
  return { positions: vectors('POSITION'), normals: vectors('NORMAL') };
}

for (const suffix of ['', '_lo']) {
  test(`マンタ${suffix}: 背と腹の法線が外を向き、厚みを保つ`, () => {
    const { positions, normals } = geometry('manta', suffix);
    for (const side of [-1, 1]) {
      const surface = positions
        .map((p, i) => ({ p, n: normals[i] }))
        .filter(({ p }) => p[1] * side > 0.04);
      assert.ok(surface.length > 20);
      const outward = surface.filter(({ n }) => n[1] * side > 0).length;
      assert.ok(outward / surface.length > 0.95, '表裏の反転による暗い陰影を防ぐ');
    }
  });
  test(`クラゲ${suffix}: 傘の上面の法線が上を向く`, () => {
    const { positions, normals } = geometry('jellyfish', suffix);
    const bell = positions.map((p, i) => ({ p, n: normals[i] })).filter(({ p }) => p[1] > 0.025);
    assert.ok(bell.length > 30);
    assert.ok(bell.filter(({ n }) => n[1] > 0).length / bell.length > 0.95);
    assert.ok(normals.every((n) => n.every(Number.isFinite)));
  });
}

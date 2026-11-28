import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 生成済みGLBが元キットの泳動に必要な頂点属性と埋め込み画像を持つことを検査する。
test('画像由来のサメは通常・軽量の両方でキットの資産契約を満たす', () => {
  const triangles = [];
  for (const suffix of ['', '_lo']) {
    const bytes = readFileSync(new URL(`../public/fish/great_white${suffix}.glb`, import.meta.url));
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
    const jsonLength = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
    const mesh = gltf.meshes[0].primitives[0];
    for (const attribute of ['POSITION', 'NORMAL', 'TEXCOORD_0', '_FIN', '_PIV'])
      assert.ok(Number.isInteger(mesh.attributes[attribute]), attribute);
    assert.ok(gltf.images.some((image) => Number.isInteger(image.bufferView)));
    const swim = gltf.nodes.find((node) => node.extras?.swim)?.extras.swim;
    assert.equal(swim.length, 4);
    assert.ok(swim.freq > 0);
    assert.equal(swim.gill, undefined, 'サメに硬骨魚のえらぶたを付けない');
    triangles.push(gltf.accessors[mesh.indices].count / 3);
  }
  assert.ok(triangles[0] > 3000);
  assert.ok(triangles[1] < 1200);
  assert.ok(triangles[1] < triangles[0] / 3);
});

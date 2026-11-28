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

const addedIds = [
  'great_white',
  'reef_shark',
  'hammerhead',
  'whale_shark',
  'zebra_shark',
  'humpback',
  'manta',
  'jellyfish',
];
for (const id of addedIds)
  test(`${id}: 通常・軽量モデルの画像と泳動データを検査`, () => {
    const counts = [];
    for (const suffix of ['', '_lo']) {
      const bytes = readFileSync(new URL(`../public/fish/${id}${suffix}.glb`, import.meta.url));
      const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      const primitive = gltf.meshes[0].primitives[0];
      assert.equal(gltf.meshes[0].primitives.length, 1, '単一アトラスで描画する');
      for (const key of ['POSITION', 'NORMAL', 'TEXCOORD_0', '_FIN', '_PIV'])
        assert.ok(Number.isInteger(primitive.attributes[key]), key);
      const position = gltf.accessors[primitive.attributes.POSITION];
      assert.ok(position.min.every(Number.isFinite) && position.max.every(Number.isFinite));
      assert.ok(
        position.max.every((v, i) => v > position.min[i]),
        '奥行きのある立体',
      );
      assert.ok(
        gltf.images.some((image) => Number.isInteger(image.bufferView)),
        '画像をGLB内に保持',
      );
      const swim = gltf.nodes.find((node) => node.extras?.swim).extras.swim;
      assert.ok(swim.length > 0 && swim.freq > 0 && swim.env.every(Number.isFinite));
      if (!['manta', 'jellyfish'].includes(id)) {
        assert.equal(swim.mouth.close, 0);
        assert.ok(swim.mouth.lowerLip.length >= 4);
        assert.ok(swim.mouth.under.length >= 4);
        assert.equal(swim.gill, undefined, 'サメ・クジラにえらぶたを追加しない');
      }
      if (id === 'humpback') assert.equal(swim.vertical, true);
      if (id === 'manta') assert.equal(swim.kind, 2);
      if (id === 'jellyfish') assert.equal(swim.kind, 3);
      counts.push(gltf.accessors[primitive.indices].count / 3);
    }
    assert.ok(counts[0] > 1500, '通常版に十分な輪郭分割');
    assert.ok(counts[1] < counts[0] * 0.4, '軽量版は60%以上削減');
  });

# 元ZIP方式の追加8種類

元の saltwater-fish-kit.zip の making/scripts/fishgen/{build.py,fishgen.py} を使用。
元資料は ORIGINAL-README.md。写真風の参照画像2枚は画像生成ツールで新規作成したもので、実写の転載ではない。

実行はリポジトリ直下の PowerShell から（Blender のパスは環境に合わせる）。Blender 4.4.3 でも生成を確認した。

```powershell
& blender --background --factory-startup --python making/scripts/fishgen/build.py -- great_white
$env:FISH_LOD='1'
& blender --background --factory-startup --python making/scripts/fishgen/build.py -- great_white
Remove-Item Env:FISH_LOD
Copy-Item making/public/fish/great_white*.glb public/fish/ -Force
```

- 元画像・ひれを除いた画像・目と胸びれの範囲は refs/fish に保存。
- サメ用に体幅、泳動、暗いひれの判定閾値、小さいひれの面積閾値、胸びれの側方への広がりを設定。既存魚は従来の既定値を維持。
- public/fish-kit.js に資産と種情報を登録。public/js/actors.js は追加8種類を含む全28種類を元キットの loadFish/createFish に接続する。
- サメには硬骨魚のえらぶたを付けない。サメ5種とクジラは口の画素座標から唇の切れ目、下顎の頂点ウェイトと内側を構成する。遊泳・姿勢・ひれ・開口は元キットを使う。
- 通常5036三角形、軽量708三角形。旧コード生成モデルは比較・移行用に残すが、海と図鑑は新しいGLBを読む。

## 追加種の再生成

```powershell
$env:PYTHONUTF8='1'
$fishIds='great_white','reef_shark','hammerhead','whale_shark','zebra_shark','humpback'
& blender --background --factory-startup --python making/scripts/fishgen/build.py -- @fishIds
& blender --background --factory-startup --python making/scripts/fishgen/marine.py -- manta jellyfish
$env:FISH_LOD='1'
& blender --background --factory-startup --python making/scripts/fishgen/build.py -- @fishIds
& blender --background --factory-startup --python making/scripts/fishgen/marine.py -- manta jellyfish
Remove-Item Env:FISH_LOD
Copy-Item making/public/fish/*.glb public/fish/ -Force
```

通常版と軽量版は同じ参照画像・輪郭・泳動パラメータを使い、分割密度だけを変える。

| 種類 | 画像からの形状生成 | 動きの補足 |
|---|---|---|
| サメ5種 | 側面画像＋ひれ除去画像から体の断面、ひれ、眼、アトラスを生成 | 横方向の尾振り、胸びれ、口の開閉。シュモクザメの頭幅は側面だけでは得られないため区間補正 |
| ザトウクジラ | 同じ側面処理＋上面の尾びれ画像の輪郭 | 尾を上下に振る。水平尾びれは尾パーツとして扱い、口内の陰影から除外 |
| マンタ | 上面画像の外周を格子化し、厚みと裏面を付ける | 翼端ほど大きく上下する波と頭びれの揺れ |
| ミズクラゲ | 傘の画像輪郭を回転させた殻＋写真の口腕を曲面化 | 傘の収縮と口腕の遅れた揺れ、半透明材質 |

マンタの黒い翼は背景に近いため `manta_outline.json` の手動輪郭を使用する。マンタ・クラゲは魚の側面ロフトをそのまま使わず、`marine.py` で元キットのマスク・メッシュ・UV・GLB出力を再利用する。専用形状も同じ FishActor の10動作とLODを使う。

体幅・ひれの開き・泳動振幅はゲーム表示を見て調整した値で、計測された生体データではない。マンタの裏面は同じ写真のUVを用いる。側面写真に写らない面は断面補間で作るため、完全なフォトグラメトリではない。

## 画像生成記録

画像は組み込み imagegen ツールで作成。外部の実写素材の転載ではない。最終画像は `refs/fish/` に保存し、生成時の原本も残す。

- サメ・クジラ：対象種の自然な皮膚、厳密な側面、頭を左、全身・全ひれを収める、無地チャコール背景、柔らかい照明、文字・地面・影なし。
- `_nofins`：元画像の寸法・位置・頭と胴の形を保持し、全ひれを除去して皮膚を補完する編集。
- `humpback_fluke`：水平尾びれの上面、付け根を左、上下へ広がる左右対称の尾、チャコール背景。
- `manta`：厳密な上面、頭左・尾右、上下に広がる翼、自然な黒灰色と白い肩模様、無地背景。
- `jellyfish`：ミズクラゲの側面、傘を上・口腕を下、透明な傘・四つの生殖腺・口腕、無地背景。

## 検証

- `npm test`：追加8種類×通常・軽量のGLB属性、埋め込み画像、立体寸法、口・専用泳動、ポリゴン削減を検査。
- `/model-check.html` の「確認を実行」：実際の `loadActor` で全28種類×10動作×2段階を読み、WebGL描画2時点の画素差、有限な変換・uniform、サメとクジラの開口ウェイトを検査。結果をページにJSON表示。
- `/shark-preview.html`：同じ照明と表示全長で既存魚と比較。写真の欠け、輪郭、口・翼・傘・尾を目視確認する。画素差テストだけで見た目の品質を保証したことにはしない。

2026-11-28 の最終確認：全560通り成功、エラー0件。2時点間で変化した画素は最少466。追加8種を既存キハダと比較し、海の画面で呼びかけ・ごはんへの反応を確認。`npm test` 25件、構文検査、整形検査、ビルドを通過。ビルドは実行環境の設定フォルダ書き込みを避けるため `ASTRO_TELEMETRY_DISABLED=1` を指定した。

# うみのこ — 一匹と、世界の海へ

自分だけの一匹が世界の海を旅する、3Dのペット水族館です。サメ好きのために5種類のサメを用意し、既存の海水魚20種類、ザトウクジラ、ミズクラゲ、マンタと合わせて28種類から選べます。

## できること

- 初回は泳ぐ実モデルを横スワイプして全28種類から選択。見た目の特徴とゲーム内の泳ぎ方を読み、名前・色の編集へ進めます。設定の「魚を見ながら選ぶ」からも開けます。
- 名前・体色・追加模様・大きさを編集し、海の中でプレビュー。呼ぶと少しずつ違う距離・速さで近づき、ごはんにも反応します。
- 球体の世界を回し、16の代表海域や外洋を選んで旅へ。画面を閉じていた間も、サーバー時刻から現在地を計算します。
- 主要海流を線と粒子で表示。流れに沿う方向は移動が速くなり、水中の粒子と海藻にも流れを反映します。
- 約600km以内の実際の別ユーザーのペットとすれ違い、旅と出会いの履歴を保存します。架空の利用者は表示しません。
- 撮影した画像を端末へ保存できます。

## ローカル起動（Windows PowerShell）

Node.js 22.12以上が必要です。リポジトリを開いて実行します。

```powershell
npm ci
$env:ASTRO_TELEMETRY_DISABLED = '1'
npm run dev
```

[http://127.0.0.1:8003/](http://127.0.0.1:8003/) を開きます。初回起動時に匿名の一匹を作成し、開発時は `data/ocean.json` へ保存します。three.jsは同梱配信するため、起動後の描画にCDNは不要です。

所有者はHttpOnly Cookieで識別します。Cookieを消すと同じペットに戻れません。氏名・メール・実際の位置情報は集めません。画面の海上座標はゲーム内の座標です。

## 検証

```powershell
npm test
npm run check
npm run format:check
$env:ASTRO_TELEMETRY_DISABLED = '1'
npm run build
```

テストは追加8種×10動作、全16海域の経路、日付変更線、海流と旅行時間、長期間の不在、入力検証、2利用者の共有と所有権を検証します。ブラウザー確認の記録は [docs/STATUS.md](docs/STATUS.md) に記載します。

## 公開と保存

公開先はロリポップ！デプロイナウ、構成はAstro + Node.jsです。公開環境では **外部PostgreSQLの `DATABASE_URL` が必要** です。ファイル保存で本番公開したように見せないため、未設定の本番APIは保存処理を停止します。接続文字列はデプロイナウの環境変数へ設定し、Gitやチャットへ貼り付けないでください。

具体的な設定は [docs/DEPLOY.md](docs/DEPLOY.md) を参照してください。`node scripts/check-production.mjs` で、DB未設定の本番ビルドが保存を拒否することを検証できます。

本番ビルドを独立したローカルデータで確認する場合のみ、次の設定を使えます。

```powershell
$env:HOST = '127.0.0.1'
$env:PORT = '8004'
$env:ALLOW_LOCAL_STORE = '1'
$env:OCEAN_DATA_FILE = 'data/build-test.json'
npm start
```

別のPowerShellで `node scripts/smoke.mjs` を実行すると、ローカルの本番ビルドに対して28種の保存と2利用者の共有を確認します。テスト用のペットがこの保存先に作成されます。

## 仕組みと現在の制限

- `public/js/ocean.js` は海の描画とふれあい、`creatures.js` は独自の生きもの、`actors.js` は元キットとの統合と色変更を担当します。
- `world.js` は座標・海流・経路・時刻の純粋な計算、`globe.js` は球体の表示、`app.js` は画面操作とAPI通信を担当します。
- `src/server/domain.js` は旅とペットの規則、`api.js` は入力・所有権、`store.js` は永続化を担当します。
- 海岸はNatural Earthの低解像度データと2.5度間隔の海上グリッドです。細い海峡・小さい島の周辺は省略されます。極点へは指定できません。
- 海流は主要な表層海流を参考にしたゲーム用の近似で、実測値・予報・流体解析ではありません。旅行速度の基準1200km/hもゲーム用です。
- 登録上限は試作として500匹。近傍APIは最大6匹、海の描画は最大4匹、履歴は最新100件です。大規模運用には保存構造と検索の拡張が必要です。
- 名前と見た目、ゲーム内の海域は他の利用者に表示されます。匿名Cookie方式のため別端末への引き継ぎ機能はまだありません。

開発目標と実行指示は [docs/GOAL.md](docs/GOAL.md) を参照してください。

## 素材とライセンス

- `public/fish/` と `public/fish-kit.js` はユーザー提供の saltwater-fish-kit（CC0）に由来します。配布元表記は [LICENSE.txt](LICENSE.txt)、[元の配布案内](https://cda-social.github.io/aquarium/models-gallery.html) を参照してください。
- three.jsは別ライブラリ（MIT License、© three.js authors）。ビルド時にライセンスも `public/vendor/three/LICENSE` へコピーします。
- 地形はworld-atlas 2.0.2によるNatural Earth 4.1.0の再配布データ。海流の考え方は [NOAAの説明](https://oceanservice.noaa.gov/facts/current.html) を参照し、ポリラインは本作向けに簡略化しています。
- 追加8種類は本作のためにコードで制作した独自のモデルです。生物学的な正確さを保証するものではありません。
- `LICENSE.txt` は元魚キットの表記で、本作の新規コード全体をCC0と宣言するものではありません。Maneaterの画像・ゲームアセットは含みません。

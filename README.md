# 海を旅する、うちの子

実際の魚の3Dモデルとゲーム調の海を使った、ペット水族館の開発リポジトリです。

## 現在の起動方法

PowerShellでこのフォルダを開きます。

```powershell
python -m http.server 8002 --bind 127.0.0.1
```

ブラウザーで http://127.0.0.1:8002/ を開きます。three.js r187はCDNから読み込むため、インターネット接続が必要です。

現段階の試作は、魚20種類、名前・表示サイズ変更、遊泳と接近、ごはん演出、写真プレビュー、視点操作を備えています。旅行・共有・色と模様の編集はこれから実装します。

開発目標と実行指示は [docs/GOAL.md](docs/GOAL.md)、進捗は [docs/STATUS.md](docs/STATUS.md) を参照してください。

## 素材と権利表記

- `fish/` と `fish-kit.js` はユーザー提供の saltwater-fish-kit に由来します。配布元のCC0表記は `LICENSE.txt` に保持しています。
- 元の配布案内: https://cda-social.github.io/aquarium/models-gallery.html
- three.jsは別ライブラリ（MIT License、© three.js authors）です。 https://github.com/mrdoob/three.js/blob/dev/LICENSE
- `LICENSE.txt` は魚キットの表記です。本プロジェクトで新しく作成したコード全体をCC0と宣言するものではありません。
- Maneaterの画像・ゲームアセット・生成モックアップ画像は本リポジトリに含めていません。

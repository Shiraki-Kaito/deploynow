# 元ZIP方式のホホジロザメ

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
- public/fish-kit.js に資産と種情報を登録。public/js/actors.js は great_white を元キットの loadFish/createFish に接続する。
- サメには硬骨魚のえらぶたを付けない。この試作では独立した開口リグは未追加。遊泳・姿勢・ひれの動きは元キットを使う。
- 通常5036三角形、軽量708三角形。旧コード生成モデルは比較・移行用に残すが、海と図鑑は新しいGLBを読む。

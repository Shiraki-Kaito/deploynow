# デプロイナウへの公開手順

## 必要なもの

- デプロイナウのアカウント（作成済み）
- 外部PostgreSQL。ここではSupabaseの新しいプロジェクトを使う。
- GitHubリポジトリ `Shiraki-Kaito/deploynow` の `main`

## データベース

1. Supabaseでアカウントとプロジェクトを作成する。パスワード設定・規約同意はユーザー本人が行う。
2. プロジェクトの **Connect → Session pooler** でPostgreSQLの接続URIを取得する。RESTのプロジェクトURLやanonキーではない。
3. 接続URIからパスワード部分とその前のコロンを除き、`DATABASE_URL` に設定する。元のパスワードは別の `DATABASE_PASSWORD` に機密情報として登録すると、記号の変換はアプリが行う。パスワード込みの従来形式も利用可能。接続情報をチャット、Git、スクリーンショットに載せない。
4. アプリは最初の接続時に `ocean_private.ocean_state` を作成する。接続するDBユーザーにスキーマとテーブルの作成権限が必要。
5. `ocean_private` をSupabaseの **Exposed schemas** へ追加しない。このアプリはサーバーからPostgreSQLへ直接接続し、SupabaseのData APIは使わない。

公式: [接続方法](https://supabase.com/docs/guides/database/connecting-to-postgres)、[スキーマと公開API](https://supabase.com/docs/guides/database/tables)

## デプロイナウ

1. GitHubから `Shiraki-Kaito/deploynow` を選び、新規プロジェクトを作成する。
2. フレームワークは **Astro**、ブランチは **main**、ルートディレクトリはリポジトリのルート。
3. インストール `npm ci --ignore-scripts`、ビルド `npm run build`、出力 `dist`。Node.js対応のAstro設定を使う。
4. 環境変数に `DATABASE_URL` と `DATABASE_PASSWORD` を登録する。パスワードは管理画面で直接入力し、「機密情報として扱う」を有効にする。
5. `ALLOW_LOCAL_STORE` は未設定または `0`。公開時に `1` にしない。
6. デプロイして、発行されたHTTPS URLで初回作成・編集保存・再読込を確認する。
7. 別ブラウザで二匹目を作り、近くの仲間への反映と互いの編集が独立していることを確認する。

標準の `*.lolipop-now.app` はAstroの許可ホストへ設定済み。別ドメインを使う場合は `astro.config.mjs` の `security.allowedDomains` にその正確なホストを追加して再ビルドする。

DB未接続の本番ビルドでは、画面に接続エラーが出る。データが失われるファイル保存へ自動的に切り替えない。

公式: [Astroの公開](https://deploy.lolipop.jp/docs/frameworks/astro)

## 公開後の確認項目

- 同一ブラウザでリロードして名前・種類・見た目・目的地が保持される。
- 時間経過後に現在地が進み、到着後は次の旅になる。
- PCとスマートフォンで地球儀・海流・編集・ふれあいが操作できる。
- 他のペットがいる場合だけ、近くの仲間と出会いが表示される。
- 再デプロイ後も同じペットに戻れる。
- ブラウザのコンソールとサーバーログに予期しないエラーがない。

コンテストの応募フォーム送信は、この公開作業には含まない。

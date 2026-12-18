# license-agreement

Funmary のリポジトリ (組織 [funmary-app](https://github.com/funmary-app)) で、PR の作者に、ライセンスへの同意を求める Cloudflare Worker です。

1. だれかが PR を開く (または push する) と、GitHub App の Webhook が届く
2. そのリポジトリでの同意の記録がなければ、PR に案内のコメント (同意のページへのリンク) を送り、検査「ライセンスへの同意」を「待ち」にする
3. 作者が同意のページで GitHub にログインし、「同意する」を押すと、D1 に記録し、その人がそのリポジトリで開いている PR の検査を通す。そのあと、案内のコメントがあった PR のページに戻す

- 同意は**リポジトリごとに 1 回**です。同じ人でも、別のリポジトリでは、もう一度同意を求めます
- リポジトリの持ち主や組織のメンバーにも、ほかの人と同じく同意を求めます。求めないのは、Bot (Renovate など) の PR だけです
- 記録は、リポジトリと人の ID で持ちます。リポジトリの名前を変えたり、移管したりしても、記録は切れません
- 受け付けるのは、`cloudflare.config.ts` の `ALLOWED_OWNERS` (カンマ区切り。今は `funmary-app`) の持ち主のリポジトリだけです。GitHub App は組織の外の人もログインできるように公開にするので、ほかの人が自分のリポジトリにインストールしても、そのリポジトリでは何もしません。fork して使うときは、自分の持ち主に替えます

## 同意してもらう文面

各リポジトリの既定のブランチの `.github/license-agreement.md` を、そのまま同意のページに出します (HTML としては解釈せず、ただの文字として出します)。

- このファイルの版 (Git の blob の SHA) を、同意の版として記録します。文面を変えると、前の版に同意した人にも、もう一度同意を求めます
- ファイルがないリポジトリでは、GitHub が判定したそのリポジトリのライセンスへのリンクを出します。版は、ライセンスのファイルの SHA です

## リポジトリを対象に加える

1. そのリポジトリに `.github/license-agreement.md` を置く (書き方は、このリポジトリのものを参考にする)
2. GitHub App (下の「最初の準備」で作るもの) を、そのリポジトリにもインストールする
3. そのリポジトリの ruleset の必須の検査に「ライセンスへの同意」を足す (送り元を、この GitHub App に限る)

App がまだ入っていないリポジトリの同意のページは、「受け付けていません」という 404 のページになります。

## 開発

```sh
pnpm install
pnpm dev            # 手元で動かす。秘密の値は .dev.vars (Git の管理対象外) に書く
pnpm format         # 整形
pnpm typecheck      # 型の検査
pnpm test           # テスト
pnpm build:check    # Cloudflare に送らずに、組み立てられるかを確かめる
```

Worker の設定は `cloudflare.config.ts` にあります。Worker の型 (`Env`) は、`pnpm typecheck` のたびに cf がこのファイルから `.cloudflare/types/` に作ります (Git の管理対象外)。エディターで型が古いときは `pnpm types` で作り直します。ブランチ、コミットメッセージ、PR の決まりは [CONTRIBUTING.md](CONTRIBUTING.md) にあります。

## 最初の準備 (作者の操作)

順番に行います。`cloudflare.config.ts` の `bindings.secret()` にある秘密の値がそろうまで、Worker は反映できません。そのため、GitHub App を先に作り、最初の反映で秘密の値も一緒に置きます。

Worker の URL は `https://license-agreement.<アカウントのサブドメイン>.workers.dev` です。サブドメインは、Cloudflare のダッシュボードの Workers & Pages で確かめられます。反映の前から URL は決まっているので、1 の GitHub App の設定にそのまま使えます。

### 1. GitHub App

組織 `funmary-app` の Settings の Developer settings から、GitHub App を作ります。

| 項目                                                   | 値                                                                                                                                                                                                        |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Redirect URI                                           | `<Worker の URL>/callback`                                                                                                                                                                                |
| Request user authorization (OAuth) during installation | 外す                                                                                                                                                                                                      |
| Webhook URL                                            | `<Worker の URL>/webhook`                                                                                                                                                                                 |
| Webhook secret                                         | 推測できない長い文字列 (`openssl rand -hex 32` など)                                                                                                                                                      |
| Repository permissions                                 | Contents: Read-only (同意の文面とライセンスを読む)、Pull requests: Read and write (PR に案内のコメントを書く)、Issues: Read and write、Commit statuses: Read and write (Metadata: Read-only は自動で付く) |
| Subscribe to events                                    | Pull request                                                                                                                                                                                              |
| Where can this GitHub App be installed?                | Any account (組織の外の人もログインできるように、公開にする。ほかの持ち主のリポジトリは ALLOWED_OWNERS で断る)                                                                                            |

作ったら、次を行います。

1. Client secret を作って控える。Client ID も控える
2. 秘密鍵 (Private key) を作ってダウンロードする。GitHub が配る鍵は PKCS#1 の形なので、Worker で読める PKCS#8 の形に変換する

   ```sh
   openssl pkcs8 -topk8 -nocrypt -in ダウンロードした鍵.pem -out key-pkcs8.pem
   ```

3. App を、対象のリポジトリ (`funmary-app/funmary` と、このリポジトリ) にインストールする

### 2. Worker の秘密の値と、最初の反映

`pnpm exec cf auth login` でログインします (cf は Wrangler のログインを使いません)。ログインで使えるアカウントが複数あるときは、`CLOUDFLARE_ACCOUNT_ID` で選びます。

6 つの秘密の値を、`名前=値` の形で 1 つのファイル (Git の管理対象外の場所) に書きます。

```sh
GITHUB_APP_ID=...           # App の ID (App の設定画面の上にある数字)
GITHUB_APP_PRIVATE_KEY=...  # key-pkcs8.pem の中身 (BEGIN PRIVATE KEY の行から END の行まで)
GITHUB_WEBHOOK_SECRET=...   # 1 の Webhook secret
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
SIGNING_KEY=...             # 推測できない長い文字列 (openssl rand -hex 32 など)
```

最初の反映では、このファイルを `--secrets-file` で渡し、Worker と秘密の値を一緒に置きます。続けて、D1 のマイグレーションを当てます。

```sh
pnpm exec cf deploy --secrets-file <ファイル>
node scripts/apply-d1-migrations.mjs
```

次からは `pnpm run deploy` で、Worker の反映と D1 のマイグレーションをまとめて行います。秘密の値を 1 つだけ変えるときは `pnpm exec cf workers secrets update <名前> --worker license-agreement` を使います。

秘密鍵のファイル (`key-pkcs8.pem` とダウンロードした鍵) は、置いたら手元から消します。

D1 は、初めての反映のときに cf が作ります (`cloudflare.config.ts` に D1 の ID は書きません)。次からの反映も、同じ名前の D1 につながります。`cf d1 migrations apply` は D1 の ID しか受け取らないので、`scripts/apply-d1-migrations.mjs` が名前から ID を引いて渡します。fork して自分のアカウントで動かすときも、同じ手順で D1 ができます。

### 3. 自動の反映と、必須の検査

1. Cloudflare で API トークンを作る (権限: Account の Workers Scripts: Edit と D1: Edit)。ダッシュボードの「API Tokens」の作成画面で、2 つの権限を付け、対象のアカウントを選ぶ。作ったトークンは、画面からコピーしてすぐ `gh secret set CLOUDFLARE_API_TOKEN --env production` で置く
2. このリポジトリの Settings で、環境 `production` を作り、secret の `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を置く。リポジトリの変数 (Variables) に `DEPLOY_ENABLED` (`true`) を置く。これで、main が変わるたびに反映される
3. 対象のリポジトリの ruleset の必須の検査に「ライセンスへの同意」を足す (送り元を、作った GitHub App に限る)。このリポジトリの必須の検査は、「検査とテスト」、「コミットメッセージの検査」、「秘密情報の混入検査」、「ライセンスへの同意」
4. 別のアカウントで試しに PR を開き、案内のコメントと同意の流れを確かめる。リポジトリの持ち主やメンバーにも同意を求めるので、作者も各リポジトリで 1 回同意する

## ライセンス

BSD 3-Clause License ([LICENSE-BSD-3-CLAUSE](LICENSE-BSD-3-CLAUSE)) と Apache License, Version 2.0 ([LICENSE-APACHE](LICENSE-APACHE)) のデュアルライセンスです。このリポジトリでも、初めての PR のときにライセンスへの同意をお願いしています ([CONTRIBUTING.md](CONTRIBUTING.md))。

// 外部の人の PR で、ライセンスへの同意を求める Worker。URL は workers.dev (本番のドメインを公開しない)
import { bindings, defineConfig } from 'cf/config';

// D1 の ID は書かない。cf deploy が、この名前の D1 を探してつなぎ、なければ作る。
// マイグレーションは scripts/apply-d1-migrations.ts が、この名前から ID を引いて当てる
export const D1_DATABASE_NAME = 'funmary-license-agreement';

export default defineConfig({
	worker: {
		name: 'license-agreement',
		compatibilityDate: '2026-10-02',
		entrypoint: 'src/index.ts',
		workersDev: true,
		observability: {
			enabled: true,
			traces: {
				enabled: true,
			},
		},
		env: {
			// 受け付けるリポジトリの持ち主 (組織かユーザー)。カンマで区切る。fork して使うときは、自分の持ち主に替える
			ALLOWED_OWNERS: bindings.text('funmary-app'),
			// 秘密の値。cf workers secrets update で置く (README.md を参照)
			GITHUB_APP_ID: bindings.secret(),
			GITHUB_APP_PRIVATE_KEY: bindings.secret(),
			GITHUB_WEBHOOK_SECRET: bindings.secret(),
			GITHUB_CLIENT_ID: bindings.secret(),
			GITHUB_CLIENT_SECRET: bindings.secret(),
			SIGNING_KEY: bindings.secret(),
			DB: bindings.d1({ name: D1_DATABASE_NAME }),
		},
	},
});

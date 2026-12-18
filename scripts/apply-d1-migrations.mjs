// D1 にマイグレーションを当てる。cf d1 migrations apply は D1 の ID しか受け取らず、
// cloudflare.config.ts には ID を書かないので、名前から ID を引いて渡す。
// D1 は cf deploy が作るので、cf deploy のあとに動かす
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { D1_DATABASE_NAME } from '../cloudflare.config.ts';

// Windows でも動くように、シェルを通さず、cf の本体を Node.js で直接動かす
const cfBin = join(dirname(createRequire(import.meta.url).resolve('cf/package.json')), 'bin', 'cf');

/** @param {string[]} args */
function cf(args, stdio = 'inherit') {
	return execFileSync(process.execPath, [cfBin, ...args], { encoding: 'utf8', stdio });
}

// --name は部分一致で探すので、名前が完全に同じものを選ぶ
const output = cf(
	['d1', 'list', '--name', D1_DATABASE_NAME, '--fields', 'uuid,name'],
	['ignore', 'pipe', 'inherit'],
);
/** @type {{ uuid: string; name: string }[]} */
const databases = JSON.parse(output);
const database = databases.find((d) => d.name === D1_DATABASE_NAME);
if (!database) {
	throw new Error(`D1 の ${D1_DATABASE_NAME} が見つかりません。先に cf deploy で作ってください`);
}

cf(['d1', 'migrations', 'apply', database.uuid, '--dir', 'migrations']);

/**
 * Copies the one PWA codebase into the native shells and, when
 * KASHIF_API_BASE is set, points the app at the deployed API.
 *
 *   KASHIF_API_BASE=https://kashif.<subdomain>.workers.dev npm run sync-web
 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, '../../pwa');
const targets = [path.resolve(here, 'www'), path.resolve(here, '../electron/www')];

const SKIP = new Set(['_headers', 'node_modules', '.DS_Store']);

async function copyTree(from, to) {
  await rm(to, { recursive: true, force: true });
  await mkdir(to, { recursive: true });
  await cp(from, to, {
    recursive: true,
    filter: (src) => !SKIP.has(path.basename(src)),
  });
}

async function pointAtApi(dir) {
  const configPath = path.join(dir, 'config.js');
  if (!existsSync(configPath)) return;
  const apiBase = process.env.KASHIF_API_BASE || '';
  if (!apiBase) {
    console.log(`[${path.basename(path.dirname(dir))}] KASHIF_API_BASE is empty: keeping the API URL already in config.js`);
    return;
  }
  const body = await readFile(configPath, 'utf8');
  const next = body.replace(/window\.WALLET_API_BASE\s*=\s*"[^"]*";/,
    `window.WALLET_API_BASE = "${apiBase.replace(/\/+$/, '')}";`);
  await writeFile(configPath, next);
  console.log(`[${path.basename(path.dirname(dir))}] WALLET_API_BASE = "${apiBase}"`);
}

for (const target of targets) {
  await copyTree(source, target);
  await pointAtApi(target);
  console.log(`copied ${source} -> ${target}`);
}

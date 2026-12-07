/**
 * 组装静态产物：把页面与 data/ 复制到 site/，总站与 CI 只认 site/。
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'site');
const dataDir = path.join(root, 'data');
const report = path.join(dataDir, 'report.json');
if (!existsSync(report)) {
  console.error('[switch-lab] 缺少 data/report.json：在 switch 里跑 node tools/conformance.mjs，'
    + '再在本仓库跑 npm run refresh');
  process.exit(1);
}

rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
for (const file of ['index.html', 'app.css', 'app.js', 'cover.js', 'cover.svg']) {
  const from = path.join(root, file);
  if (existsSync(from)) cpSync(from, path.join(site, file));
}
cpSync(dataDir, path.join(site, 'data'), { recursive: true });

const summary = JSON.parse(readFileSync(report, 'utf8'));
const bytes = statSync(path.join(site, 'data', 'report.json')).size;
console.log('[switch-lab] site ready: ' + (summary.cases || []).length + ' 例 · 通过 '
  + summary.passed + '/' + summary.total + ' · report ' + Math.round(bytes / 1024) + 'KB');

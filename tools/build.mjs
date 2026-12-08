/**
 * 组装静态产物：把页面与 data/ 复制到 site/，总站与 CI 只认 site/。
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(root, 'site');
const dataDir = path.join(root, 'data');
const report = path.join(dataDir, 'report.json');
if (!existsSync(report)) {
  console.error('[switch-lab] 缺少 data/report.json：在 typora 里跑 node tools/conformance-typora.mjs，'
    + '再在本仓库跑 npm run refresh --collect-only');
  process.exit(1);
}

rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
for (const file of ['index.html', 'app.css', 'app.js', 'cover.js', 'cover.svg']) {
  const from = path.join(root, file);
  if (existsSync(from)) cpSync(from, path.join(site, file));
}
cpSync(dataDir, path.join(site, 'data'), { recursive: true });

// 资源版本号按内容哈希重写：手写 `?v=3` 一旦忘了 bump，浏览器就会拿旧的 app.js 配
// 新的 data/report.json——列表里的编号、新用例都看不见。总站的 hub 也是这么做的。
const version = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
const indexPath = path.join(site, 'index.html');
if (existsSync(indexPath)) {
  let html = readFileSync(indexPath, 'utf8');
  for (const name of ['app.css', 'app.js', 'cover.js']) {
    const file = path.join(site, name);
    if (!existsSync(file)) continue;
    const escaped = name.replaceAll('.', '\\.');
    html = html.replace(new RegExp('(' + escaped + ')\\?v=[^"\'\\s<>]*', 'g'), '$1?v=' + version(file));
  }
  writeFileSync(indexPath, html);
}

const summary = JSON.parse(readFileSync(report, 'utf8'));
const bytes = statSync(path.join(site, 'data', 'report.json')).size;
console.log('[switch-lab] site ready: ' + (summary.cases || []).length + ' 例 · 通过 '
  + summary.passed + '/' + summary.total + ' · report ' + Math.round(bytes / 1024) + 'KB');

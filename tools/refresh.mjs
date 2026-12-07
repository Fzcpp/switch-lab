/**
 * 刷新判定数据：跑一遍 switch 的机制判定集，把结论与截图收进 data/。
 *
 *   node tools/refresh.mjs [--tolerance 3] [--only=z-index,flex-shrink]
 *
 * 需要在同级目录有 switch 仓库并装好依赖（cd switch && npm ci），
 * 浏览器优先用 CHROME 环境变量指定的 Chrome，否则用 Playwright 自带的 chromium。
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const switchDir = path.resolve(process.env.SWITCH_DIR || path.join(root, '..', '..', 'switch'));
const runner = path.join(switchDir, 'tools', 'conformance.mjs');
if (!existsSync(runner)) {
  console.error('[switch-lab] 找不到判定集：' + runner);
  process.exit(2);
}

const passthrough = process.argv.slice(2);
// --collect-only：不重跑判定集，只把 switch/verify-output/conformance/ 的现有结论收进来。
const collectOnly = passthrough.includes('--collect-only');
const args = passthrough.filter((value) => value !== '--collect-only');
if (!collectOnly) {
  const withTolerance = args.some((value) => value.startsWith('--tolerance')) ? args : ['--tolerance', '3', ...args];
  console.log('[switch-lab] 运行判定集: node ' + path.relative(root, runner) + ' ' + withTolerance.join(' '));
  const run = spawnSync(process.execPath, [runner, ...withTolerance], { cwd: switchDir, stdio: 'inherit' });
  if (run.status !== 0) {
    // 判定集有失败用例时退出码非 0，但结论仍然值得收进来（实验室就是看这些的）。
    console.warn('[switch-lab] 判定集退出码 ' + run.status + '，继续收集现有结论');
  }
}

const outDir = path.join(switchDir, 'verify-output', 'conformance');
const summaryPath = path.join(outDir, 'report.json');
if (!existsSync(summaryPath)) {
  console.error('[switch-lab] 没有找到判定集产物: ' + summaryPath);
  process.exit(1);
}
const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));

// 判定集可能只跑了一部分（--only=xxx）：把半份结论收进 data/ 会把看板清空。
// 这里拦住，真要收半份得显式加 --partial。
const caseDir = path.join(switchDir, 'conformance', 'cases');
const caseCount = existsSync(caseDir)
  ? readdirSync(caseDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.')).length
  : 0;
const collected = (summary.cases || []).length;
if (caseCount && collected < caseCount && !passthrough.includes('--partial')) {
  console.error('[switch-lab] 判定集只有 ' + collected + '/' + caseCount + ' 例的结论；'
    + '先在 switch 里跑完整判定集（node tools/conformance.mjs --tolerance 3），'
    + '或者用 --partial 明确只收这一部分。');
  process.exit(1);
}

const IMAGES = {
  reference: 'reference.png',
  adapted: 'adapted.png',
  diff: 'diff.png',
  diffNoText: 'diff-notext.png'
};
const TYPORA_IMAGES = {
  typora: ['adapted.png', 'typora.png'],
  typoraDiff: ['diff.png', 'typora-diff.png'],
  typoraDiffNoText: ['diff-notext.png', 'typora-diff-notext.png']
};
const typoraOutDir = path.join(switchDir, 'verify-output', 'conformance-typora');
const typoraSummaryPath = path.join(typoraOutDir, 'report.json');
const typoraSummary = existsSync(typoraSummaryPath)
  ? JSON.parse(readFileSync(typoraSummaryPath, 'utf8'))
  : null;
const typoraById = new Map(
  (typoraSummary && Array.isArray(typoraSummary.cases) ? typoraSummary.cases : [])
    .map((row) => [row.id, row])
);
const SOURCES = { html: 'index.html', css: 'style.css', js: 'case.js' };

const dataDir = path.join(root, 'data');
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

const cases = [];
for (const row of summary.cases || []) {
  const images = {};
  const caseOut = path.join(outDir, row.id);
  for (const [key, file] of Object.entries(IMAGES)) {
    const from = path.join(caseOut, file);
    if (!existsSync(from)) continue;
    mkdirSync(path.join(dataDir, row.id), { recursive: true });
    cpSync(from, path.join(dataDir, row.id, file));
    images[key] = 'data/' + row.id + '/' + file;
  }
  for (const [key, [fromFile, toFile]] of Object.entries(TYPORA_IMAGES)) {
    const from = path.join(typoraOutDir, row.id, fromFile);
    if (!existsSync(from)) continue;
    mkdirSync(path.join(dataDir, row.id), { recursive: true });
    cpSync(from, path.join(dataDir, row.id, toFile));
    images[key] = 'data/' + row.id + '/' + toFile;
  }
  const source = {};
  for (const [key, file] of Object.entries(SOURCES)) {
    const from = path.join(switchDir, 'conformance', 'cases', row.id, file);
    if (existsSync(from)) source[key] = readFileSync(from, 'utf8');
  }
  const typoraRow = typoraById.get(row.id);
  const typora = typoraRow ? {
    pass: typoraRow.pass,
    paint: typoraRow.pixels,
    glyph: typoraRow.glyph,
    rects: typoraRow.rects,
    compared: typoraRow.compared,
    maxDelta: typoraRow.maxDelta,
    text: typoraRow.text,
    onlyReference: typoraRow.onlyReference,
    onlyAdapted: typoraRow.onlyAdapted,
    reason: typoraRow.reason
  } : null;
  // 汇总里的像素列叫 pixels（paint 口径）；页面上统一用 paint 这个名字。
  cases.push({ ...row, paint: row.pixels, images, source, ...(typora ? { typora } : {}) });
}

const payload = {
  updatedAt: new Date().toISOString(),
  viewport: summary.viewport,
  tolerance: summary.tolerance,
  maxRatio: summary.maxRatio,
  passed: summary.passed,
  total: summary.total,
  regressions: summary.regressions,
  stale: summary.stale,
  typora: typoraSummary ? {
    passed: typoraSummary.passed,
    total: typoraSummary.total,
    regressions: typoraSummary.regressions
  } : null,
  cases
};
writeFileSync(path.join(dataDir, 'report.json'), JSON.stringify(payload, null, 2) + '\n');
console.log('[switch-lab] 收进 ' + cases.length + ' 个用例 → data/');

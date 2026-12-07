/**
 * 机制判定实验室：把 switch 判定集的结论摆成看得懂的页面。
 *
 * 数据来自 tools/refresh.mjs 生成的 data/report.json：每个用例一条结论、
 * 六张截图（参考 / 适配 v1 / 适配 v2 / 两路差异 / 去文字差异）、并排三列与用例源码。
 * 页面本身不跑判定——判定要在 Node 里用 Playwright 跑，这里只负责呈现。
 */

const state = {
  data: null,
  id: null,
  // 先看原版，再对照适配版；差异图放在后面（它是 pixelmatch 的浅色差异图，需要浅底）。
  view: 'reference'
};

const VIEWS = [
  { key: 'reference', label: '原版' },
  { key: 'adapted', label: '适配版 v1' },
  { key: 'typora', label: '适配版 v2' },
  { key: 'diff', label: 'v1 差异' },
  { key: 'typoraDiff', label: 'v2 差异' },
  { key: 'diffNoText', label: '差异·去文字' }
];
const COMPARE = 'compare';

const el = (id) => document.getElementById(id);
const pct = (value) => (value == null ? '—' : (value * 100).toFixed(2) + '%');

function renderMeta() {
  const data = state.data;
  const known = data.cases.filter((item) => item.known).length;
  const ok = !data.regressions && !known;
  const chips = [
    '<span class="chip ' + (ok ? 'ok' : data.regressions ? 'bad' : 'warn') + '">通过 ' + data.passed + '/' + data.total + '</span>',
    '<span class="chip ' + (data.regressions ? 'bad' : 'ok') + '">回归 ' + (data.regressions || 0) + '</span>',
    ...(known ? ['<span class="chip warn">已知残差 ' + known + '</span>'] : []),
    ...(data.typora ? ['<span class="chip ' + (data.typora.passed === data.typora.total ? 'ok' : 'bad') + '">v2 ' + data.typora.passed + '/' + data.typora.total + '</span>'] : []),
    '<span class="chip">编号 #' + (data.cases[0] && data.cases[0].number != null ? data.cases[0].number : 1)
      + '–#' + (data.cases.length && data.cases[data.cases.length - 1].number != null
        ? data.cases[data.cases.length - 1].number : data.cases.length) + '</span>',
    '<span class="chip">视口 ' + data.viewport.width + '×' + data.viewport.height + '</span>',
    '<span class="chip">矩形容差 ' + data.tolerance + 'px</span>',
    '<span class="chip">← → 切换用例</span>'
  ];
  if (data.updatedAt) {
    const when = new Date(data.updatedAt);
    chips.push('<span class="chip">刷新 ' + when.toLocaleString('zh-CN', { hour12: false }) + '</span>');
  }
  el('meta').innerHTML = chips.join('');
}

function renderList() {
  const list = el('list');
  list.innerHTML = '';
  for (const item of state.data.cases) {
    const button = document.createElement('button');
    button.className = 'item';
    button.type = 'button';
    button.setAttribute('aria-current', String(item.id === state.id));
    const paint = pct(item.paint);
    // 已知残差不是回归：单独一种颜色，免得和待修项混在一起。
    const markState = item.pass ? 'pass' : (item.known ? 'known' : 'fail');
    button.innerHTML = '<span class="mark ' + markState + '"></span>'
      + '<span class="idx">#' + (item.number == null ? '?' : item.number) + '</span>'
      + '<span class="name">' + item.id + '</span>'
      + '<span class="num">' + paint + '</span>'
      + (item.typora ? '<span class="num v2" title="适配版 v2">' + pct(item.typora.paint) + '</span>' : '');
    button.addEventListener('click', () => select(item.id));
    list.appendChild(button);
  }
}

function metric(label, value, cls) {
  return '<div class="cell ' + (cls || '') + '"><b>' + value + '</b><span>' + label + '</span></div>';
}

function renderDetail() {
  const item = state.data.cases.find((entry) => entry.id === state.id);
  const detail = el('detail');
  if (!item) {
    detail.innerHTML = '<div class="empty">左侧选一个用例</div>';
    return;
  }
  const images = item.images || {};
  const src = images[state.view];
  const tabs = VIEWS.map((view) => '<button class="tab" type="button" data-view="' + view.key + '" aria-pressed="'
    + (view.key === state.view) + '">' + view.label + '</button>').join('')
    + '<button class="tab" type="button" data-view="' + COMPARE + '" aria-pressed="'
    + (state.view === COMPARE) + '">并排三列</button>';
  const worst = (item.worst || []).slice(0, 6);
  const worstRows = worst.length
    ? worst.map((row) => '<tr><td class="num">' + row.delta.toFixed(1) + '</td><td>' + (row.cls || row.id || '—')
      + '</td><td>' + row.path + '</td></tr>').join('')
    : '<tr><td colspan="3">矩形逐节点命中</td></tr>';
  const source = item.source || {};
  const sourceBlock = ['html', 'css', 'js'].filter((key) => source[key]).map((key) =>
    '<h3>' + key + '</h3><pre>' + escapeHtml(source[key]) + '</pre>').join('');
  detail.innerHTML = [
    '<div class="head">',
    '<h2>' + (item.number == null ? '' : '#' + item.number + ' ') + item.id + '</h2>',
    '<span class="verdict ' + (item.pass ? 'pass' : item.known ? 'known' : 'fail') + '">'
      + 'v1 ' + (item.pass ? '通过' : item.known ? '已知残差' : '未通过') + '</span>',
    item.typora ? '<span class="verdict ' + (item.typora.pass ? 'pass' : 'fail') + '">v2 '
      + (item.typora.pass ? '通过' : '未通过') + '</span>' : '',
    '<span class="note">' + (item.typora && !item.typora.pass
      ? 'v2: ' + (item.typora.reason || '未通过')
      : (item.reason && item.reason !== 'ok' ? item.reason : '矩形、文本与结构全部命中')) + '</span>',
    '</div>',
    '<div class="tabs">' + tabs + '</div>',
    state.view === COMPARE
      ? renderCompare(item)
      : '<div class="shot ' + (state.view.startsWith('diff') || state.view === 'typoraDiff' ? 'diff' : '') + '">'
        + (src ? '<img alt="' + item.id + ' ' + state.view + '" src="' + src + '">' : '') + '</div>',
    state.view.startsWith('diff') && item.paint === 0
      ? '<p class="hint">这一例的差异图是空白的：参考版与适配版逐像素一致。</p>'
      : '',
    '<div class="grid">',
    metric('paint 像素差', pct(item.paint), item.paint > 0.02 ? 'warn' : 'good'),
    metric('glyph 整帧差', pct(item.glyph)),
    metric('矩形偏差', (item.rects || 0) + '/' + (item.compared || 0), item.rects ? 'warn' : 'good'),
    metric('最大偏差', (item.maxDelta || 0).toFixed(1) + 'px', item.maxDelta > 3 ? 'warn' : 'good'),
    metric('文本差异', String(item.text || 0), item.text ? 'warn' : 'good'),
    metric('结构差异', (item.onlyReference || 0) + '/' + (item.onlyAdapted || 0),
      (item.onlyReference || item.onlyAdapted) ? 'warn' : 'good'),
    item.typora ? metric('v2 paint', pct(item.typora.paint), item.typora.paint > 0.02 ? 'warn' : 'good') : '',
    item.typora ? metric('v2 矩形', (item.typora.rects || 0) + '/' + (item.typora.compared || 0),
      item.typora.rects ? 'warn' : 'good') : '',
    item.typora ? metric('v2 结构', (item.typora.onlyReference || 0) + '/' + (item.typora.onlyAdapted || 0),
      (item.typora.onlyReference || item.typora.onlyAdapted) ? 'warn' : 'good') : '',
    '</div>',
    '<table class="worst"><thead><tr><th>maxΔ</th><th>class</th><th>节点路径</th></tr></thead><tbody>'
      + worstRows + '</tbody></table>',
    sourceBlock ? '<details class="source"><summary>用例源码（一页一机制）</summary>' + sourceBlock + '</details>' : '',
  ].join('');
  for (const tab of detail.querySelectorAll('.tab')) {
    tab.addEventListener('click', () => { state.view = tab.dataset.view; renderDetail(); });
  }
}

function renderCompare(item) {
  const columns = [
    { key: 'reference', label: '原版' },
    { key: 'adapted', label: '适配版 v1' },
    { key: 'typora', label: '适配版 v2' }
  ].filter((column) => (item.images || {})[column.key]);
  if (!columns.length) return '<p class="hint">还没有可并排的截图。</p>';
  return '<div class="compare">' + columns.map((column) =>
    '<figure><figcaption>' + column.label + ' · ' + item.id + '</figcaption>'
      + '<img alt="' + item.id + ' ' + column.label + '" src="' + item.images[column.key] + '"></figure>'
  ).join('') + '</div>';
}

function escapeHtml(text) {
  return String(text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}

function select(id) {
  state.id = id;
  if (location.hash !== '#case=' + id) history.replaceState(null, '', '#case=' + id);
  renderList();
  renderDetail();
}

function fromHash() {
  const match = /^#case=([\w-]+)$/.exec(location.hash || '');
  const id = match ? match[1] : null;
  if (id && state.data.cases.some((entry) => entry.id === id)) return id;
  const firstFail = state.data.cases.find((entry) => !entry.pass);
  return (firstFail || state.data.cases[0] || {}).id || null;
}

window.addEventListener('hashchange', () => {
  if (!state.data) return;
  const id = fromHash();
  if (id && id !== state.id) select(id);
});

window.addEventListener('keydown', (event) => {
  if (!state.data || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
  const ids = state.data.cases.map((entry) => entry.id);
  const index = ids.indexOf(state.id);
  const next = event.key === 'ArrowLeft' ? index - 1 : index + 1;
  if (next >= 0 && next < ids.length) { event.preventDefault(); select(ids[next]); }
});

async function boot() {
  try {
    const response = await fetch('data/report.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    state.data = await response.json();
  } catch (error) {
    el('empty').textContent = '还没有判定数据：在 switch 仓库里跑 `node tools/conformance.mjs`，'
      + '再到本仓库跑 `npm run refresh` 生成 data/。（' + error.message + '）';
    return;
  }
  el('empty')?.remove();
  state.id = fromHash();
  renderMeta();
  renderList();
  renderDetail();
}

boot();

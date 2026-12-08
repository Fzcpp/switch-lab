# switch-lab · 机制判定实验室

判定集看板：每个用例只考一个 CSS / DOM 机制。**指标是 typora 引擎（适配版 v2）**：
v2 出图与 Chrome 原版比 paint / 连通块 / 墨迹，运行时布局与 Chrome 的盒逐节点对拍；
switch 适配层（v1）只作参考列，不参与判定。


页面本身不跑判定——判定要在 Node 里用 Playwright 跑。这里负责：把结论收进来、
让它可翻阅、可深链、可贴给别人看。

## 刷新数据

```powershell
# 一条命令：跑 typora 判定集（v2）+ 收集结论与截图
cd games/switch-lab; $env:CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe'
npm run refresh

# 只重收现有结论（例如刚在 typora 里单独跑过）
npm run refresh --collect-only

# 顺带重跑 v1（只作参考列）
npm run refresh --with-v1
```

`npm run refresh` 内部调用 `../../typora/tools/conformance-typora.mjs`，产物落在
`switch/verify-output/conformance-typora/`（report.json + 每例 adapted/diff 图）；
v1 的结论与图从 `switch/verify-output/conformance/` 取，缺了就不显示参考列。

判据（v2）：paint ≤0.5%、最大连通块 ≤16px、墨迹剖面位移 ≤0.5px，且盒/文本/结构零差异。

## 构建

```bash
npm run build   # 页面 + data/ → site/
```

总站部署时由 `scripts/build-site.mjs` 调用，缺少 `data/report.json` 会直接失败，
所以刷新过的数据要一起提交。

## 约定

- 全中文界面，与总站一致的深色街机风。
- 一个用例 = 一个机制 = 一个目录（`switch/conformance/cases/<id>/`），不要在一个用例里混多个机制。
- 白名单里的已知残差在页面上照常显示，不做美化。

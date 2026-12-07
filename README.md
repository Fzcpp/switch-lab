# switch-lab · 机制判定实验室

switch 适配层的判定集看板：每个用例只考一个 CSS / DOM 机制，同一页面分别由
**原版浏览器**、**switch 适配层 v1** 与 **typora 引擎 v2** 渲染，并排给出参考、两路适配、差异图与四类结论
（paint 像素差、glyph 整帧差、矩形偏差、文本与结构差异）。

页面本身不跑判定——判定要在 Node 里用 Playwright 跑。这里负责：把结论收进来、
让它可翻阅、可深链、可贴给别人看。

## 刷新数据

```powershell
# 1) 在 switch 仓库跑判定集（会自己起静态服务器）
cd ../../switch; $env:CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe'
node tools/conformance.mjs --tolerance 3

# 1b) 跑 typora 通道（独立目录，不覆盖 v1）
node tools/conformance.mjs --engine=typora --tolerance 3

# 2) 回到本仓库收集结论与截图
cd ../lowpoly-game/games/switch-lab; npm run refresh
```

`npm run refresh` 也可以直接跑：它会调用 `../switch/tools/conformance.mjs`，
把 `verify-output/conformance/` 的结论、截图与用例源码收进 `data/`。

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

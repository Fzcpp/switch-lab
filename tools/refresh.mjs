/**
 * 刷新判定数据：跑**typora（v2）**的判定集，把结论与截图收进 data/。
 *
 *   node tools/refresh.mjs                # 跑 typora 的判定集（v2 是唯一指标），再收集
 *   node tools/refresh.mjs --collect-only # 只收现有结论（不重跑）
 *   node tools/refresh.mjs --with-v1      # 顺带重跑 v1（只作参考列，不参与判定）
 *
 * 数据主源：switch/verify-output/conformance-typora/report.json（typora/tools/conformance-typora.mjs 产出）。
 * 参考源：switch/verify-output/conformance/report.json（v1，可选）。
 * 需要在同级目录有 switch 与 typora 两个仓库并装好依赖，浏览器优先用 CHROME。
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const switchDir = path.resolve(process.env.SWITCH_DIR || path.join(root, "..", "..", "switch"));
const typoraDir = path.resolve(process.env.TYPORA_DIR || path.join(root, "..", "..", "typora"));

const passthrough = process.argv.slice(2);
const collectOnly = passthrough.includes("--collect-only");
const withV1 = passthrough.includes("--with-v1");
const extra = passthrough.filter((value) => value !== "--collect-only" && value !== "--with-v1");

const run = (script, cwd, label) => {
  if (!existsSync(script)) {
    console.error("[switch-lab] 找不到 " + label + "：" + script);
    process.exit(2);
  }
  console.log("[switch-lab] " + label + ": node " + path.relative(root, script) + " " + extra.join(" "));
  const result = spawnSync(process.execPath, [script, ...extra], { cwd, stdio: "inherit" });
  if (result.status !== 0) {
    // 有用例没过时退出码非 0，但结论仍然值得收进来（实验室就是看这些的）。
    console.warn("[switch-lab] " + label + " 退出码 " + result.status + "，继续收集现有结论");
  }
};

if (!collectOnly) {
  // v2 是唯一指标：默认只跑 typora 的判定集。
  run(path.join(typoraDir, "tools", "conformance-typora.mjs"), typoraDir, "typora 判定集（v2）");
  if (withV1) run(path.join(switchDir, "tools", "conformance.mjs"), switchDir, "switch 判定集（v1 参考）");
}

const v2Dir = path.join(switchDir, "verify-output", "conformance-typora");
const v2Path = path.join(v2Dir, "report.json");
if (!existsSync(v2Path)) {
  console.error("[switch-lab] 没有 v2 结论：" + v2Path + "；先跑 node tools/refresh.mjs（不 collect-only）");
  process.exit(1);
}
const v2 = JSON.parse(readFileSync(v2Path, "utf8"));

// v1 只作参考列：有就并进去，没有留空。
const v1Path = path.join(switchDir, "verify-output", "conformance", "report.json");
const v1 = existsSync(v1Path) ? JSON.parse(readFileSync(v1Path, "utf8")) : null;
const v1ById = new Map(((v1 && v1.cases) || []).map((row) => [row.id, row]));
const v1Dir = path.join(switchDir, "verify-output", "conformance");

const caseDir = path.join(switchDir, "conformance", "cases");
const caseCount = existsSync(caseDir)
  ? readdirSync(caseDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_") && !entry.name.startsWith(".")).length
  : 0;
const collected = (v2.cases || []).length;
if (caseCount && collected < caseCount && !passthrough.includes("--partial")) {
  console.error("[switch-lab] 判定集只有 " + collected + "/" + caseCount + " 例的结论；先跑完整判定集，或用 --partial 明确只收这一部分。");
  process.exit(1);
}

const SOURCES = { html: "index.html", css: "style.css", js: "case.js" };
const dataDir = path.join(root, "data");
rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

const copyImage = (from, toFile, caseId) => {
  if (!existsSync(from)) return null;
  mkdirSync(path.join(dataDir, caseId), { recursive: true });
  cpSync(from, path.join(dataDir, caseId, toFile));
  return "data/" + caseId + "/" + toFile;
};

const cases = [];
for (const row of v2.cases || []) {
  const id = row.id;
  const images = {};
  // v2 是主列：原版参考图、v2 出图、v2 差异。
  const reference = copyImage(path.join(v1Dir, id, "reference.png"), "reference.png", id);
  if (reference) images.reference = reference;
  const typora = copyImage(path.join(v2Dir, id, "adapted.png"), "typora.png", id);
  if (typora) images.typora = typora;
  const typoraDiff = copyImage(path.join(v2Dir, id, "diff.png"), "typora-diff.png", id);
  if (typoraDiff) images.typoraDiff = typoraDiff;
  // v1 参考列（可选）。
  const adapted = copyImage(path.join(v1Dir, id, "adapted.png"), "adapted.png", id);
  if (adapted) images.adapted = adapted;
  const diff = copyImage(path.join(v1Dir, id, "diff.png"), "diff.png", id);
  if (diff) images.diff = diff;
  const diffNoText = copyImage(path.join(v1Dir, id, "diff-notext.png"), "diff-notext.png", id);
  if (diffNoText) images.diffNoText = diffNoText;

  const source = {};
  for (const [key, file] of Object.entries(SOURCES)) {
    const from = path.join(caseDir, id, file);
    if (existsSync(from)) source[key] = readFileSync(from, "utf8");
  }
  const v1Row = v1ById.get(id);
  cases.push({
    id,
    number: row.number == null ? (v1Row ? v1Row.number : null) : row.number,
    pass: row.pass === true,
    reason: row.reason || null,
    paint: row.paint,
    blob: row.blob,
    ink: row.ink == null ? null : row.ink,
    rects: row.rects,
    compared: row.compared,
    maxDelta: row.maxDelta,
    text: row.text,
    onlyReference: row.onlyReference,
    onlyAdapted: row.onlyAdapted,
    images,
    source,
    ...(v1Row ? { v1: { pass: v1Row.pass === true, paint: v1Row.pixels, known: Boolean(v1Row.known) } } : {})
  });
}

const passed = cases.filter((item) => item.pass).length;
const v1Passed = v1 ? (v1.cases || []).filter((row) => row.pass === true).length : null;
const payload = {
  updatedAt: new Date().toISOString(),
  engine: "typora",
  viewport: v2.viewport,
  gate: v2.gate || null,
  passed,
  total: cases.length,
  v1: v1Passed == null ? null : { passed: v1Passed, total: (v1.cases || []).length },
  cases
};
writeFileSync(path.join(dataDir, "report.json"), JSON.stringify(payload, null, 2) + "\n");
console.log("[switch-lab] v2 收进 " + cases.length + " 个用例（通过 " + passed + "/" + cases.length + "） → data/");

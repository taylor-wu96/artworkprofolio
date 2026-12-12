#!/usr/bin/env node
// 設計契約的可執行化（ROADMAP-v2 · E2 → ROADMAP-v8 · S1 擴充）。
//
// ── 一、結構鐵律（ERROR，立即擋）──────────────────────────────────────────
//   ① .astro 的 <style> 必須整段包在 `@layer components { … }` 或 `@layer pages { … }`。
//      層外樣式贏過所有層、與權重無關——這正是 v7 以前「一改就壞」的主因。
//   ② global.css 只准放 @layer 宣告與 @import；其他 CSS 檔的規則必須都在 @layer 之內。
//   ③ 綠色字面值（DESIGN §4.1，沿用 v2）：綠只經 var(--accent)/--life*。
//
// ── 二、棘輪（ratchet，只准降、不准升）──────────────────────────────────
//   v8「框不演戲」的家法：無圓角、無陰影、無漸層、無裸色號、不穿透子元件、
//   介面動態 ≤100ms。舊碼違規太多，不能一次清零——所以每個檔案的違規數凍結在
//   tools/design-ratchet.json，**超過即 ERROR**；低於則提示可收緊。
//   legacy CSS 總行數同理：只准刪，不准加。
//
//   收緊棘輪（清掉違規後）：npm run lint:design -- --tighten
//
// ── 三、觀看的文法盤點（main 線 v8-grammar～v10，只統計不擋）：-- --grammar 逐行列出。
//   （只會把上限往下調；要放寬必須手改 JSON 並在 commit 說明理由。）
//
// 3D／shader 作品的顏色是作品內部的事，不掃 .js/.ts/.tsx。

import { readFileSync, writeFileSync, existsSync, globSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const RATCHET_FILE = join(ROOT, 'tools/design-ratchet.json');
const TIGHTEN = process.argv.includes('--tighten');

const GREEN_HEX = /#(4f5e44|93a47f|9fb487|6f8a5a|6b8a5a)\b/i;
const GRID_TRACK = /grid-template(-columns|-rows)?\s*:/;

// 棘輪規則：在「去註解」後的 CSS 文字上計數。
const RULES = {
  radius: { re: /border-radius\s*:\s*(?!0(px)?\s*[;}!]|var\(--radius\))[^;}]+/g, msg: '圓角（v8：全部 0）' },
  shadow: { re: /(box-shadow|text-shadow)\s*:\s*(?!none\b)[^;}]+|drop-shadow\(/g, msg: '陰影（v8：無）' },
  gradient: { re: /(linear|radial|conic)-gradient\(/g, msg: '漸層（v8：只屬於作品）' },
  hex: { re: /#[0-9a-fA-F]{3,8}\b/g, msg: '裸色號（應走 token）', skipTokens: true },
  global: { re: /:global\(/g, msg: ':global() 穿透子元件', astroOnly: true },
  slowMotion: { re: null, msg: '介面動態 >100ms（v8：瞬時）' },
};

// transition/animation 宣告中，任何 >100ms 的時長或 --dur* token 都算一次。
function countSlowMotion(css) {
  let n = 0;
  for (const m of css.matchAll(/(?:^|[;{\s])(transition|animation)(-duration)?\s*:\s*([^;}]+)/g)) {
    const val = m[3];
    if (/var\(--(dur|pulse)/.test(val)) { n++; continue; }
    for (const t of val.matchAll(/(\d*\.?\d+)(ms|s)\b/g)) {
      const ms = t[2] === 's' ? parseFloat(t[1]) * 1000 : parseFloat(t[1]);
      if (ms > 100) { n++; break; }
    }
  }
  return n;
}

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');

const cssFiles = globSync('src/styles/**/*.css', { cwd: ROOT }).sort();
const astroFiles = globSync('src/**/*.astro', { cwd: ROOT }).sort();

let errors = 0;
let warns = 0;
const log = (lvl, file, line, msg) => {
  console.log(`${lvl === 'ERROR' ? 'ERROR' : 'warn '}  ${file}${line ? ':' + line : ''}  ${msg}`);
  lvl === 'ERROR' ? errors++ : warns++;
};

const counts = {}; // file → { rule: n }
let legacyLines = 0;
let systemLines = 0;
let astroStyleLines = 0;

function tally(file, css, { isTokens = false, isAstro = false } = {}) {
  const c = {};
  for (const [k, r] of Object.entries(RULES)) {
    if (r.skipTokens && isTokens) continue;
    if (r.astroOnly && !isAstro) continue;
    const n = k === 'slowMotion' ? countSlowMotion(css) : (css.match(r.re) || []).length;
    if (n) c[k] = n;
  }
  if (Object.keys(c).length) counts[file] = c;
}

// 檢查「整段 CSS 都在 @layer 區塊內」：深度 0 只准出現 @layer 區塊、@layer 宣告、@import。
function unlayeredAtTop(css) {
  const s = stripComments(css);
  let depth = 0;
  let i = 0;
  let top = '';
  const bad = [];
  while (i < s.length) {
    const ch = s[i];
    if (depth === 0) {
      if (ch === '{') {
        if (!/^\s*@layer\b/.test(top)) bad.push(top.trim().slice(0, 60));
        top = '';
        depth++;
      } else if (ch === ';') {
        if (!/^\s*@(layer|import)\b/.test(top)) bad.push(top.trim().slice(0, 60));
        top = '';
      } else top += ch;
    } else if (ch === '{') depth++;
    else if (ch === '}') depth--;
    i++;
  }
  if (top.trim()) bad.push(top.trim().slice(0, 60));
  return bad;
}

// ---- CSS 檔 ----
for (const file of cssFiles) {
  const raw = readFileSync(join(ROOT, file), 'utf8');
  const css = stripComments(raw);
  const isTokens = file.endsWith('tokens.css');
  const isLegacy = file === 'src/styles/legacy.css' || file.startsWith('src/styles/layers/');
  const n = raw.split('\n').length;
  if (isLegacy) legacyLines += n;
  else if (file !== 'src/styles/global.css') systemLines += n;

  if (file === 'src/styles/global.css') {
    for (const b of unlayeredAtTop(raw)) log('ERROR', file, 0, `入口檔只准 @layer 宣告與 @import：${b}`);
  } else if (!isLegacy) {
    for (const b of unlayeredAtTop(raw)) log('ERROR', file, 0, `規則在 @layer 之外（會贏過所有層）：${b}`);
  }

  raw.split('\n').forEach((ln, i) => {
    if (GREEN_HEX.test(ln) && !isTokens && !/^\s*(\/\*|\*)/.test(ln)) {
      log('ERROR', file, i + 1, `綠色字面值——改走 var(--accent)/--life*：${ln.trim()}`);
    }
  });
  tally(file, css, { isTokens });
}

// ---- .astro <style> ----
for (const file of astroFiles) {
  const src = readFileSync(join(ROOT, file), 'utf8');
  const blocks = [...src.matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/g)];
  let all = '';
  for (const b of blocks) {
    const attrs = b[1];
    const body = b[2];
    // 唯一例外：Base.astro 注入的 @font-face（src/lib/fonts.mjs）。它不是樣式規則，不參與層的勝負。
    if (/set:html=\{fontFaceCss\}/.test(attrs) && !body.trim()) continue;
    const line = src.slice(0, b.index).split('\n').length;
    astroStyleLines += body.split('\n').length;
    if (/is:global/.test(attrs)) log('ERROR', file, line, '<style is:global> 禁用——全域樣式寫進 src/styles 的層裡');
    const bad = unlayeredAtTop(body);
    const s = stripComments(body).trim();
    if (bad.length || !/^@layer\s+(components|pages)\s*\{/.test(s)) {
      log('ERROR', file, line, '<style> 必須整段包在 @layer components { … } 或 @layer pages { … }');
    }
    body.split('\n').forEach((ln, i) => {
      if (GREEN_HEX.test(ln)) log('ERROR', file, line + i, `綠色字面值——改走 var(--accent)：${ln.trim()}`);
      if (GRID_TRACK.test(ln)) log('WARN', file, line + i, `頁級 grid 軌道——VT 換頁恐塌（E6），宜用 minmax 或下沉元件層`);
    });
    all += stripComments(body) + '\n';
  }
  // /lab/ 是給創作者比較用的內部頁（不在站上導覽、noindex），不屬於作品的設計系統：
  // 結構鐵律照守，棘輪不計。
  if (all && !file.startsWith('src/pages/lab/')) tally(file, all, { isAstro: true });
}

// ---- 棘輪比對 ----
const firstRun = !existsSync(RATCHET_FILE);
const ratchet = firstRun ? null : JSON.parse(readFileSync(RATCHET_FILE, 'utf8'));
let slack = 0;

if (ratchet) {
  if (legacyLines > ratchet.legacyLines) {
    log('ERROR', 'src/styles/legacy', 0, `legacy CSS 變多了（${ratchet.legacyLines} → ${legacyLines} 行）——legacy 只准刪不准加`);
  } else if (legacyLines < ratchet.legacyLines) slack++;

  for (const [file, c] of Object.entries(counts)) {
    const cap = ratchet.files[file] ?? {};
    for (const [k, n] of Object.entries(c)) {
      const max = cap[k] ?? 0;
      if (n > max) log('ERROR', file, 0, `${RULES[k].msg}：${n} 處，棘輪上限 ${max}——只准減不准增`);
    }
  }
  for (const [file, cap] of Object.entries(ratchet.files)) {
    for (const [k, max] of Object.entries(cap)) if ((counts[file]?.[k] ?? 0) < max) slack++;
  }
}

if (firstRun || TIGHTEN) {
  const next = { legacyLines: ratchet ? Math.min(legacyLines, ratchet.legacyLines) : legacyLines, files: {} };
  for (const [file, c] of Object.entries(counts)) {
    const cap = ratchet?.files[file];
    const entry = {};
    for (const [k, n] of Object.entries(c)) {
      const v = ratchet ? Math.min(n, cap?.[k] ?? 0) : n;
      if (v) entry[k] = v;
    }
    if (Object.keys(entry).length) next.files[file] = entry;
  }
  writeFileSync(RATCHET_FILE, JSON.stringify(next, null, 2) + '\n');
  console.log(`棘輪已${firstRun ? '建立' : '收緊'}：tools/design-ratchet.json`);
}

// ── 三、觀看的文法盤點（ROADMAP-v8-grammar P0／v9 三把尺／v10 一縫一主，WARN only）──
// 來自 main 線（2026-07）：裸字級、vh 垂直間距、裸行距／字距／字重、縱向裸 rem。
// 只統計、不擋（不影響 exit code）。要逐行看：npm run lint:design -- --grammar
const GRAMMAR = {
  字級: /font-size\s*:\s*(?![^;{]*var\()[^;{]*\b\d*\.?\d+(rem|px)\b/,
  垂直vh: /(?:^|[^-\w])(margin|padding)(-top|-bottom|-block(?:-start|-end)?)?\s*:[^;{]*\d(\.\d+)?vh\b/,
  行距: /line-height\s*:\s*(?!var\()(?!0[;\s])(?!1[;\s])[\d.]+\s*;/,
  字距: /letter-spacing\s*:\s*(?!var\()(?!normal)[-\d.]+em\s*;/,
  字重: /font-weight\s*:\s*[1-9]00\s*;/,
};
const VERT_SPACE_PROP =
  /(?:^|[^-\w])(margin-top|margin-bottom|margin-block(?:-start|-end)?|padding-top|padding-bottom|padding-block(?:-start|-end)?|row-gap)\s*:([^;{]*)/;
const bareRemVertical = (ln) => {
  const m = ln.match(VERT_SPACE_PROP);
  if (!m) return false;
  return [...m[2].matchAll(/(\d*\.?\d+)rem/g)].some((x) => parseFloat(x[1]) > 0.25);
};
const SHOW_GRAMMAR = process.argv.includes('--grammar');
const grammar = { 字級: 0, 垂直vh: 0, 行距: 0, 字距: 0, 字重: 0, 縱向rem: 0 };
function grammarScan(file, text, offset = 0) {
  if (file.endsWith('tokens.css')) return;
  text.split('\n').forEach((ln, i) => {
    const t = ln.trimStart();
    if (t.startsWith('/*') || t.startsWith('*')) return;
    const hit = (k) => {
      grammar[k]++;
      if (SHOW_GRAMMAR) console.log(`gram   ${file}:${offset + i + 1}  ${k}：${ln.trim()}`);
    };
    for (const [k, re] of Object.entries(GRAMMAR)) if (re.test(ln)) hit(k);
    if (bareRemVertical(ln)) hit('縱向rem');
  });
}
for (const file of cssFiles) grammarScan(file, readFileSync(join(ROOT, file), 'utf8'));
for (const file of astroFiles) {
  const src = readFileSync(join(ROOT, file), 'utf8');
  for (const b of src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    grammarScan(file, b[1], src.slice(0, b.index).split('\n').length);
  }
}
console.log(
  `觀看的文法（WARN 盤點）：${Object.entries(grammar).map(([k, v]) => `${k} ${v}`).join('、')}`
);

const total = Object.values(counts).reduce((a, c) => a + Object.values(c).reduce((x, y) => x + y, 0), 0);
console.log(
  `\n進度  legacy CSS ${legacyLines} 行 ＋ 元件/頁面 <style> ${astroStyleLines} 行 ｜ 新系統 ${systemLines} 行 ｜ 棘輪違規總數 ${total}`,
);
console.log(`設計契約：${errors} error、${warns} warn（${cssFiles.length} CSS ＋ ${astroFiles.length} .astro）`);
if (slack && !TIGHTEN) console.log('↓ 有檔案已低於棘輪上限——跑 `npm run lint:design -- --tighten` 鎖住成果。');
if (errors > 0) process.exit(1);
console.log('✓ 契約成立。');

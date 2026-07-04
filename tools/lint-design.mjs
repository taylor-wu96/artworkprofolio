#!/usr/bin/env node
// 設計契約的可執行化（ROADMAP-v2 · E2）。
// 把 DESIGN.md 從散文升為機器守則。只守三件 DESIGN 真正在乎的事：
//
//   ERROR（會擋）— 綠的稀缺與一致（DESIGN §4.1 唯一最神聖的約束）：
//     CSS／.astro 裡的地衣綠一律走 --accent/--life*，不准出現綠色字面值。
//     綠用多了、各處色號不一，「綠＝稀缺的生命訊號」這句話就死了。
//
//   WARN（不擋，盤點維護債）—
//     ① tokens.css 以外的裸色號（應走語意 token；DESIGN §8.2）。
//     ② 頁級 .astro <style> 內的 grid 軌道宣告（VT 塌陷風險，DESIGN §14／E6）。
//
// 3D（Three.js）的綠（Hero3D 那一粒活光、綠霧）是另一種介質、無法吃 CSS 變數，
// 故綠規則只掃 CSS 與 .astro，刻意不掃 .js/.ts/.tsx。

import { readFileSync } from 'node:fs';
import { globSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

// 地衣綠色號（亮/暗底兩版 ＋ 3D 用的近似綠）。出現在 CSS/.astro＝違規。
const GREEN_HEX = /#(4f5e44|93a47f|9fb487|6f8a5a|6b8a5a)\b/i;
const ANY_HEX = /#[0-9a-fA-F]{3,8}\b/g;
const GRID_TRACK = /grid-template(-columns|-rows)?\s*:/;

// ---- 觀看的文法（ROADMAP-v8 P0・DESIGN §十一）——先 WARN 盤點，P2 逐頁遷移 ----
// L5 字級消失：font-size 出現裸 rem/px 字面值（未走 var(--…) token）＝第六檔候選。
// em 刻意不掃（相對尺寸如 sidenote 的 0.62em 屬合法比例關係）。
const FONT_SIZE_BARE = /font-size\s*:\s*(?![^;{]*var\()[^;{]*\b\d*\.?\d+(rem|px)\b/;
// L4 留白語意：垂直間距（margin/padding 的縱向屬性）出現 vh 裸值＝手寫節奏，
// 應收斂到 --rhythm-a/b/c 三檔。橫向（-inline/-left/-right）不掃；scroll-margin 不掃。
const VERT_SPACE_VH =
  /(?:^|[^-\w])(margin|padding)(-top|-bottom|-block(?:-start|-end)?)?\s*:[^;{]*\d(\.\d+)?vh\b/;
// L11 三把尺（v9）：行距/字距/字重的裸值＝尺外之值。
// line-height 例外：0 與 1（功能性歸零，如 sidenote mark／mono 大編號）。
const LEADING_BARE = /line-height\s*:\s*(?!var\()(?!0[;\s])(?!1[;\s])[\d.]+\s*;/;
const TRACKING_BARE = /letter-spacing\s*:\s*(?!var\()(?!normal)[-\d.]+em\s*;/;
const WEIGHT_BARE = /font-weight\s*:\s*[1-9]00\s*;/;
// L12 一縫一主（v10）：縱向間距的裸 rem 值＝尺外之縫。只掃明確縱向屬性
// （shorthand 的縱橫混寫不掃，避免誤傷橫向值）；光學微調 ≤0.25rem 豁免（L4）。
const VERT_SPACE_PROP =
  /(?:^|[^-\w])(margin-top|margin-bottom|margin-block(?:-start|-end)?|padding-top|padding-bottom|padding-block(?:-start|-end)?|row-gap)\s*:([^;{]*)/;
function bareRemVertical(ln) {
  const m = ln.match(VERT_SPACE_PROP);
  if (!m) return false;
  const rems = [...m[2].matchAll(/(\d*\.?\d+)rem/g)].map((x) => parseFloat(x[1]));
  return rems.some((v) => v > 0.25);
}

function listFiles(patterns) {
  const out = [];
  for (const p of patterns) {
    try {
      for (const f of globSync(p, { cwd: ROOT })) out.push(f);
    } catch {}
  }
  return out;
}

const cssFiles = listFiles(['src/styles/**/*.css']);
const astroFiles = listFiles(['src/**/*.astro']);

let errors = 0;
let warns = 0;
const log = (lvl, file, line, msg) => {
  const tag = lvl === 'ERROR' ? 'ERROR' : 'warn ';
  console.log(`${tag}  ${file}:${line}  ${msg}`);
};

// ---- CSS layer 檔 ----
for (const file of cssFiles) {
  const isTokens = file.endsWith('tokens.css');
  const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
  lines.forEach((ln, i) => {
    if (ln.trimStart().startsWith('/*') || ln.trimStart().startsWith('*')) return;
    if (GREEN_HEX.test(ln) && !isTokens) {
      log('ERROR', file, i + 1, `綠色字面值——改走 var(--accent)/--life*（DESIGN §4.1）：${ln.trim()}`);
      errors++;
    }
    if (!isTokens) {
      const hits = ln.match(ANY_HEX);
      if (hits && !GREEN_HEX.test(ln)) {
        log('WARN', file, i + 1, `裸色號 ${hits.join(' ')}——宜走語意 token（DESIGN §8.2）`);
        warns++;
      }
      if (FONT_SIZE_BARE.test(ln)) {
        log('WARN', file, i + 1, `裸字級——應走五角色 token（L5・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (VERT_SPACE_VH.test(ln)) {
        log('WARN', file, i + 1, `垂直間距手寫 vh——應走 --rhythm-a/b/c（L4・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (LEADING_BARE.test(ln)) {
        log('WARN', file, i + 1, `裸行距——應走行距尺（L11・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (TRACKING_BARE.test(ln)) {
        log('WARN', file, i + 1, `裸字距——應走字距尺（L11・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (WEIGHT_BARE.test(ln)) {
        log('WARN', file, i + 1, `裸字重——應走字重梯（L11・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (bareRemVertical(ln)) {
        log('WARN', file, i + 1, `縱向間距裸 rem——縫應走 rhythm 尺（L4/L12・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
    }
  });
}

// ---- .astro：抓 <style> 區塊內的綠＋grid 軌道 ----
for (const file of astroFiles) {
  const src = readFileSync(join(ROOT, file), 'utf8');
  const lines = src.split('\n');
  let inStyle = false;
  lines.forEach((ln, i) => {
    if (/<style\b/.test(ln)) inStyle = true;
    if (inStyle) {
      if (GREEN_HEX.test(ln)) {
        log('ERROR', file, i + 1, `頁級樣式出現綠色字面值——改走 var(--accent)（DESIGN §4.1）：${ln.trim()}`);
        errors++;
      }
      if (GRID_TRACK.test(ln)) {
        log('WARN', file, i + 1, `頁級 <style> 定義 grid 軌道——VT 換頁恐塌，宜下沉全域層（E6）：${ln.trim()}`);
        warns++;
      }
      if (FONT_SIZE_BARE.test(ln)) {
        log('WARN', file, i + 1, `裸字級——應走五角色 token（L5・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (VERT_SPACE_VH.test(ln)) {
        log('WARN', file, i + 1, `垂直間距手寫 vh——應走 --rhythm-a/b/c（L4・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (LEADING_BARE.test(ln)) {
        log('WARN', file, i + 1, `裸行距——應走行距尺（L11・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (TRACKING_BARE.test(ln)) {
        log('WARN', file, i + 1, `裸字距——應走字距尺（L11・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (WEIGHT_BARE.test(ln)) {
        log('WARN', file, i + 1, `裸字重——應走字重梯（L11・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
      if (bareRemVertical(ln)) {
        log('WARN', file, i + 1, `縱向間距裸 rem——縫應走 rhythm 尺（L4/L12・DESIGN §十一）：${ln.trim()}`);
        warns++;
      }
    }
    if (/<\/style>/.test(ln)) inStyle = false;
  });
}

console.log(`\n設計契約：${errors} error、${warns} warn（${cssFiles.length} CSS ＋ ${astroFiles.length} .astro）`);
if (errors > 0) {
  console.log('✘ 綠的稀缺被破壞——這是 DESIGN 唯一不可退讓的約束。');
  process.exit(1);
}
console.log('✓ 綠仍稀缺而一致。warn 為維護債，擇期清理。');

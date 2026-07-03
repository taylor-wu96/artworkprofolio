import { test, expect } from '@playwright/test';
import { settle } from './_helpers';

/**
 * 觀看的文法（DESIGN §十一・ROADMAP-v8 P4）——把法律固化成迴歸測試。
 * 美＝可量測的關係：這裡量的是 DOM 幾何，不是像素。任何人（或 agent）改動版面，
 * 違反 L1/L2/L3/L5/L9 會在此被機器擋下，不需要審美判斷。
 * 斷言容差 1–2px＝次像素/捨入；比例禁區 (1.0,1.6) 見 L2。
 */

test('影像集索引：兩階層文法（L1/L2/L3/L9）', async ({ page }) => {
  await page.goto('/gallery');
  await settle(page);

  const g = await page.evaluate(() => {
    const flow = document.querySelector('.gallery-flow');
    if (!flow) return null;
    const fr = flow.getBoundingClientRect();
    const hero = document.querySelector('.gallery-row--hero .plate');
    const hr = hero ? hero.getBoundingClientRect() : null;
    const heroImg = hero?.querySelector('img');
    const cells = [...document.querySelectorAll('.gallery-grid .gallery-cell__frame')].map(
      (f) => {
        const r = f.getBoundingClientRect();
        return { w: r.width, h: r.height, left: r.left, top: r.top };
      }
    );
    return {
      vw: window.innerWidth,
      flowLeft: fr.left,
      flowRight: fr.right,
      hero: hr ? { w: hr.width, h: hr.height, left: hr.left, right: hr.right } : null,
      heroNaturalAR:
        heroImg && heroImg.naturalWidth ? heroImg.naturalWidth / heroImg.naturalHeight : null,
      cells,
    };
  });

  expect(g, 'gallery-flow 應存在').not.toBeNull();
  if (!g || !g.hero || g.cells.length === 0) return; // 資料集空＝優雅休眠，不擋

  if (g.vw >= 720) {
    // L3′：敬畏置中（左右留白相等）。
    const centerDiff = Math.abs(g.hero.left - g.flowLeft - (g.flowRight - g.hero.right));
    expect(centerDiff, 'L3：hero 左右留白差').toBeLessThanOrEqual(2);

    // L2 推論：全頁恰兩種影像渲染尺寸（敬畏一檔＋流一檔）。
    const sizes = new Set([
      `${Math.round(g.hero.w)}x${Math.round(g.hero.h)}`,
      ...g.cells.map((c) => `${Math.round(c.w)}x${Math.round(c.h)}`),
    ]);
    expect(sizes.size, 'L2：影像渲染尺寸恰兩種').toBe(2);

    // L1：流格均一（同寬同高，誤差 ≤1px）。
    for (const c of g.cells) {
      expect(Math.abs(c.w - g.cells[0].w), 'L1：格寬一致').toBeLessThanOrEqual(1);
      expect(Math.abs(c.h - g.cells[0].h), 'L1：格高一致').toBeLessThanOrEqual(1);
    }

    // L2：敬畏 vs 流的對比 ≥1.6（禁區 (1.0,1.6) 不得出現）。
    expect(g.hero.h / g.cells[0].h, 'L2：hero/格 高度對比').toBeGreaterThanOrEqual(1.6);

    // L9/L3：流由左至右——第一格貼流左緣；同列格頂對齊。
    expect(Math.abs(g.cells[0].left - g.flowLeft), 'L9：首格左錨').toBeLessThanOrEqual(2);
    if (g.cells.length >= 2) {
      expect(Math.abs(g.cells[0].top - g.cells[1].top), 'L1：同列頂線').toBeLessThanOrEqual(1);
    }

    // L7：敬畏不裁切（渲染比例＝原始比例）。
    if (g.heroNaturalAR) {
      expect(
        Math.abs(g.hero.w / g.hero.h - g.heroNaturalAR),
        'L7：hero 不裁切'
      ).toBeLessThanOrEqual(0.02);
    }
  } else {
    // mobile：單欄滿寬（L9 一種節奏到底）——每格與 hero 同貼流左緣。
    expect(Math.abs(g.hero.left - g.flowLeft), 'mobile：hero 滿寬左錨').toBeLessThanOrEqual(2);
    for (const c of g.cells) {
      expect(Math.abs(c.left - g.flowLeft), 'mobile：格滿寬左錨').toBeLessThanOrEqual(2);
    }
  }
});

test('一種黑＋三把尺（L10/L11）', async ({ page }) => {
  await page.goto('/gallery');
  await settle(page);
  const d = await page.evaluate(() => {
    const cs = getComputedStyle(document.documentElement);
    const negTracking: string[] = [];
    document.querySelectorAll('body *').forEach((el) => {
      if (!(el instanceof HTMLElement) || !el.offsetParent) return;
      const ls = getComputedStyle(el).letterSpacing;
      if (ls !== 'normal' && parseFloat(ls) < 0) negTracking.push(el.className || el.tagName);
    });
    return {
      htmlBg: getComputedStyle(document.documentElement).backgroundColor,
      galleryToken: cs.getPropertyValue('--gallery').trim(),
      inkToken: cs.getPropertyValue('--ink').trim(),
      negTracking: negTracking.slice(0, 5),
    };
  });
  // L10 一種黑：暗房表面＝唯一的黑 token；墨＝實色（無 alpha 位）。
  expect(d.galleryToken, 'L10：黑原色').toBe('#0c0c0b');
  expect(d.htmlBg, 'L10：暗房表面渲染').toBe('rgb(12, 12, 11)');
  expect(d.inkToken.length, 'L10：墨為 6 位實色（禁 alpha 原色）').toBeLessThanOrEqual(7);
  // L11 三把尺：CJK 禁負字距。
  expect(d.negTracking, 'L11：無負字距').toEqual([]);
});

test('字級消失：介面獨特字級 ≤6（L5）', async ({ page }) => {
  await page.goto('/gallery');
  await settle(page);
  const sizes = await page.evaluate(() => {
    const s = new Set<string>();
    document.querySelectorAll('body *').forEach((el) => {
      if (!(el instanceof HTMLElement)) return;
      if (!el.offsetParent && el.tagName !== 'HTML') return; // 隱藏元素不計
      if (el.closest('#projection')) return; // 放映儀器另計
      s.add(getComputedStyle(el).fontSize);
    });
    return [...s];
  });
  expect(sizes.length, `L5：影像集頁字級 ${sizes.join(', ')}`).toBeLessThanOrEqual(6);
});

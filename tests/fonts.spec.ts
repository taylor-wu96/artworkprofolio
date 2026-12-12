import { test, expect, type Page } from '@playwright/test';
import { settle } from './_helpers';

/**
 * 字體護欄：畫面上每個字都必須來自網站自架的字體，不能掉回訪客電腦裡的字體。
 * 在 Mac 上看不出來的問題（Windows 沒有蘋方、Helvetica，等寬中文會變細明體）靠這支抓：
 * 只要沒有任何字用到系統字體，各平台看到的就一樣。
 */
const ROUTES = [
  '/', '/gallery', '/series', '/themes', '/themes/light', '/writings', '/about', '/404',
  '/post/gaps-and-behind', '/post/Shueinandong', '/post/超現實主義', '/post/thoughts', '/post/empty-museum',
];

/** 回傳「系統字體 ← 文字」清單；空陣列＝全部走自架字體。 */
async function systemFontText(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const marked = await page.evaluate(() => {
    let n = 0;
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement!;
      if (!walk.currentNode.nodeValue!.trim() || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
      if (el.getClientRects().length && !el.dataset.fontProbe) el.dataset.fontProbe = String(n++);
    }
    return n;
  });
  expect(marked).toBeGreaterThan(0);
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-font-probe]' });
  const bad: string[] = [];
  for (const nodeId of nodeIds) {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    const system = fonts.filter((f) => !f.isCustomFont);
    if (!system.length) continue;
    const { outerHTML } = await cdp.send('DOM.getOuterHTML', { nodeId });
    bad.push(`${system.map((f) => f.familyName).join(', ')} ← ${outerHTML.replace(/<[^>]+>/g, '').trim().slice(0, 40)}`);
  }
  return bad;
}

for (const path of ROUTES) {
  test(`字體護欄：${path} 沒有字掉回系統字體`, async ({ page }) => {
    const external: string[] = [];
    page.on('request', (r) => /fonts\.(googleapis|gstatic)\.com/.test(r.url()) && external.push(r.url()));
    await page.goto(path);
    await settle(page);
    await page.evaluate(() => document.fonts.ready);
    expect(await systemFontText(page)).toEqual([]);
    expect(external).toEqual([]);
  });
}

test('字體護欄：站內換頁不重新載入字體', async ({ page }) => {
  await page.goto('/');
  await settle(page);
  const refetched: string[] = [];
  page.on('request', (r) => r.url().includes('/fonts/') && refetched.push(r.url()));
  // 換頁期間逐幀記錄已載入的字體數：掉下去＝閃了一次替身。
  const before = await page.evaluate(() => {
    const loaded = () => [...document.fonts].filter((f) => f.status === 'loaded').length;
    const w = window as any;
    w.__fontFrames = [];
    const tick = () => (w.__fontFrames.push(loaded()), requestAnimationFrame(tick));
    tick();
    return loaded();
  });
  expect(before).toBeGreaterThanOrEqual(3);
  await page.getByRole('navigation', { name: '主導覽' }).getByRole('link', { name: '散文' }).click();
  await page.waitForURL(/\/writings$/);
  await settle(page);
  expect(await page.evaluate(() => Math.min(...(window as any).__fontFrames))).toBe(before);
  expect(refetched).toEqual([]);
  expect(await systemFontText(page)).toEqual([]);
});

import { test, expect } from '@playwright/test';
import { settle } from './_helpers';

/**
 * 小誌閱讀器（Zine.astro）：書的開數與翻頁。
 * 寬螢幕：封面單獨在右 → 2–3 → 4–5…（跨頁影像得以接合）；窄螢幕一次一頁。
 */
const ZINE = '/post/gaps-and-behind';

test('小誌：開數、翻頁、跨頁接合', async ({ page }, info) => {
  await page.goto(ZINE);
  await settle(page);
  const zine = page.locator('[data-zine]');
  await expect(zine).toHaveClass(/is-reader/);
  const n = zine.locator('[data-zine-n]');
  const spread = info.project.name !== 'mobile';

  // 封面單獨一頁。
  await expect(n).toHaveText('01');
  await expect(zine.locator('.zine__page:not([hidden])')).toHaveCount(1);

  await zine.locator('.zine__bar [data-zine-next]').click();
  await expect(n).toHaveText(spread ? '02–03' : '02');
  await expect(page).toHaveURL(/#p2$/);

  if (spread) {
    // 跨頁：左右兩頁並排、等高、書溝無縫（左頁右緣＝右頁左緣）。
    const [l, r] = await zine.locator('.zine__page:not([hidden])').evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect().toJSON())
    );
    expect(Math.abs(l.right - r.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(l.height - r.height)).toBeLessThanOrEqual(1);
    // 封面在右、封底在左。
    await page.keyboard.press('ArrowLeft');
    await expect(n).toHaveText('01');
    await expect(zine.locator('.zine__page.is-right:not([hidden])')).toHaveCount(1);
  }

  // 錨點直達：#p15 在跨頁模式落在 14–15。
  await page.goto(`${ZINE}#p15`);
  await settle(page);
  await expect(page.locator('[data-zine-n]')).toHaveText(spread ? '14–15' : '15');
});

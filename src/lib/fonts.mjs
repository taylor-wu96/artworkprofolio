// 全站字體清單（自架）。Base.astro 用它產生 @font-face 與 preload；
// tools/subset-fonts.mjs 用它在建置時把中文字體裁到站上實際用到的字。
//
// 為什麼自架：Google Fonts 把中文切成上百片、各自到貨，同一句話會半句思源、半句系統字
// （Windows 沒有蘋方可頂，最明顯）。這裡每個字體只有一個可變字重檔，要換就整句一起換。

/** 字重：一個檔案涵蓋 400–600（tokens 的 --fw-regular / --fw-semibold）。 */
const WEIGHT = '400 600';

export const FONTS = [
  { family: 'Inter', file: 'inter-latin.woff2', preload: true },
  { family: 'JetBrains Mono', file: 'jetbrains-mono-latin.woff2' },
  { family: 'Noto Sans TC', file: 'noto-sans-tc.woff2', subset: true, preload: true },
  { family: 'Noto Serif TC', file: 'noto-serif-tc.woff2', subset: true, preload: true },
  // 思源繁中版沒收、由思源簡中版補的字（目前只有「水㓓洞」的㓓）。加字方法見 tools/fonts/README.md。
  { family: 'Noto Sans TC', file: 'noto-sans-tc-extra.woff2', range: 'U+34D3' },
  { family: 'Noto Serif TC', file: 'noto-serif-tc-extra.woff2', range: 'U+34D3' },
];

/** 建置後會被換成帶內容雜湊的檔名；dev 時由中介層直接送來源檔。 */
export const fontUrl = (file) => `/fonts/${file}`;

export const fontFaceCss = FONTS.map(
  ({ family, file, range }) =>
    `@font-face{font-family:'${family}';font-style:normal;font-weight:${WEIGHT};font-display:swap;` +
    `src:url(${fontUrl(file)}) format('woff2');${range ? `unicode-range:${range};` : ''}}`,
).join('\n');

export const preloadFonts = FONTS.filter((f) => f.preload).map((f) => fontUrl(f.file));

// Astro integration：建置完成後掃過 dist 的所有文字，把中文字體裁到「站上真的用到的字」，
// 以內容雜湊命名寫進 dist/fonts/，再把 HTML 裡的字體網址換過去。
// Sanity 發新文章 → 重新建置 → 新字自動進來，不必手動維護字表。
import { createHash } from 'node:crypto';
import { globSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fontverter from 'fontverter';
import subsetFont from 'subset-font';
import { FONTS, fontUrl } from '../src/lib/fonts.mjs';

const SOURCE = fileURLToPath(new URL('./fonts/', import.meta.url));

// 不論內容有沒有用到都收：ASCII 與常用中文標點。
const ALWAYS =
  String.fromCodePoint(...Array.from({ length: 95 }, (_, i) => 0x20 + i)) +
  '，。、；：？！「」『』（）《》〈〉【】／・…—–‧“”‘’　';

/** 網頁裡的字：含數字實體（&#x6f6e;）。JS 去掉 shader 註解，那不會顯示在畫面上。 */
function textOf(file, raw) {
  if (file.endsWith('.js')) return raw.replace(/\/\/ [^\n]*|\/\*[\s\S]*?\*\//g, '');
  return raw.replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (_, h, d) =>
    String.fromCodePoint(parseInt(h ?? d, h ? 16 : 10)),
  );
}

/** 讀 TrueType cmap（format 4／12），回傳這個字體有的所有字碼。 */
export function codepointsOf(ttf) {
  const found = new Set();
  let cmap = 0;
  for (let i = 0; i < ttf.readUInt16BE(4); i++) {
    const rec = 12 + i * 16;
    if (ttf.toString('latin1', rec, rec + 4) === 'cmap') cmap = ttf.readUInt32BE(rec + 8);
  }
  for (let i = 0; i < ttf.readUInt16BE(cmap + 2); i++) {
    const t = cmap + ttf.readUInt32BE(cmap + 4 + i * 8 + 4);
    const format = ttf.readUInt16BE(t);
    if (format === 12) {
      for (let g = 0; g < ttf.readUInt32BE(t + 12); g++) {
        const at = t + 16 + g * 12;
        for (let c = ttf.readUInt32BE(at); c <= ttf.readUInt32BE(at + 4); c++) found.add(c);
      }
    } else if (format === 4) {
      const segX2 = ttf.readUInt16BE(t + 6);
      for (let s = 0; s < segX2; s += 2) {
        const end = ttf.readUInt16BE(t + 14 + s);
        const start = ttf.readUInt16BE(t + 16 + segX2 + s);
        for (let c = start; c <= end && c !== 0xffff; c++) found.add(c);
      }
    }
  }
  return found;
}

export default function subsetFonts() {
  return {
    name: 'subset-fonts',
    hooks: {
      // dev 沒有 dist 可掃：直接送完整來源檔（本機讀取，大小不是問題）。
      'astro:server:setup': ({ server }) => {
        server.middlewares.use(async (req, res, next) => {
          const path = req.url?.split('?')[0];
          const font = FONTS.find((f) => fontUrl(f.file) === path);
          if (!font) return next();
          res.setHeader('Content-Type', 'font/woff2');
          res.end(await readFile(join(SOURCE, font.file)));
        });
      },

      'astro:build:done': async ({ dir, logger }) => {
        const dist = fileURLToPath(dir);
        const files = globSync('**/*.{html,js,css}', { cwd: dist });
        const html = new Map();
        const used = new Set(ALWAYS);
        for (const file of files) {
          const raw = await readFile(join(dist, file), 'utf8');
          if (file.endsWith('.html')) html.set(file, raw);
          for (const ch of textOf(file, raw)) used.add(ch);
        }

        await mkdir(join(dist, 'fonts'), { recursive: true });
        const renamed = new Map();
        const covered = new Map(); // family → 字碼
        for (const { family, file, subset } of FONTS) {
          let data = await readFile(join(SOURCE, file));
          const ttf = await fontverter.convert(data, 'truetype');
          covered.set(family, (covered.get(family) ?? new Set()).union(codepointsOf(ttf)));
          if (subset) data = await subsetFont(ttf, [...used].join(''), { targetFormat: 'woff2' });
          const hash = createHash('sha256').update(data).digest('hex').slice(0, 10);
          const name = file.replace('.woff2', `.${hash}.woff2`);
          await writeFile(join(dist, 'fonts', name), data);
          renamed.set(fontUrl(file), fontUrl(name));
          logger.info(`${name}  ${Math.round(data.length / 1024)} KB`);
        }

        for (const [file, raw] of html) {
          let out = raw;
          for (const [from, to] of renamed) out = out.replaceAll(from, to);
          if (out !== raw) await writeFile(join(dist, file), out);
        }

        // 來源字體沒有的漢字會掉回系統字體，又變成一句兩種字：大聲說出來。
        const shown = new Set([...html.values()].flatMap((t) => [...textOf('.html', t)]));
        for (const { family } of FONTS.filter((f) => f.subset)) {
          const missing = [...shown].filter(
            (c) => /\p{Script=Han}/u.test(c) && !covered.get(family).has(c.codePointAt(0)),
          );
          if (missing.length)
            logger.warn(`${family} 缺字：${missing.join(' ')}（補字方法見 tools/fonts/README.md）`);
        }
      },
    },
  };
}

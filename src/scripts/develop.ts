// 顯影：影像「首次進入視口」才顯影，每影像每 session 一次（ROADMAP-v12 · Y1）。
//
// v11 前的行為對 img.complete 同步標記——快取／快速載入時 crossfade 在首繪前
// 完成＝招牌互動只對慢網路觀者演出（儀式看運氣）。本版把顯影從「載入事件」
// 改錨到「被看見」：影像照常載入解碼（不阻塞、不變慢），只有 opacity 過場
// 等到首見那一刻才演。
//
// 豁免（即載即顯，無儀式）：
//   • prefers-reduced-motion —— CSS 已停用過場，此處直接標記（含視覺回歸護欄）。
//   • loading="eager" 且初始即在視口內 —— LCP 候選（hero／封面／索引前兩件）。
//     首屏不為儀式犧牲速度；eager 但在摺線下者（如 gallery 首列的手機態）仍走儀式
//     ——預載只是載入策略，被看見才是顯影的錨。
//   • VT morph（.plate[data-vt] 且經 ClientRouter 換頁進場、且位於換頁當下視口內）
//     —— morph 本身已是「顯影即移動」，再疊 crossfade＝雙重動作（L6 違法）。
//     視口外的 data-vt 板未參與 morph，仍走儀式。
//   • 本 session 已顯影過的 src —— 儀式不是循環動畫，回訪不重演。
import { onPage } from './lifecycle';

const SEEN_KEY = 'plate-developed';

let navigated = false; // 首次 ClientRouter 換頁後為 true（初次直載＝false）
let io: IntersectionObserver | null = null;

function seenSet(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

function remember(src: string) {
  try {
    const s = seenSet();
    s.add(src);
    sessionStorage.setItem(SEEN_KEY, JSON.stringify([...s]));
  } catch {
    /* 私隱模式等 storage 不可用：儀式仍演，只是回訪會重演 */
  }
}

function srcOf(img: HTMLImageElement): string {
  return img.currentSrc || img.src;
}

/** 載入一結束就執行 fn——成功或失敗皆算結束。
 *  注意不檢查 naturalWidth：已 error 的影像 complete=true、naturalWidth=0，
 *  此時 load/error 都不會再發火——若把它推去等事件＝永久隱形（黑圖）。
 *  失敗也要顯（alt 文字勝於看不見的洞）。 */
function whenSettled(img: HTMLImageElement, fn: () => void) {
  if (img.complete) fn();
  else {
    img.addEventListener('load', fn, { once: true });
    img.addEventListener('error', fn, { once: true });
  }
}

/** 無儀式路徑：載入結束即標記。 */
function markLoaded(img: HTMLImageElement) {
  whenSettled(img, () => img.classList.add('is-loaded'));
}

/** 儀式路徑：確保「opacity:0 已被繪製過」再標記，讓 crossfade 必然可感。 */
function develop(img: HTMLImageElement) {
  remember(srcOf(img));
  whenSettled(img, () =>
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('is-loaded')))
  );
}

export function init() {
  // 順序註解：此監聽先於 onPage 的 after-swap 註冊 → 每次換頁先更新旗標再重掃。
  document.addEventListener('astro:after-swap', () => {
    navigated = true;
  });

  onPage(() => {
    io?.disconnect();

    const imgs = document.querySelectorAll<HTMLImageElement>('img.plate__img:not(.is-loaded)');
    if (!imgs.length) return;

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const seen = seenSet();
    const ceremony: HTMLImageElement[] = [];

    imgs.forEach((img) => {
      const plate = img.closest('.plate');
      const r = plate?.getBoundingClientRect();
      // 零矩形＝layout 尚未成立（隱藏容器／凍結分頁）——安全劣化：直接即顯。
      // 失敗模式的取捨：寧可少一次儀式，不可讓影像等一個永不發火的 IO（黑圖）。
      const noLayout = !r || (r.width === 0 && r.height === 0);
      const inView = !!r && r.top < innerHeight && r.bottom > 0;
      // LCP 豁免＝eager 且首屏可見；VT 豁免只給「參與 morph」的板（換頁＋視口內）。
      const eager = img.getAttribute('loading') === 'eager' && inView;
      const vt = navigated && !!plate?.hasAttribute('data-vt') && inView;

      if (reduce || noLayout || eager || vt || seen.has(srcOf(img))) markLoaded(img);
      else ceremony.push(img);
    });

    if (!ceremony.length) return;
    if (!('IntersectionObserver' in window)) {
      ceremony.forEach(markLoaded);
      return;
    }

    // 門檻與 reveal 同步（rootMargin -8%／threshold 0.08）：顯影與入場揭示同拍。
    io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io!.unobserve(e.target);
          develop(e.target as HTMLImageElement);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    ceremony.forEach((img) => io!.observe(img));
  });
}

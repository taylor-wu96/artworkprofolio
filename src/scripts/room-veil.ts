// 光揭示房間轉場（Turrell）：暗↔亮切換時，以目標房間表面色覆蓋再淡出。
export function init() {
  const veil = document.getElementById('room-veil');
  if (!veil) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 一種黑（L10・v9）：JS 不再私藏色值——執行期讀 token，veil 的黑永遠＝表面的黑。
  // fallback 字面值＝諧波鎖定（與 tokens.css 同數字），僅防 token 意外缺席。
  const surfaceOf = (room: 'dark' | 'light') => {
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue(room === 'dark' ? '--gallery' : '--paper')
      .trim();
    return v || (room === 'dark' ? '#0c0c0b' : '#f4f4f2');
  };
  let pending: 'dark' | 'light' | null = null;

  document.addEventListener('astro:before-swap', (e: any) => {
    if (reduce) return;
    const from = document.documentElement.getAttribute('data-room') || 'light';
    const to = e.newDocument?.documentElement?.getAttribute('data-room') || 'light';
    if (from === to) return;
    pending = to as 'dark' | 'light';
    veil.style.background = surfaceOf(pending);
    veil.classList.toggle('is-light', pending === 'light');
    // 瞬間覆蓋（無過渡），把 DOM 交換藏在純色場後。
    veil.style.transition = 'none';
    veil.style.opacity = '1';
    // 強制 reflow 讓 opacity:1 立即生效，再恢復過渡供之後淡出。
    void veil.offsetWidth;
    veil.style.transition = '';
  });

  document.addEventListener('astro:after-swap', () => {
    if (!pending) return;
    pending = null;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        veil.classList.add('is-revealing');
        veil.style.opacity = '0';
      });
    });
  });

  veil.addEventListener('transitionend', () => {
    veil.classList.remove('is-revealing', 'is-light');
  });
}

// goldfish-pond-iii —《金魚塘 III》深水。
// II 的魚與游法，沉進 v1 的水：帶水青的深黑、光從水面落下、懸浮微粒、
// 魚在霧裡浮沉；但比 v1 安靜——光柔而慢、微粒稀疏、不灑漣漪。
// 實作與 II 共用（src/sketches/goldfish-pond-ii.ts 的 mountPond），差別見該檔「水體模式」。

import type { SketchModule } from './types';
import { mountPond } from './goldfish-pond-ii';

export const sketch: SketchModule = {
  mount(host, ctx) {
    return mountPond(host, ctx, true);
  },
};

export default sketch;

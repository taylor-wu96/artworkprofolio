// goldfish-pond-iii —《金魚塘 III》深水。
// II 的魚與游法。天光碎在黑白的水面，魚背在倒影下若隱若現。
// 實作與 II 共用（src/sketches/goldfish-pond-ii.ts 的 mountPond），差別見該檔「水體模式」。

import type { SketchModule } from './types';
import { mountPond } from './goldfish-pond-ii';

export const sketch: SketchModule = {
  mount(host, ctx) {
    return mountPond(host, ctx, true);
  },
};

export default sketch;

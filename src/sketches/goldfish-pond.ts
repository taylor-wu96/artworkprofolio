// goldfish-pond —《金魚塘》原生 WebGL fragment shader（ROADMAP-v7 樂章一《水面》）。
//
// 觀看者俯身看進一塘暗水：介面是水面，字浮在水膜上；水面之下金魚悠遊，
// 光斑（caustics）在一切之上晃動。手指觸水起漣漪、魚輕輕避讓；
// 捲動＝下潛，水色收暗、光斑熄滅、魚最後離開視野，落底即暗房的黑。
// 參照：深堀隆介的金魚、teamLab 的水、Monet「畫面即水面」。
// 水必須是活的——由程式即時生成，零外部素材；影片素材是別人的水、死的水。
//
// 敘事接點：其中一尾是地衣綠（DESIGN「唯一還活著的訊號」）——綠不是被刪掉，
// 是活成了一尾魚。綠魚脈動鎖母拍諧波（--pulse 3.6s × 14，同 Hero3D 慣例）。
// 實作 SketchModule 契約（src/sketches/types.ts）。

import type { SketchModule, SketchContext, SketchInstance } from './types';

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2  u_res;
uniform float u_time;
uniform float u_scroll;
uniform vec2  u_pointer;    // 場景 uv 座標（觸水點）
uniform float u_fish;       // 魚數（行動裝置降載）
uniform vec3  u_ripple[4];  // xy=漣漪中心 z=誕生時刻（<0 未啟用）

// 母拍 3.6s 的諧波（同 Hero3D）：綠魚脈動 3.6×14≈50.4s；光斑呼吸 3.6×8=28.8s。
const float GREEN_HZ   = 0.12466; // 2π/50.4
const float CAUSTIC_HZ = 0.21817; // 2π/28.8

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }
  return v;
}
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float fh(float fi, float k){ return hash(vec2(fi * 13.17 + k, k * 7.77)); }

// 水色：帶一點水青的黑（有東西在裡面的黑），與暗房 --gallery #0c0c0b 相鄰而不同。
const vec3 WATER_DEEP = vec3(0.043, 0.055, 0.050);
const vec3 WATER_LIFT = vec3(0.075, 0.100, 0.090);
const vec3 GALLERY    = vec3(0.047, 0.047, 0.043);

void main(){
  float aspect = u_res.x / u_res.y;
  vec2 uvo = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  float t = u_time;

  // ── 漣漪（觸水）：環形波→折射位移＋水面微光 ─────────────────────────
  vec2  rip = vec2(0.0);
  float glint = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 R = u_ripple[i];
    if (R.z < 0.0) continue;
    float age = t - R.z;
    if (age < 0.0) continue;
    vec2 dv = uvo - R.xy;
    float r = length(dv) + 1e-4;
    float front = r - age * 0.22;
    float amp = exp(-age * 1.6) * exp(-r * 3.0);
    float wave = sin(front * 46.0) * amp;
    rip += (dv / r) * wave * 0.014;
    glint += wave;
  }

  // ── 流場：整塘水緩慢地皺（wet 的本體——一切都隔著會動的水看）───────
  vec2 fl = vec2(
    fbm(uvo * 2.3 + vec2(t * 0.050, -t * 0.030)),
    fbm(uvo * 2.3 + vec2(7.31 - t * 0.045, t * 0.038))
  ) - 0.5;
  vec2 uv = uvo + fl * 0.05 + rip;

  // ── 水體：深淺不勻的暗水，中央極輕微透光 ───────────────────────────
  vec3 col = mix(WATER_DEEP, WATER_LIFT, fbm(uv * 1.4 + t * 0.02) * 0.55);
  col += vec3(0.010, 0.014, 0.012) * (1.0 - smoothstep(0.0, 0.75, length(uvo)));

  // ── 光斑 caustics：雙層噪聲干涉（收細成光網，不是霧），呼吸鎖母拍諧波 ──
  vec2 cp = uv * 4.2;
  float c1 = fbm(cp + vec2(t * 0.10, t * 0.07));
  float c2 = fbm(cp - vec2(t * 0.08, t * 0.11) + 3.7);
  float ca = pow(smoothstep(0.62, 1.0, 1.0 - abs(c1 - c2) * 2.6), 4.0);
  float breathe = 0.8 + 0.2 * sin(t * CAUSTIC_HZ);
  float causticFade = clamp(1.0 - u_scroll * 1.15, 0.0, 1.0);
  vec3 caustic = vec3(0.55, 0.66, 0.62) * ca * breathe * causticFade;
  col += caustic * 0.17;

  // ── 懸浮微粒：水中的雪，襯出「水是有厚度的」───────────────────────
  float sp = smoothstep(0.86, 0.99, noise(uv * 140.0 + vec2(t * 0.6, t * 1.2)));
  col += sp * 0.018 * causticFade;

  // 漣漪的微光。
  col += max(glint, 0.0) * vec3(0.50, 0.60, 0.55) * 0.10;

  // ── 下潛：水色向暗房的黑收攏（落底＝檔案所在的黑）──────────────────
  col = mix(GALLERY, col, clamp(1.0 - u_scroll * 1.05, 0.0, 1.0));

  // ── 金魚：SDF 身軀＋正弦擺尾，各居其深；魚最後離開視野 ─────────────
  float fishFade = clamp(1.0 - u_scroll * 0.8, 0.0, 1.0);
  for (int i = 0; i < 6; i++) {
    if (float(i) >= u_fish) continue;
    float fi = float(i);
    float s1 = fh(fi, 1.0), s2 = fh(fi, 2.0), s3 = fh(fi, 3.0), s4 = fh(fi, 4.0);
    float s5 = fh(fi, 5.0), s6 = fh(fi, 6.0), s7 = fh(fi, 7.0), s8 = fh(fi, 8.0);

    // 迴游路徑：極慢的李薩茹漂移。
    vec2 c = vec2((s1 - 0.5) * aspect * 0.9, (s2 - 0.5) * 0.75);
    float w1 = 0.05 + 0.06 * s3, w2 = 0.045 + 0.05 * s4;
    vec2 amp = vec2(0.28 + 0.30 * s5, 0.16 + 0.16 * s6);
    float ph1 = s7 * 6.2832, ph2 = s8 * 6.2832;
    vec2 pos = c + vec2(amp.x * sin(w1 * t + ph1), amp.y * sin(w2 * t + ph2));
    vec2 vel = vec2(amp.x * w1 * cos(w1 * t + ph1), amp.y * w2 * cos(w2 * t + ph2));

    // 對手有知覺：靠得太近，輕輕避讓。
    vec2 pd = pos - u_pointer;
    float pl = length(pd);
    pos += (pd / max(pl, 1e-3)) * 0.07 * smoothstep(0.30, 0.02, pl);

    float dep = fh(fi, 9.0);                       // 0 淺 → 1 深
    float sz = mix(0.085, 0.045, dep) * (0.85 + 0.5 * fh(fi, 10.0));
    vec2 q = rot(-atan(vel.y, vel.x)) * (uv - pos) / sz;

    // 擺尾：尾側權重的正弦彎曲＋全身極輕微的游動波。
    float swayP = t * (2.2 + 1.6 * s3) + fi * 9.0;
    float wgt = smoothstep(0.1, -0.8, q.x);
    q.y -= wgt * wgt * 0.30 * sin(swayP + q.x * 2.2)
         + 0.05 * sin(swayP * 0.7 + q.x * 2.8) * smoothstep(0.55, -0.6, q.x);

    // 身軀（橢圓）＋扇尾（後展的燕尾）。
    float body = (length(vec2(q.x / 0.52, q.y / 0.18)) - 1.0) * 0.18;
    float tail = abs(q.y) - (0.03 + (-q.x - 0.34) * 0.42);
    tail = max(tail, q.x + 0.34);
    tail = max(tail, -q.x - 0.98);
    tail += 0.22 * smoothstep(0.10, 0.0, abs(q.y)) * smoothstep(0.5, 0.95, -q.x);
    float d = min(body, tail);

    float soft = mix(0.035, 0.16, dep);            // 越深越糊（水的景深）
    float a = smoothstep(soft, -soft, d);

    vec3 fc;
    if (i == 0) {
      // 那一尾綠：地衣綠的活訊號，脈動鎖母拍諧波（≈50.4s）。
      fc = vec3(0.42, 0.50, 0.36) * (0.7 + 0.3 * sin(t * GREEN_HZ));
    } else {
      // 硃磲的濃淡——水下的暖，被水色壓得很沉，不是 UI 強調色。
      fc = mix(vec3(0.62, 0.26, 0.15), vec3(0.78, 0.42, 0.22), fh(fi, 11.0));
    }
    fc *= 0.9 + 0.18 * smoothstep(0.14, -0.14, q.y); // 背脊沉、腹側亮
    fc = mix(fc, WATER_DEEP * 1.4, dep * 0.75);      // 深度把顏色泡淡
    fc *= 1.0 - u_scroll * 0.5;
    a *= mix(1.0, 0.5, dep);

    col = mix(col, fc, a * fishFade);
  }

  // 光斑的第二層：極淡地落在魚背上（光在最上面）。
  col += caustic * 0.05;

  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('[goldfish-pond] shader 編譯失敗：' + log);
  }
  return sh;
}

export const sketch: SketchModule = {
  mount(host: HTMLElement, ctx: SketchContext): SketchInstance {
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const gl = canvas.getContext('webgl', { alpha: false, antialias: true, depth: false });
    if (!gl) throw new Error('[goldfish-pond] 無法取得 WebGL context');

    const prog = gl.createProgram()!;
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uScroll = gl.getUniformLocation(prog, 'u_scroll');
    const uPointer = gl.getUniformLocation(prog, 'u_pointer');
    const uFish = gl.getUniformLocation(prog, 'u_fish');
    const uRipple = gl.getUniformLocation(prog, 'u_ripple[0]');

    // hero 專屬「下潛」語彙預設關（同 drift-light：inline 頁面捲動恆 1 會整片變黑）。
    const dissolve = ctx.params.dissolve === true;
    const fishCount = ctx.mobile ? 4 : 6;
    const dpr = Math.min(ctx.dpr, ctx.mobile ? 1.5 : 2);

    function resize() {
      const w = Math.max(1, Math.round(host.clientWidth * dpr));
      const h = Math.max(1, Math.round(host.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl!.viewport(0, 0, w, h);
      }
    }
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    const t0 = performance.now();
    const now = () => (performance.now() - t0) / 1000;

    // ── 觸水：指針→場景 uv；移動間歇灑漣漪、按下必起漣漪 ──────────────
    // 指針平滑（重阻尼）——魚的避讓因此像水裡的反應，不是 UI 的跟隨。
    const target = { x: 99, y: 99 };
    const cur = { x: 99, y: 99 };
    const ripples = [
      [0, 0, -1],
      [0, 0, -1],
      [0, 0, -1],
      [0, 0, -1],
    ];
    let rippleSlot = 0;
    let lastRipple = -1;

    function toScene(e: PointerEvent): [number, number] | null {
      const r = canvas.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return null;
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
      return [(nx - 0.5) * (r.width / r.height), 0.5 - ny];
    }
    function spawnRipple(x: number, y: number) {
      ripples[rippleSlot] = [x, y, now()];
      rippleSlot = (rippleSlot + 1) % ripples.length;
      lastRipple = now();
    }
    const onMove = (e: PointerEvent) => {
      const p = toScene(e);
      if (!p) {
        target.x = 99;
        target.y = 99;
        return;
      }
      target.x = p[0];
      target.y = p[1];
      // 手划過水面：每 0.45s 留下一圈細漣漪。
      if (now() - lastRipple > 0.45) spawnRipple(p[0], p[1]);
    };
    const onDown = (e: PointerEvent) => {
      const p = toScene(e);
      if (p) spawnRipple(p[0], p[1]);
    };
    if (!ctx.reducedMotion) {
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerdown', onDown, { passive: true });
    }

    let raf = 0;
    let running = false;

    function draw() {
      // reduced-motion：時間凍結——魚懸停在水中，仍是完整的一幀畫。
      const time = ctx.reducedMotion ? 26.0 : now();
      cur.x += (target.x - cur.x) * 0.06;
      cur.y += (target.y - cur.y) * 0.06;
      gl!.uniform2f(uRes, canvas.width, canvas.height);
      gl!.uniform1f(uTime, time);
      gl!.uniform1f(uScroll, dissolve ? ctx.scroll.current : 0);
      gl!.uniform2f(uPointer, cur.x, cur.y);
      gl!.uniform1f(uFish, fishCount);
      gl!.uniform3fv(uRipple, ripples.flat());
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      (window as any).__pondFrames = ((window as any).__pondFrames || 0) + 1;
    }

    function loop() {
      if (!running) return;
      draw();
      if (ctx.reducedMotion) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(loop);
    }
    function start() {
      if (running) return;
      running = true;
      raf = requestAnimationFrame(loop);
    }
    start();

    return {
      pause() {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      },
      resume() {
        start();
      },
      destroy() {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerdown', onDown);
        gl!.deleteProgram(prog);
        gl!.deleteShader(vs);
        gl!.deleteShader(fs);
        gl!.deleteBuffer(buf);
        const ext = gl!.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
        canvas.remove();
      },
    };
  },
};

export default sketch;

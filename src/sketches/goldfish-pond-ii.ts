// goldfish-pond-ii —《金魚塘 II》實物投影（photogram）。ROADMAP-v8 §四。
//
// 這是一個攝影檔案的首頁，魚用攝影最原始的方式出現：物體擋住光，在相紙上
// 留下白色的影子（Man Ray / Moholy-Nagy 的 rayograph）。黑池是相紙，魚是光的缺席。
//
// 與 v1 的差別——精緻度取代元素數量：
//   · 形體：脊椎鏈驅動的身體（頭圓、腹寬、尾柄細）、背脊、雙眼、胸鰭與腹鰭（划動）、
//     琉金式長裙尾（半透明鰭膜＋鰭條、二叉尾緣、沿路徑落後的二次運動）。
//   · 行為（CPU）：「擺尾加速 → 滑行減速」的節奏；轉彎半徑受限；各魚有性格；
//     彼此分離、避開邊界；只在按下時起一圈漣漪並受驚。游標移動不觸發任何事。
//   · 刪除：光斑、懸浮微粒、漣漪微光、綠魚、移動灑漣漪、母拍鎖定。背景是純黑。
//
// 實作 SketchModule 契約（src/sketches/types.ts）。params：
//   dissolve: boolean — hero 用，捲動時投影淡出（同 v1）
//   fish: number      — 魚數（預設桌機 3、手機 2，上限 3）
//   seed: number      — 決定性亂數種子（同種子＝同一池魚，便於比較與快照）
//   textBand: number  — 畫面底部保留給文字的高度比例（0..0.5）；魚不游進去，字永遠清晰
//   water: boolean    — 水體模式（＝ goldfish-pond-iii）：見下
//
// III：黑白的水面倒影和水下的魚共用波形，魚背的反光隨游姿轉向。

import type { SketchModule, SketchContext, SketchInstance } from './types';

const MAX_FISH = 3;
const N = 10; // 模擬用脊椎點數（頭 → 尾鰭末端）
const M = 2 * (N - 1) + 1; // 繪製用點數：Catmull-Rom 加密，彎處不見關節
const TAIL_START = 0.55; // 脊椎參數 s ∈ [0, 0.55) 為身體，[0.55, 1] 為尾鰭
const FIN_SLOTS = 4; // 每尾：左右胸鰭、左右腹鰭
// 水下斜射的天光與垂直視線之半向量，取它在水面上的投影。
const HALF_X = -0.20;
const HALF_Y = 0.30;

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const frag = (water: boolean) => `
precision highp float;
#define WATER ${water ? 1 : 0}

uniform vec2  u_res;
uniform float u_time;
uniform float u_bright;               // 捲動淡出（dissolve）
uniform float u_count;
uniform vec2  u_spine[${MAX_FISH * M}];
uniform vec3  u_fish[${MAX_FISH}];     // x=maxW y=depth z=bodyLen
uniform vec4  u_motion[${MAX_FISH}];   // x=側傾 y=反射可見度 z=肩位 w=尾幅
uniform vec3  u_current[${MAX_FISH}];  // 尾流中心 xy、推水強度
uniform vec3  u_bound[${MAX_FISH}];    // 包圍圓：xy 中心 z 半徑
uniform vec4  u_fins[${MAX_FISH * FIN_SLOTS}]; // xy 基點 z 角度 w 長度
uniform vec2  u_eyes[${MAX_FISH * 2}];
uniform vec3  u_ripple[2];            // xy 中心 z 誕生時刻（<0 未啟用）
uniform float u_rain;                 // 水面的雨：1 開 0 關（reduced-motion 關）

const float TAIL_START = ${TAIL_START.toFixed(3)};
const float PI = 3.14159265;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// 身體半寬輪廓（b: 0 吻 → 1 尾柄）。與 CPU 端 bodyWidth() 同式。
float bodyW(float b, float maxW){
  float head = mix(0.48, 1.0, sqrt(clamp(b / 0.26, 0.0, 1.0)));
  float taper = 1.0 - 0.78 * smoothstep(0.34, 1.0, b);
  return maxW * head * taper;
}

float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }
  return v;
}

// 濾色疊合：半透明的投影彼此重疊處更亮（相紙上的雙重曝光）。
float screenB(float a, float b){ return 1.0 - (1.0 - a) * (1.0 - b); }

// 雨落在水面：一層網格，每格每個週期可能落下一滴（位置、時刻都隨機），
// 打出一圈向外擴、越走越淡的細漣漪。回傳 xy＝漣漪斜面造成的折射位移方向×強度、z＝波峰亮度。
// 在半徑 0.38 格內收掉波尾，避免在相鄰格間切出直線。
vec3 rainLayer(vec2 p, float sc, float per, float dens, float seed){
  vec2 sp = p / sc;
  vec2 cell = floor(sp);
  vec2 fr = fract(sp) - 0.5;
  float tt = u_time / per + hash(cell + seed);
  float cyc = floor(tt);
  float ph = fract(tt);
  if (hash(cell + vec2(cyc * 1.37, seed * 3.1)) > dens) return vec3(0.0);
  vec2 o = (vec2(hash(cell + vec2(cyc, 0.7)), hash(cell + vec2(3.3, -cyc))) - 0.5) * 0.24;
  vec2 d = fr - o;
  float r = length(d) + 1e-4;
  // 落下時先有細小的水凹，主波之後跟著一圈更淡的回波。
  float x = (r - 0.36 * ph * (1.3 - 0.3 * ph)) / (0.016 + 0.024 * ph);
  float env = smoothstep(0.0, 0.055, ph) * (1.0 - smoothstep(0.04, 1.0, ph));
  env *= 1.0 - smoothstep(0.31, 0.38, r);
  float wave = exp(-x * x * 0.54) + 0.16 * exp(-0.5 * (x + 2.5) * (x + 2.5));
  vec2 radial = d / r;
  float face = dot(radial, vec2(-0.48, 0.88));
  float crest = max(cos(x * 2.5), 0.0) * smoothstep(-0.65, 0.82, face);
  float splash = exp(-r * r * 1400.0) * (1.0 - smoothstep(0.0, 0.075, ph));
  return vec3(radial * sin(x * 2.5) * wave * env, crest * wave * env + splash * 0.65);
}

void main(){
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;   // 場景座標：高＝1
  float px = 1.0 / u_res.y;
  float t = u_time;

  vec2 p0 = p; // 未折射的座標：水體背景用

#if WATER
  // ── 雨：水面上細碎的落點漣漪（兩層：較大較疏、較小較密）──────────
  // 漣漪是水面的斜率——它折射底下的一切（光網、魚），這才是「濕」。
  vec3 rain = vec3(0.0);
  if (u_rain > 0.5) {
    // 落點跟著波面偏移；斜看時圓環的遠端稍扁。
    vec2 plane = p0 * vec2(1.0, 1.15 + p0.y * 0.12);
    plane += 0.009 * (vec2(noise(p0 * 13.0 + t * 0.12), noise(p0.yx * 17.0 - t * 0.09)) - 0.5);
    rain += rainLayer(plane, 0.225, 2.55, 0.32, 1.0);
    rain += rainLayer(plane + 0.37, 0.135, 2.1, 0.19, 5.0) * 0.58;
  }
  p += rain.xy * 0.008;
  // 隔著會動的水看：低頻、緩慢、比 II 大的折射（朦朧的來源之一）。
  p += 0.0065 * vec2(noise(p * 1.7 + vec2(t * 0.035, 0.0)) - 0.5,
                     noise(p * 1.7 + vec2(5.2, t * 0.03)) - 0.5)
     + 0.0025 * vec2(noise(p * 4.3 - vec2(0.0, t * 0.05)) - 0.5,
                     noise(p * 4.3 + vec2(t * 0.045, 9.1)) - 0.5);
#else
  // 水：極微弱的流場折射——只扭曲魚，不在背景畫任何東西。
  p += 0.0022 * vec2(noise(p * 3.1 + vec2(t * 0.07, 0.0)) - 0.5,
                     noise(p * 3.1 + vec2(5.2, t * 0.06)) - 0.5);
#endif

  // 漣漪：按下時的一圈細環，並讓水下的影子跟著皺一下。
  float ring = 0.0;
  for (int k = 0; k < 2; k++) {
    vec3 R = u_ripple[k];
    if (R.z < 0.0) continue;
    float age = t - R.z;
    if (age < 0.0 || age > 4.0) continue;
    vec2 dv = p - R.xy;
    float r = length(dv) + 1e-4;
    float front = r - age * 0.16;
    float env = exp(-age * 1.1);
    float w = 0.004 + age * 0.006;
    ring += 0.07 * env * exp(-front * front / (w * w));
    p -= (dv / r) * 0.004 * env * sin(front * 90.0) * exp(-front * front / 0.0025);
  }

  float v = 0.0;

#if WATER
  // 尾流沿脊椎的後半段展開。離水面越遠，擺尾越不會牽動倒影。
  vec2 current = vec2(0.0);
  float wake = 0.0;
  for (int f = 0; f < ${MAX_FISH}; f++) {
    if (float(f) >= u_count) continue;
    vec3 F = u_fish[f];
    vec2 root = u_spine[f * ${M} + ${Math.round(TAIL_START * (M - 1))}];
    // 取尾鰭中段的方向，避免末端的快速擺動讓水光跳動。
    vec2 tail = u_spine[f * ${M} + ${Math.round(0.78 * (M - 1))}] - root;
    vec2 axis = tail / max(length(tail), 0.0001);
    vec2 normal = vec2(-axis.y, axis.x);
    vec2 rel = (p - u_current[f].xy) / F.z;
    float along = dot(rel, axis);
    float side = dot(rel, normal);
    float width = 0.29 + 0.39 * smoothstep(-0.7, 1.6, along);
    float trail = u_current[f].z * exp(-0.68 * (along - 0.32) * (along - 0.32) - side * side / (width * width));
    current += normal * side * trail * F.z;
    wake += trail;
  }

  // 水面與水下分開：近處是雨痕，遠處是穿過水面後聚散的光。
  vec2 tide = vec2(0.017, -0.012) * t;
  vec2 flow = vec2(fbm(p * 2.1 + tide), fbm(p.yx * 2.6 - tide + 7.3)) - 0.47;
  vec2 q = p + flow * 0.16 - current * 0.46;
  q.y += 0.12 * q.x;
  float swell = fbm(q * vec2(5.0, 9.0) + tide * 1.5);
  vec2 wave = q * vec2(12.0, 28.0) + vec2(1.8, 3.4) * swell;
  float chop = fbm(wave - tide * 3.1);
  float slope = (swell - 0.47) * 0.48 + chop - 0.47;
  float surface = smoothstep(-0.37, 0.26, p.y + flow.x * 0.28);
  float fold = smoothstep(-0.12, 0.45, slope);
  float reflected = fold * (0.046 * surface + 0.10 * wake);
  vec2 pool = (p + flow * 0.07 - current * 0.23) * 4.0;
  float c1 = fbm(pool + tide * 2.0);
  float c2 = fbm(pool - tide.yx * 2.4 + 3.7);
  float caustic = 1.0 - smoothstep(0.0, 0.105, abs(c1 - c2));
  caustic *= 0.28 + 0.72 * surface;

  // 倒影底下是慢一拍的暗流；同一片水波讓魚的邊緣錯開。
  float fog = fbm(q * vec2(3.0, 4.6) - tide + 2.7);
  float veil = smoothstep(0.15, 0.95, fog + flow.x * 0.48);
  v = 0.019 + 0.033 * veil + 0.058 * surface * fog + caustic * (0.042 + 0.075 * veil);
  p += vec2(chop - 0.47, slope) * vec2(0.007, 0.014) - 0.1 * current;
#endif

  for (int f = 0; f < ${MAX_FISH}; f++) {
    if (float(f) >= u_count) continue;
    vec3 B = u_bound[f];
    float bd = length(p - B.xy);
    if (bd > B.z) continue;

    vec3 F = u_fish[f];
    float maxW = F.x, depth = F.y;
#if WATER
    // 隔水的焦面隨暗流移動，同一尾魚的頭、身與尾可以落在不同清晰度。
    float lens = noise((p + flow * 0.08) * vec2(8.0, 12.0) - tide * 2.1);
    float localDepth = clamp(depth + (lens - 0.5) * 0.32 + (veil - 0.5) * 0.16, 0.04, 0.94);
    float haze = smoothstep(0.06, 0.88, localDepth);
    vec4 motion = u_motion[f];
#else
    float aa = px * mix(1.2, 5.0, depth);            // 深處較糊：水的景深
#endif
    float dim = mix(1.0, 0.52, depth);               // 深處較暗：光穿過的水較厚
    float halo = 0.0;

    float fish = 0.0;
#if WATER
    // 散射以魚寬為尺，解析度只影響抗鋸齒。
    float soft = maxW * mix(0.24, 1.32, haze) + px;

    // 用一條連續曲線帶過整個身體，尾柄處順著尾鰭的方向收束。
    vec2 P0 = u_spine[f * ${M}];                       // 吻
    vec2 P1 = u_spine[f * ${M} + ${Math.round(TAIL_START * (M - 1))}];                 // 尾柄
    vec2 Pm = u_spine[f * ${M} + ${Math.round(TAIL_START * (M - 1) / 2)}];                // 身體中點：取整體曲度
    vec2 ax = P0 - P1;
    float L = max(length(ax), 1e-4);
    vec2 dir = ax / L;
    vec2 nrm = vec2(-dir.y, dir.x);
    vec2 rel = p - P1;
    float qx = dot(rel, dir) / L;                      // 0＝尾柄 → 1＝吻
    float sag = clamp(dot(Pm - P1, nrm), -0.12 * L, 0.12 * L);
    vec2 tailDir = normalize(P1 - u_spine[f * ${M} + ${Math.round(TAIL_START * (M - 1)) + 1}]);
    float bend = clamp(dot(tailDir, nrm) * L - 4.0 * sag, -0.32 * L, 0.32 * L);
    float arch = 4.0 * sag + bend * (1.0 - 2.0 * qx);
    float qy = dot(rel, nrm) - arch * qx * (1.0 - qx);
    // 肩到尾柄連續漸收。用圓滑的厚度分布代替中線的尖峰，
    // 亮部隨側傾偏移，水越深，背脊和邊緣越難分辨。
    float bwMax = maxW * 0.8;
    float shoulder = motion.z;
    float rear = smoothstep(-0.04, shoulder, qx);
    float bow = max(qx - shoulder, 0.0) / (1.07 - shoulder);
    float w = mix(0.34 * maxW, bwMax, rear);
    float spread = w + soft * 0.33;
    float sideDist = qy / spread;
    float radius = length(vec2(sideDist, bow));
    float blur = min(1.15, soft / spread);
    float root = smoothstep(-0.18 - 0.12 * haze, -0.02, qx);
    float bodyIn = (1.0 - smoothstep(1.0 - blur, 1.0 + 0.62 * blur, radius)) * root;
    float lean = (0.19 * motion.x + 0.17 * slope) * rear;
    float flesh = exp(-1.34 * (sideDist - lean) * (sideDist - lean) - 0.92 * bow * bow);
    float bodyV = (0.24 + 0.37 * flesh) * bodyIn;
    float bodyH = exp(-0.32 * radius * radius) * root;

    // ── 尾：沿脊椎鏈（尾柄之後）的 v1 燕尾 ──────────────────────────
    // 尾段內取最近點（尾的彎度和緩，不會出接縫）；身與尾之間才取聯集。
    float td = 1e9, ts = 0.0, across = 0.0;
    for (int j = ${Math.round(TAIL_START * (M - 1))}; j < ${M - 1}; j++) {
      vec2 a = u_spine[f * ${M} + j];
      vec2 b = u_spine[f * ${M} + j + 1];
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
      float d = length(pa - ba * h);
      if (d < td) {
        td = d;
        ts = (float(j) + h) / ${(M - 1).toFixed(1)};
        across = dot(pa, vec2(-ba.y, ba.x)) / max(length(ba), 1e-5);
      }
    }
    float u = clamp((ts - TAIL_START) / (1.0 - TAIL_START), 0.0, 1.0);
    float tw = maxW * (0.34 + motion.w * smoothstep(0.0, 0.95, u));
    float yn = td / max(tw, 1e-4);
    float st = soft + tw * 0.25 * u;
    float tIn = 1.0 - smoothstep(tw - 0.67 * st, tw + st, td);
    float silk = sin(across / tw * 21.0 + u * 3.0);
    float fork = (0.24 + 0.22 * (motion.w - 0.9)) * exp(-yn * yn / 0.17) * smoothstep(0.32, 0.8, u);
    float fade = 1.0 - smoothstep(0.61, 1.04, u + fork + 0.035 * silk);
    float tailV = (0.24 + 0.36 * exp(-1.34 * yn * yn)) * (1.0 - 0.3 * smoothstep(0.0, 0.55, u)) * tIn * fade;
    float tailH = exp(-max(td - tw, 0.0) / (maxW * 2.0)) * (1.0 - smoothstep(0.0, 0.7, u));

    tailV *= 1.0 + 0.13 * silk * smoothstep(0.15, 0.7, u) * (1.0 - haze);
    fish = mix(tailV, bodyV, smoothstep(-0.08, 0.08, qx) * (1.0 - smoothstep(0.05, 0.3, u)));
    halo = max(bodyH, tailH);

    // ── 胸鰭：一對半透明的小扇，從身體前段斜向後伸、緩慢划水 ─────────
    // 沒有鰭條、邊緣化開——但少了它，眼睛只會讀到「一條帶尾巴的東西」。
    for (int k = 0; k < 2; k++) {
      vec4 Fn = u_fins[f * ${FIN_SLOTS} + k];
      float l = Fn.w * 1.15;
      float c = cos(Fn.z), sn2 = sin(Fn.z);
      vec2 q = mat2(c, -sn2, sn2, c) * (p - Fn.xy);   // x＝沿鰭
      float x = q.x / l;
      if (x < -0.4 || x > 1.4) continue;               // 鰭的局部範圍外不算（也避免除以零）
      float ry = l * 0.19 * max(1.0 - 0.3 * x, 0.3);   // 細長的鰭（創作者：前鰭再細一點）
      float e = length(vec2((q.x - 0.45 * l) / (0.55 * l), q.y / ry)) - 1.0;
      float fs = min((soft * 0.6) / ry, 0.9);
      float finIn = smoothstep(fs, -fs * 0.5, e);
      float finV = 0.28 * (1.0 - 0.62 * haze) * (1.0 - 0.6 * smoothstep(0.3, 1.0, x)) * finIn;
      fish = max(fish, finV);
    }
    halo *= smoothstep(B.z, B.z * 0.7, bd);          // 包圍圓邊緣淡出，不留弧線
#else
    // ── 找脊椎上最近點：距離、參數 s ───────────────────────────────
    float dmin = 1e9, smin = 0.0;
    for (int j = 0; j < ${M - 1}; j++) {
      vec2 a = u_spine[f * ${M} + j];
      vec2 b = u_spine[f * ${M} + j + 1];
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
      float d = length(pa - ba * h);
      if (d < dmin) { dmin = d; smin = (float(j) + h) / ${(M - 1).toFixed(1)}; }
    }

    if (smin < TAIL_START) {
      // 身體：厚處擋光多＝白，邊緣漸薄＝灰。像一張曝光不足的投影，不是剪影貼圖。
      float b = smin / TAIL_START;
      float w = bodyW(b, maxW);
      float inside = smoothstep(w + aa, w - aa, dmin);
      float thick = clamp(1.0 - dmin / max(w, 1e-4), 0.0, 1.0);
      float body = 0.9 * pow(thick, 0.42);
      // 背脊：俯看時背鰭是一道沿脊線的細亮線。
      body += 0.07 * exp(-pow(dmin / (0.14 * w), 2.0)) * smoothstep(0.12, 0.25, b) * smoothstep(0.62, 0.45, b);
      fish = body * inside;
      // 散射：身體周圍一圈極淡的光，被水化開。
      halo = exp(-max(dmin - w, 0.0) / (maxW * 1.4)) * (1.0 - inside);
    } else {
      // 尾鰭：長裙膜，向後展開、二叉尾緣、鰭條放射。
      float u = (smin - TAIL_START) / (1.0 - TAIL_START);
      float tw = maxW * (0.22 + 1.45 * pow(u, 0.8));
      float yn = dmin / max(tw, 1e-4);
      float soft = aa + tw * 0.18 * u;                // 鰭緣越往後越薄、越化開
      float inside = smoothstep(tw + soft, tw - soft, dmin);
      float notch = 0.26 * exp(-yn * yn / 0.12);     // 中央較早淡出＝二叉
      float fade = 1.0 - smoothstep(0.3, 1.0, u + notch);
      float rays = pow(abs(cos(yn * PI * 3.5)), 30.0) * (1.0 - 0.6 * u);
      float membrane = (0.2 + 0.1 * rays) * mix(1.0, 0.7, u);
      // 尾柄處接回身體的厚度，避免接縫。
      membrane = mix(membrane, 0.9 * pow(clamp(1.0 - yn, 0.0, 1.0), 0.42), 1.0 - smoothstep(0.0, 0.12, u));
      fish = membrane * inside * fade;
      // 散射延續到尾柄之後並漸弱——與身體段在 u=0 處連續，不留接縫。
      halo = exp(-max(dmin - tw, 0.0) / (maxW * 1.4)) * (1.0 - inside) * (1.0 - smoothstep(0.0, 0.6, u));
    }
    halo *= smoothstep(B.z, B.z * 0.7, bd);          // 包圍圓邊緣淡出，不留弧線

    // ── 胸鰭、腹鰭：半透明小扇，帶鰭條 ─────────────────────────────
    for (int k = 0; k < ${FIN_SLOTS}; k++) {
      vec4 Fn = u_fins[f * ${FIN_SLOTS} + k];
      float l = Fn.w;
      float c = cos(Fn.z), s = sin(Fn.z);
      vec2 q = mat2(c, -s, s, c) * (p - Fn.xy);      // 旋到鰭的局部座標（x＝沿鰭）
      float x = q.x / l;
      if (x < -0.1 || x > 1.1) continue;
      float ry = l * 0.24 * (1.0 - 0.35 * x);
      float e = length(vec2((q.x - 0.5 * l) / (0.5 * l), q.y / ry)) - 1.0;
      float inside = smoothstep(aa / ry, -aa / ry, e);
      float rays = pow(abs(cos(q.y / ry * PI * 2.0)), 24.0);
      float fin = (0.15 + 0.06 * rays) * (1.0 - 0.55 * smoothstep(0.45, 1.0, x));
      fish = screenB(fish, fin * inside);
    }

    // ── 眼睛：頭側兩點較暗 ──────────────────────────────────────────
    for (int k = 0; k < 2; k++) {
      vec2 E = u_eyes[f * 2 + k];
      float de = length(p - E);
      float r = maxW * 0.15;
      fish *= 1.0 - 0.22 * smoothstep(r + aa * 1.5, r - aa * 1.5, de);
    }

#endif

#if WATER
    // 平時只留漫射光，讓魚身和水底共用同一道折光。
    float nearWater = 1.0 - localDepth;
    float light = smoothstep(0.17, 0.78, 0.65 * swell + 0.22 * fold + 0.3 * caustic);
    float density = (0.18 + 0.82 * nearWater) * (0.74 + 0.26 * veil);
    float diffuse = 0.54 + 0.36 * light + 0.11 * (1.0 - haze);
    v = screenB(v, density * (fish * diffuse + halo * (0.024 + 0.052 * fold)));

    // 俯視下的鏡面反射：將半向量投到魚背的切線與側向。
    // 只有弧面法線吻合的窄段會亮；波的斜率讓光沿著魚側移動。
    if (motion.y > 0.0 && bodyIn > 0.0) {
      vec2 H = vec2(${HALF_X}, ${HALF_Y});
      vec2 halfLocal = vec2(dot(dir, H), dot(nrm, H));
      float side = qy / bwMax;
      vec2 normal = vec2(0.62 * (qx - 0.58), 0.82 * side + 0.22 * motion.x);
      float tangent = arch * (1.0 - 2.0 * qx) - 2.0 * bend * qx * (1.0 - qx);
      normal.x -= tangent / L * normal.y;
      vec2 delta = normal - halfLocal + vec2(swell - 0.47, slope) * vec2(0.14, 0.26);
      vec2 skin = vec2(qx * 24.0 - side * side, side * 6.0 + qx * 2.0);
      float scale = noise(skin);
      delta.y += (scale - 0.5) * 0.13;
      // 先有一小片透亮的灰，迎光面足夠時才讀得到鱗片。深水只留柔光。
      float spreadLight = exp(-dot(delta * delta, vec2(10.0, 13.0)));
      float silver = exp(-dot(delta * delta, vec2(42.0, 46.0)));
      float incident = motion.y * nearWater * bodyIn * (0.72 + 0.38 * light);
      float facets = smoothstep(0.28, 0.8, scale);
      float exposure = incident * (0.42 * spreadLight + silver * (0.28 + facets) * (1.0 - haze));
      v = screenB(v, exposure / (1.0 + exposure));
    }
#else
    v = screenB(v, fish * dim);
#endif
  }

#if WATER
  // 高光保留暗紋，不把整片水面沖白。
  v = screenB(v, reflected);
  float rainSlope = dot(rain.xy, vec2(-0.48, 0.88));
  float rainLight = (0.21 + 0.79 * surface) * (0.76 + 0.48 * fold);
  v += ring + rainLight * (0.079 * rain.z + 0.027 * rainSlope);
  float grain = hash(gl_FragCoord.xy + mod(floor(t * 9.0), 64.0)) - 0.5;
  v += grain * (0.012 + 0.048 * sqrt(max(0.0, v)));
  vec3 gallery = vec3(12.0, 12.0, 11.0) / 255.0;
  gl_FragColor = vec4(mix(gallery, vec3(v), u_bright), 1.0);
#else
  v = screenB(v, ring);
  v *= u_bright;
  gl_FragColor = vec4(vec3(v), 1.0);
#endif
}
`;

// ── 決定性亂數（同種子＝同一池魚）──────────────────────────────────────
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bodyWidth(b: number, maxW: number) {
  const c = (x: number) => Math.min(Math.max(x, 0), 1);
  const ss = (e0: number, e1: number, x: number) => {
    const t = c((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const head = 0.48 + 0.52 * Math.sqrt(c(b / 0.26));
  return maxW * head * (1 - 0.78 * ss(0.34, 1, b));
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface Fish {
  x: number;
  y: number;
  heading: number;
  bank: number;
  reflecting: boolean;
  exposure: number;
  glint: number;
  alignment: number;
  target: number;
  speed: number;
  bodyLen: number;
  maxW: number;
  depth: number;
  depthRandom: () => number;
  pitchResponse: number;
  pitch: number;
  targetPitch: number;
  // 性格
  cruise: number; // 爆發強度
  restMin: number; // 滑行最短秒數
  restMax: number;
  wander: number; // 每次轉向的幅度
  // 節奏狀態
  thrustT: number; // >0＝正在擺尾加速
  restT: number; // 距下一次擺尾
  beat: number; // 擺尾相位
  amp: number; // 擺尾幅度（平滑）
  drive: number;
  yaw: number;
  wakeX: number;
  wakeY: number;
  wake: number;
  paddle: number; // 胸鰭划動相位
  chain: { x: number; y: number }[];
}

function createFish(rnd: () => number, i: number, aspect: number, scale = 1): Fish {
  const bodyLen = (0.1 + rnd() * 0.035 + (i === 0 ? 0.02 : 0)) * scale;
  const depth = i === 0 ? 0.05 : i === 1 ? 0.35 + rnd() * 0.2 : 0.7 + rnd() * 0.2;
  const heading = rnd() * Math.PI * 2;
  const x = (rnd() - 0.5) * aspect * 0.6;
  const y = (rnd() - 0.5) * 0.6;
  const seg = (bodyLen / TAIL_START) / (N - 1);
  const chain = Array.from({ length: N }, (_, k) => ({
    x: x - Math.cos(heading) * seg * k,
    y: y - Math.sin(heading) * seg * k,
  }));
  // 性格：0 號沉著、1 號愛繞、2 號懶。
  const persona = [
    { cruise: 0.2, restMin: 1.4, restMax: 3.2, wander: 0.7 },
    { cruise: 0.26, restMin: 0.8, restMax: 2.0, wander: 1.1 },
    { cruise: 0.16, restMin: 2.2, restMax: 4.5, wander: 0.5 },
  ][i % 3];
  return {
    x,
    y,
    heading,
    bank: 0,
    reflecting: false,
    exposure: 0,
    glint: 0,
    alignment: 1,
    target: heading,
    speed: 0.03,
    bodyLen,
    maxW: bodyLen * 0.21,
    depth,
    // 浮沉沿用原本兩次抽樣，之後各自取亂數，不消耗漫遊的序列。
    depthRandom: mulberry32(Math.floor(rnd() * 0x100000000)),
    pitchResponse: 1.1 + rnd() * 0.8,
    pitch: 0,
    targetPitch: 0,
    ...persona,
    thrustT: 0,
    restT: rnd() * 1.5,
    beat: rnd() * 6.28,
    amp: 0.3,
    drive: 0,
    yaw: 0,
    wakeX: x,
    wakeY: y,
    wake: 0,
    paddle: rnd() * 6.28,
    chain,
  };
}

/** 共用掛載：II（photogram）與 III（water）只差在水體與魚的上下沉浮。 */
export function mountPond(host: HTMLElement, ctx: SketchContext, water: boolean): SketchInstance {
  {
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
    if (!gl) throw new Error('[goldfish-pond-ii] 無法取得 WebGL context');

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error('[goldfish-pond-ii] shader 編譯失敗：' + log);
      }
      return sh;
    };
    const prog = gl.createProgram()!;
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, frag(water));
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('[goldfish-pond-ii] program 連結失敗：' + gl.getProgramInfoLog(prog));
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const U = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = U('u_res');
    const uTime = U('u_time');
    const uBright = U('u_bright');
    const uRain = U('u_rain');
    const uCount = U('u_count');
    const uSpine = U('u_spine[0]');
    const uFish = U('u_fish[0]');
    const uMotion = U('u_motion[0]');
    const uCurrent = U('u_current[0]');
    const uBound = U('u_bound[0]');
    const uFins = U('u_fins[0]');
    const uEyes = U('u_eyes[0]');
    const uRipple = U('u_ripple[0]');

    const dissolve = ctx.params.dissolve === true;
    // 雨只在水模式（III）；reduced-motion 下凍結的畫面不留雨痕。
    const rainOn = water && ctx.params.rain !== false && !ctx.reducedMotion ? 1 : 0;
    const seed = typeof ctx.params.seed === 'number' ? ctx.params.seed : 7;
    const textBand = typeof ctx.params.textBand === 'number' ? Math.min(Math.max(ctx.params.textBand, 0), 0.5) : 0;
    const wanted = typeof ctx.params.fish === 'number' ? ctx.params.fish : ctx.mobile ? 2 : 3;
    const count = Math.max(1, Math.min(MAX_FISH, Math.round(wanted)));
    // 水面每個像素都要算折射；大螢幕限制在約 1080p。
    const maxDpr = water ? Math.min(ctx.dpr, ctx.mobile ? 1.25 : 1.5) : Math.min(ctx.dpr, 2);

    let aspect = 1;
    function resize() {
      const { clientWidth, clientHeight } = host;
      const area = Math.max(1, clientWidth * clientHeight);
      const dpr = water ? Math.min(maxDpr, Math.sqrt(2_073_600 / area)) : maxDpr;
      const w = Math.max(1, Math.round(clientWidth * dpr));
      const h = Math.max(1, Math.round(clientHeight * dpr));
      aspect = w / h;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl!.viewport(0, 0, w, h);
      }
    }
    resize();

    const rnd = mulberry32(seed);
    // 手機直幅：魚身以畫面高為尺會顯得太大，縮至八成。
    const fishes = Array.from({ length: count }, (_, i) => createFish(rnd, i, aspect, ctx.mobile ? 0.8 : 1));
    // 沿用原本的隨機序列與游法；體態和浮沉不另外抽取漫遊用的亂數。
    const forms = [
      { width: 0.194, shoulder: 0.68, fan: 1.35, train: 1.12, stroke: 0.93 },
      { width: 0.231, shoulder: 0.57, fan: 0.93, train: 0.86, stroke: 1.07 },
      { width: 0.173, shoulder: 0.61, fan: 1.18, train: 1.02, stroke: 1.0 },
    ];
    if (water) {
      fishes.forEach((f, i) => {
        f.maxW = f.bodyLen * forms[i].width;
        f.depth = Math.max(0.1, f.depth);
        // 在可游區內起步，保留首頁原本的文字帶。
        const lift = Math.min(textBand * 0.85, 0.4 - f.y);
        f.y += lift;
        f.wakeY += lift;
        for (const point of f.chain) point.y += lift;
      });
    }
    (window as any).__pondIIFish = fishes; // 驗證用：可讀魚的位置與狀態

    // 每次發力可以沿原水層滑行，也可以延續或改變俯仰。接近水面與池底時逐漸回平。
    function choosePitch(f: Fish) {
      const impulse = f.depthRandom() * 2 - 1;
      const bias = 1.5 * (0.405 - f.depth);
      f.targetPitch = Math.abs(impulse) < 0.25 ? 0 : Math.max(-1, Math.min(1, 0.32 * f.pitch + impulse + bias));
    }

    function advanceDepth(f: Fish, dt: number, distance: number) {
      const response = f.pitchResponse * (0.45 + f.amp);
      f.pitch += (f.targetPitch - f.pitch) * (1 - Math.exp(-response * dt));
      const room = f.pitch > 0 ? 0.81 - f.depth : f.depth - 0.06;
      const travel = distance * (1 - 0.32 * Math.abs(f.bank));
      f.depth += f.pitch * travel * 1.26 * Math.min(1, room / 0.18);
    }

    // 每次進入迎光區只給一次機會。由身體朝向與側傾決定能接到多少光，
    // 短暫擦過只會微亮；兩段阻尼讓起落都沒有突角。
    let nextGlint = 3;
    function updateReflection(f: Fish, dt: number) {
      const root = f.chain[Math.round(TAIL_START * (N - 1))];
      const dx = f.x - root.x;
      const dy = f.y - root.y;
      const previous = f.alignment;
      f.alignment = Math.abs(dx * HALF_X + dy * HALF_Y) /
        (Math.max(Math.hypot(dx, dy), 1e-5) * Math.hypot(HALF_X, HALF_Y));
      if (previous >= 0.65 && f.alignment < 0.65 && simTime >= nextGlint &&
          f.depth < 0.54 && Math.abs(f.bank) > 0.11) {
        f.reflecting = true;
      }
      if (f.alignment > 0.68 || Math.abs(f.bank) < 0.045 || f.depth > 0.61) f.reflecting = false;
      if (f.reflecting) nextGlint = simTime + 5;
      const incidence = Math.max(0, 1 - (f.alignment / 0.65) ** 2);
      const light = f.reflecting ? incidence * (0.35 + 1.45 * Math.abs(f.bank)) : 0;
      f.exposure += (light - f.exposure) * (1 - Math.exp(-dt * 3.1));
      const response = f.exposure > f.glint ? 3.6 : 1.95;
      f.glint += (f.exposure - f.glint) * (1 - Math.exp(-dt * response));
      if (!f.reflecting && f.glint < 0.003) f.glint = 0;
    }

    // ── 行為模擬 ──────────────────────────────────────────────────────
    function step(dt: number) {
      const xMax = aspect / 2 - 0.1;
      const yMax = 0.5 - 0.1;
      const yMin = -0.5 + 0.1 + textBand; // 底部文字帶之上
      const yMid = (yMax + yMin) / 2;
      const yHalf = (yMax - yMin) / 2;
      for (const f of fishes) {
        // 節奏：擺尾加速 → 滑行減速。
        if (f.thrustT > 0) {
          f.thrustT -= dt;
          if (!water) f.speed += f.cruise * 1.6 * dt;
        } else {
          f.restT -= dt;
          if (f.restT <= 0) {
            f.thrustT = 0.35 + rnd() * 0.45;
            f.restT = f.restMin + rnd() * (f.restMax - f.restMin);
            f.target = f.heading + (rnd() - 0.5) * 2 * f.wander;
            if (water) {
              choosePitch(f);
              // 有些划水後只漂著，留一段比較長的停頓。
              if (f.restT > f.restMax * 0.91) f.restT += 2.8;
            }
          }
        }
        if (water) {
          const stroke = f.thrustT > 0 ? 1 : 0;
          f.drive += (stroke - f.drive) * (1 - Math.exp(-dt * (stroke ? 7 : 5)));
          f.speed += f.cruise * 1.48 * f.drive * dt;
        }
        f.speed -= f.speed * 0.85 * dt;
        f.speed = Math.max(f.speed, water ? 0.0015 : 0.008);

        // 轉向：漫遊目標＋邊界＋彼此分離，以向量合成。
        let sx = Math.cos(f.target);
        let sy = Math.sin(f.target);
        // 先看向滑行將抵達的位置。窄屏縮短預看距離，以免在中央來回修正。
        const ahead = water ? Math.min(f.speed * 0.9 + 0.014, 0.145) : 0;
        const tx = f.x + Math.cos(f.heading) * ahead;
        const ty = f.y - yMid + Math.sin(f.heading) * ahead;
        const ex = Math.abs(tx) - (xMax - (water ? Math.min(xMax * 0.52, 0.12) : 0.12));
        const ey = Math.abs(ty) - (yHalf - 0.12);
        if (ex > 0) sx -= Math.sign(tx) * ex * 14;
        if (ey > 0) sy -= Math.sign(ty) * ey * 14;
        for (const o of fishes) {
          if (o === f) continue;
          const dx = f.x - o.x;
          const dy = f.y - o.y;
          // 同一水層才側身相讓；相距較深時可以交疊，不強迫同步轉向。
          const dz = water ? (f.depth - o.depth) * 0.55 : 0;
          const d = Math.hypot(dx, dy, dz);
          if (d < 0.18 && d > 1e-4) {
            const k = (0.18 - d) * (water ? 7.5 : 6);
            sx += (dx / d) * k;
            sy += (dy / d) * k;
          }
          if (water && d < 0.26 && d > 1e-4) {
            // 預看短短一段滑行。相向時提前偏轉，平行或遠離時不拉扯。
            const vx = Math.cos(f.heading) * f.speed - Math.cos(o.heading) * o.speed;
            const vy = Math.sin(f.heading) * f.speed - Math.sin(o.heading) * o.speed;
            const approach = Math.max(0, -(vx * dx + vy * dy) / d);
            const pass = Math.tanh((dy * Math.cos(f.heading) - dx * Math.sin(f.heading)) / 0.04);
            const yieldTurn = pass * Math.min(1, approach * 5) * (0.26 - d) * 3;
            sx -= Math.sin(f.heading) * yieldTurn;
            sy += Math.cos(f.heading) * yieldTurn;
          }
        }
        const desired = Math.atan2(sy, sx);
        if (ex > 0 || ey > 0) {
          f.target = water ? f.target + wrapAngle(desired - f.target) * (1 - Math.exp(-dt * 3)) : desired;
        }
        const turnRate = f.thrustT > 0 ? 1.4 : 0.45;
        const diff = wrapAngle(desired - f.heading);
        let turn = Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
        if (water) {
          // 用角速度帶動身體。放鬆時仍能緩慢偏頭，急彎時先卸去一點前進力。
          const steering = Math.min(1, f.drive * 0.65 + f.speed * 4.2 + 4 * Math.max(0, ex, ey));
          const yaw = (0.24 + steering * 1.42) * Math.tanh(diff * 1.8);
          f.yaw += (yaw - f.yaw) * (1 - Math.exp(-dt * 5.6));
          turn = f.yaw * dt;
          f.speed *= Math.exp(-dt * (0.15 * f.yaw ** 2 + 5 * Math.max(0, ex, ey)));
        }
        f.heading += turn;
        // 側傾比轉向慢半拍，回正更緩，讓銀光在滑行初段才退去。
        const bank = turn / (1.4 * Math.max(dt, 1e-5));
        const response = Math.abs(bank) > Math.abs(f.bank) ? 6 : 2.4;
        f.bank += (bank - f.bank) * (1 - Math.exp(-dt * response));

        const oldX = f.x, oldY = f.y;
        const dx = Math.cos(f.heading) * f.speed * dt;
        const dy = Math.sin(f.heading) * f.speed * dt;
        // 靠近邊緣只衰減朝外的分量，轉回池內時自然恢復。
        const roomX = xMax - Math.sign(dx) * f.x;
        const roomY = yHalf - Math.sign(dy) * (f.y - yMid);
        f.x += dx * (water ? Math.tanh(Math.max(0, roomX) / 0.067) : 1);
        f.y += dy * (water ? Math.tanh(Math.max(0, roomY) / 0.067) : 1);
        f.x = Math.max(-xMax, Math.min(xMax, f.x));
        f.y = Math.max(yMin, Math.min(yMax, f.y));
        if (water) advanceDepth(f, dt, Math.hypot(f.x - oldX, f.y - oldY));

        // 擺尾：加速時快而大，滑行時慢而小。
        const thrusting = f.thrustT > 0;
        if (water) {
          const targetAmp = 0.08 + 0.78 * f.drive + 0.11 * Math.abs(f.bank);
          f.amp += (targetAmp - f.amp) * (1 - Math.exp(-dt * (targetAmp > f.amp ? 9 : 2.3)));
          f.beat += dt * 2 * Math.PI * (0.29 + 1.68 * f.drive + 2.6 * f.speed);
          f.paddle += dt * 2 * Math.PI * (0.40 + f.drive * 0.56 + 0.12 * Math.sin(f.beat * 0.23));
        } else {
          const targetAmp = thrusting ? 1 : 0.22;
          f.amp += (targetAmp - f.amp) * Math.min(1, dt * (thrusting ? 6 : 1.5));
          f.beat += dt * 2 * Math.PI * (thrusting ? 3.0 : 1.0);
          f.paddle += dt * 2 * Math.PI * 1.3;
        }

        // 脊椎鏈：跟隨頭的路徑（尾巴因此落後於身體＝長裙尾的二次運動），
        // 並限制相鄰節的彎折——身體硬、尾鰭軟。
        const seg = (f.bodyLen / TAIL_START) / (N - 1);
        f.chain[0].x = f.x;
        f.chain[0].y = f.y;
        let prevAng = f.heading + Math.PI;
        for (let k = 1; k < N; k++) {
          const a = f.chain[k - 1];
          const b = f.chain[k];
          let ang = Math.atan2(b.y - a.y, b.x - a.x);
          const lim = k / (N - 1) < TAIL_START ? 0.2 : 0.38;
          const dd = wrapAngle(ang - prevAng);
          if (Math.abs(dd) > lim) ang = prevAng + Math.sign(dd) * lim;
          b.x = a.x + Math.cos(ang) * seg;
          b.y = a.y + Math.sin(ang) * seg;
          prevAng = ang;
        }
        if (water) {
          const root = f.chain[Math.round(TAIL_START * (N - 1))];
          const follow = 1 - Math.exp(-dt * 3.5);
          f.wakeX += (root.x - f.wakeX) * follow;
          f.wakeY += (root.y - f.wakeY) * follow;
          const push = (1 - f.depth) ** 2 * (0.14 + 0.44 * f.amp + 0.42 * Math.min(f.speed / 0.15, 1));
          f.wake += (push - f.wake) * (1 - Math.exp(-dt * (push > f.wake ? 4 : 1.6)));
          if (!ctx.reducedMotion) updateReflection(f, dt);
        }
      }
    }

    // ── 打包 uniform ─────────────────────────────────────────────────
    const spine = new Float32Array(MAX_FISH * M * 2);
    const fishU = new Float32Array(MAX_FISH * 3);
    const current = new Float32Array(MAX_FISH * 3);
    const motion = new Float32Array(MAX_FISH * 4);
    const bound = new Float32Array(MAX_FISH * 3);
    const fins = new Float32Array(MAX_FISH * FIN_SLOTS * 4);
    const eyes = new Float32Array(MAX_FISH * 4);

    function pack() {
      fishes.forEach((f, i) => {
        // 繪製用脊椎＝模擬鏈經 Catmull-Rom 加密，再疊上向後傳遞的擺動波
        // （不寫回模擬，免得累積）。
        const ch = f.chain;
        const dense: { x: number; y: number }[] = [];
        for (let k = 0; k < M; k++) {
          const g = k / 2;
          const i1 = Math.min(Math.floor(g), N - 2);
          const h = g - i1;
          const P0 = ch[Math.max(i1 - 1, 0)];
          const P1 = ch[i1];
          const P2 = ch[i1 + 1];
          const P3 = ch[Math.min(i1 + 2, N - 1)];
          const cr = (a: number, b: number, c: number, d: number) =>
            0.5 * (2 * b + (-a + c) * h + (2 * a - 5 * b + 4 * c - d) * h * h + (-a + 3 * b - 3 * c + d) * h * h * h);
          dense.push({ x: cr(P0.x, P1.x, P2.x, P3.x), y: cr(P0.y, P1.y, P2.y, P3.y) });
        }
        const pts: { x: number; y: number }[] = [];
        for (let k = 0; k < M; k++) {
          const s = k / (M - 1);
          const a = dense[k];
          const b = dense[Math.min(k + 1, M - 1)];
          const c = dense[Math.max(k - 1, 0)];
          let tx = b.x - c.x;
          let ty = b.y - c.y;
          const tl = Math.hypot(tx, ty) || 1;
          tx /= tl;
          ty /= tl;
          const stroke = water ? forms[i].stroke : 1;
          const off = f.amp * f.bodyLen * 0.11 * stroke * Math.pow(s, 1.6) * Math.sin(f.beat - s * 5.5);
          const train = water ? (forms[i].train - 1) * Math.max(0, s - TAIL_START) * f.bodyLen / TAIL_START : 0;
          pts.push({ x: a.x - ty * off + tx * train, y: a.y + tx * off + ty * train });
          spine[(i * M + k) * 2] = pts[k].x;
          spine[(i * M + k) * 2 + 1] = pts[k].y;
        }

        // 沿脊椎取點與朝向（fwd＝朝頭）。
        const at = (s: number) => {
          const fi = s * (M - 1);
          const k = Math.min(Math.floor(fi), M - 2);
          const h = fi - k;
          const a = pts[k];
          const b = pts[k + 1];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const l = Math.hypot(dx, dy) || 1;
          return { x: a.x + (b.x - a.x) * h, y: a.y + (b.y - a.y) * h, fx: dx / l, fy: dy / l };
        };

        fishU.set([f.maxW, f.depth, f.bodyLen], i * 3);
        current.set([f.wakeX, f.wakeY, f.wake], i * 3);
        motion.set([f.bank, f.glint, forms[i].shoulder, forms[i].fan], i * 4);

        const mid = at(0.5);
        bound.set([mid.x, mid.y, (f.bodyLen / TAIL_START) * 0.62 + f.maxW * 2.2], i * 3);

        // 鰭：胸鰭划動（慢游時划得更多＝懸停的姿態），腹鰭較小較靜。
        const slow = 1 - Math.min(1, f.speed / 0.12);
        const reach = water ? 0.11 + 0.15 * slow + 0.06 * Math.abs(f.bank) : 0.12 + 0.3 * slow;
        const paddle = Math.sin(f.paddle) * reach;
        const finDefs = [
          { s: 0.11, side: 1, base: 2.05, len: 0.3, osc: paddle },
          { s: 0.11, side: -1, base: 2.05, len: 0.3, osc: -paddle },
          { s: 0.27, side: 1, base: 2.6, len: 0.19, osc: paddle * 0.3 },
          { s: 0.27, side: -1, base: 2.6, len: 0.19, osc: -paddle * 0.3 },
        ];
        finDefs.forEach((d, k) => {
          const P = at(d.s);
          // III 的身體是簡化單弧、會偏離脊椎：鰭根往內收，避免鰭在彎身時脫離身體。
          const w = bodyWidth(d.s / TAIL_START, f.maxW) * (water ? 0.45 : 0.8);
          const nx = -P.fy * d.side;
          const ny = P.fx * d.side;
          const heading = Math.atan2(P.fy, P.fx);
          const ang = heading + d.side * (d.base + (water ? d.side * d.osc : d.osc));
          fins.set([P.x + nx * w, P.y + ny * w, ang, f.bodyLen * d.len], (i * FIN_SLOTS + k) * 4);
        });

        const H = at(0.035);
        const ew = f.maxW * 0.56;
        eyes.set([H.x - H.fy * ew, H.y + H.fx * ew, H.x + H.fy * ew, H.y - H.fx * ew], i * 4);
      });
    }

    // ── 觸水：只在按下時。一圈細漣漪，附近的魚受驚加速離開。─────────
    let simTime = 0;
    const ripples = new Float32Array([0, 0, -1, 0, 0, -1]);
    let rippleSlot = 0;
    const onDown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return;
      const nx = (e.clientX - r.left) / r.width;
      const ny = (e.clientY - r.top) / r.height;
      if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return;
      const x = (nx - 0.5) * (r.width / r.height);
      const y = 0.5 - ny;
      ripples.set([x, y, simTime], rippleSlot * 3);
      rippleSlot = (rippleSlot + 1) % 2;
      for (const f of fishes) {
        const dx = f.x - x;
        const dy = f.y - y;
        const d = Math.hypot(dx, dy);
        if (d < 0.32) {
          f.target = Math.atan2(dy, dx);
          f.thrustT = 0.5 + (0.32 - d) * 2;
          if (water) choosePitch(f);
          f.restT = 1.5 + rnd() * 2;
        }
      }
    };
    if (!ctx.reducedMotion) window.addEventListener('pointerdown', onDown, { passive: true });

    function draw() {
      pack();
      const bright = dissolve ? Math.max(0, 1 - ctx.scroll.current * 1.1) : 1;
      gl!.uniform2f(uRes, canvas.width, canvas.height);
      gl!.uniform1f(uTime, simTime);
      gl!.uniform1f(uBright, bright);
      gl!.uniform1f(uRain, rainOn);
      gl!.uniform1f(uCount, count);
      gl!.uniform2fv(uSpine, spine);
      gl!.uniform3fv(uFish, fishU);
      if (water) {
        gl!.uniform4fv(uMotion, motion);
        gl!.uniform3fv(uCurrent, current);
      }
      gl!.uniform3fv(uBound, bound);
      gl!.uniform4fv(uFins, fins);
      gl!.uniform2fv(uEyes, eyes);
      gl!.uniform3fv(uRipple, ripples);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }

    // III 的靜態投影停在開場；II 沿用原本第 24 秒的構圖。
    const warmup = ctx.reducedMotion && !water ? 24 : 3;
    for (let k = 0; k < warmup * 30; k++) {
      step(1 / 30);
      simTime += 1 / 30;
    }
    if (ctx.reducedMotion) draw();

    // 調整 canvas 大小會清空畫面。靜態投影用相同的時間重畫，不啟動動畫。
    const ro = new ResizeObserver(() => {
      const previousAspect = aspect;
      resize();
      if (!ctx.reducedMotion) return;
      // 橫直切換時只平移，不拉伸魚身。
      for (const f of fishes) {
        const dx = f.x * (aspect / previousAspect - 1);
        f.x += dx;
        f.wakeX += dx;
        for (const point of f.chain) point.x += dx;
      }
      draw();
    });
    ro.observe(host);

    let raf = 0;
    let running = false;
    let last = 0;
    const FRAME = 1000 / 30; // 30fps：平靜的畫面不需要更快，也省電

    function loop(now: number) {
      if (!running) return;
      raf = requestAnimationFrame(loop);
      if (now - last < FRAME - 1) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      step(dt);
      simTime += dt;
      draw();
      (window as any).__pondIIFrames = ((window as any).__pondIIFrames || 0) + 1;
    }
    function start() {
      if (running || ctx.reducedMotion) return;
      running = true;
      last = performance.now() - FRAME;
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
  }
}

export const sketch: SketchModule = {
  mount(host: HTMLElement, ctx: SketchContext): SketchInstance {
    return mountPond(host, ctx, ctx.params.water === true);
  },
};

export default sketch;

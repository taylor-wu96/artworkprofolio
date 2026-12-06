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
// 水體模式（III，創作者 2026-12-06：「維持第一版在深層的海悠遊的感覺、朦朧，
// 但不要那麼躁動；第二版的魚游得比較好」）：
//   · 保留 v1 的水：帶水青的深黑、上亮下暗的深度、光從水面落下、懸浮微粒。
//   · 去掉 v1 的躁動：光不再是銳利的光網，而是放大、柔化、慢五倍的光暈；
//     微粒稀疏且只緩慢下沉；不灑漣漪。
//   · 朦朧：魚隔著水被看見——越深越被水色吞沒、越糊；身邊有一圈散射的微光；
//     折射比 II 大而慢（隔著會動的水看）。魚會緩慢地浮上、沉下，在霧裡出沒。

import type { SketchModule, SketchContext, SketchInstance } from './types';

const MAX_FISH = 3;
const N = 10; // 模擬用脊椎點數（頭 → 尾鰭末端）
const M = 2 * (N - 1) + 1; // 繪製用點數：Catmull-Rom 加密，彎處不見關節
const TAIL_START = 0.55; // 脊椎參數 s ∈ [0, 0.55) 為身體，[0.55, 1] 為尾鰭
const FIN_SLOTS = 4; // 每尾：左右胸鰭、左右腹鰭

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
uniform vec4  u_fish[${MAX_FISH}];     // x=maxW y=depth z=bodyLen w=unused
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
// 環的半徑上限（0.38 格）＋落點偏移（±0.12 格）不超出本格，故不需查鄰格。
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
  float w = 0.03 + ph * 0.05;                         // 波包隨擴散變寬
  float x = (r - ph * 0.38) / w;
  float env = (1.0 - ph) * (1.0 - ph) * smoothstep(0.0, 0.06, ph);
  float pack = exp(-x * x) * env;
  float splash = exp(-r * r / 0.0012) * smoothstep(0.07, 0.0, ph);   // 落下瞬間的一點亮
  return vec3((d / r) * sin(x * 2.4) * pack, max(cos(x * 2.4), 0.0) * pack + splash * 0.8);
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
    rain += rainLayer(p0, 0.20, 2.6, 0.42, 1.0);
    rain += rainLayer(p0 + 0.37, 0.12, 2.1, 0.32, 5.0) * 0.7;
  }
  vec2 rainOff = rain.xy * 0.009;
  p += rainOff;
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
  // ── 水體：帶水青的深黑，上方較透、往下沉暗（深度）─────────────────
  vec3 DEEP = vec3(0.016, 0.028, 0.031);
  vec3 LIFT = vec3(0.058, 0.092, 0.094);
  float depthG = smoothstep(-0.75, 0.7, p0.y);              // 1＝近水面
  float slow = fbm(p0 * 1.1 + vec2(t * 0.006, -t * 0.004));
  vec3 col = mix(DEEP, LIFT, depthG * 0.8 + (slow - 0.5) * 0.22);  // 底色只微微起伏（太大會像煙）

  // 潮濕的本體（創作者回饋：寬柔的光暈「一點潮濕的質地都沒有」）：
  // 回到 v1 的細光網——水面折射在水底與魚背上晃動的光——但比 v1 慢、比 v1 暗。
  // 整片光網先經一層液態流場扭曲，才有「隔著水」的濕。
  vec2 flow = vec2(fbm(p0 * 2.1 + vec2(t * 0.025, -t * 0.018)),
                   fbm(p0 * 2.1 + vec2(7.31 - t * 0.022, t * 0.02))) - 0.5;
  vec2 cp = (p0 + flow * 0.045 + rainOff * 1.6) * 4.0;
  float c1 = fbm(cp + vec2(t * 0.045, t * 0.032));
  float c2 = fbm(cp - vec2(t * 0.036, t * 0.05) + 3.7);
  float glow = pow(smoothstep(0.6, 1.0, 1.0 - abs(c1 - c2) * 2.6), 3.0);
  glow *= 0.35 + 0.65 * depthG;                            // 越深光網越淡
  vec3 LIGHT = vec3(0.50, 0.63, 0.60);
  col += LIGHT * glow * 0.16;

  // 斜斜落下的極淡光柱，往深處熄滅。
  float shaft = noise(vec2(p0.x * 2.4 + p0.y * 0.9 + t * 0.01, 0.5));
  col += vec3(0.22, 0.30, 0.30) * smoothstep(0.55, 0.95, shaft) * 0.025 * depthG;

  // 懸浮微粒：稀疏、緩慢下沉、帶景深——水是有厚度的。
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    float sc = mix(26.0, 14.0, fl);
    vec2 sp = p0 * sc + vec2(0.0, t * mix(0.18, 0.32, fl));
    vec2 cell = floor(sp);
    vec2 fr = fract(sp) - 0.5;
    float r = hash(cell + fl * 7.0);
    if (r > 0.8) {
      vec2 o = vec2(hash(cell + 1.3), hash(cell + 2.7)) - 0.5;
      float dd = length(fr - o * 0.7);
      float sz = mix(0.045, 0.09, fl);
      col += vec3(0.5, 0.6, 0.6) * smoothstep(sz, 0.0, dd) * mix(0.05, 0.08, fl) * (0.4 + 0.6 * depthG);
    }
  }

  vec3 PALE = vec3(0.78, 0.83, 0.81);                      // 魚：水下被沖淡的白
#endif

  for (int f = 0; f < ${MAX_FISH}; f++) {
    if (float(f) >= u_count) continue;
    vec3 B = u_bound[f];
    float bd = length(p - B.xy);
    if (bd > B.z) continue;

    vec4 F = u_fish[f];
    float maxW = F.x, depth = F.y;
#if WATER
    float aa = px * mix(1.8, 11.0, depth);           // 深處糊得多：霧裡的景深
#else
    float aa = px * mix(1.2, 5.0, depth);            // 深處較糊：水的景深
#endif
    float dim = mix(1.0, 0.52, depth);               // 深處較暗：光穿過的水較厚
    float halo = 0.0;

    float fish = 0.0;
#if WATER
    // 夢裡的魚（III・創作者 2026-12-06：「形體有點抽象、靠近第一版、有點看得出來，
    // 像在夢境裡；運動規則靠近第二版」）：只留輪廓——一團身體、一片尾，
    // 沒有眼、鰭與鰭條。邊緣以「魚身尺寸」為單位化開而非像素，
    // 像隔著夢看見的形狀：認得出是魚，說不出細節。游法仍是 II 的。
    //
    // 身體是**不彎的**蛋形（同 v1 的橢圓）：沿脊椎彎曲的身體會像蜈蚣、毛毛蟲
    // （創作者回饋）。身體整塊隨頭轉向，只有尾鰭沿脊椎鏈擺動、落後。
    // 形狀以「各部位覆蓋取聯集」計算，不靠最近點——換段處不留接縫。
    float soft = maxW * mix(0.2, 0.75, depth) + aa;

    // ── 身體：一條平順的弧，不是一節一節的鏈 ─────────────────────────
    // 創作者回饋：蛋形太胖、像原子彈；沿鏈彎曲又像蜈蚣。所以身體是
    // 「細長的柳葉」（約 3:1，同 v1 的比例），沿脊椎的整體曲度彎成單一弧線，
    // 向後漸收、與尾鰭同寬相接（沒有收腰），邊緣像墨在水裡慢慢暈動——介於虛實之間。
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
    float qy = dot(rel, nrm) - sag * 4.0 * qx * (1.0 - qx);  // 沿弧線拉直
    float bwMax = maxW * 0.78;
    float wRear = maxW * 0.34;                         // ＝尾鰭基部寬：身尾同寬相接
    float w;
    if (qx > 0.62) {
      float e = (qx - 0.62) / 0.46;                    // 吻端圓收（到 1.08）
      w = bwMax * sqrt(clamp(1.0 - e * e, 0.0, 1.0));
    } else {
      w = mix(wRear, bwMax, smoothstep(-0.05, 0.62, qx));
    }
    // 墨暈：邊緣以極慢的噪聲起伏（不是輪廓線，是霧的邊）。
    w *= 1.0 + 0.1 * (noise(p * 24.0 + vec2(t * 0.15, -t * 0.11)) - 0.5);
    float dy = abs(qy);
    float bodyIn = smoothstep(w + soft, w - soft * 0.5, dy) * smoothstep(-0.14, 0.02, qx) * smoothstep(1.1, 1.0, qx);
    float bthick = clamp(1.0 - dy / max(w, 1e-4), 0.0, 1.0);
    float bodyV = mix(0.32, 0.62, pow(bthick, 0.8)) * bodyIn;
    float bodyH = exp(-max(dy - w, 0.0) / (maxW * 2.0)) * smoothstep(-0.1, 0.1, qx) * smoothstep(1.3, 0.9, qx);

    // ── 尾：沿脊椎鏈（尾柄之後）的 v1 燕尾 ──────────────────────────
    // 尾段內取最近點（尾的彎度和緩，不會出接縫）；身與尾之間才取聯集。
    float td = 1e9, ts = 0.0;
    for (int j = ${Math.round(TAIL_START * (M - 1))}; j < ${M - 1}; j++) {
      vec2 a = u_spine[f * ${M} + j];
      vec2 b = u_spine[f * ${M} + j + 1];
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0);
      float d = length(pa - ba * h);
      if (d < td) { td = d; ts = (float(j) + h) / ${(M - 1).toFixed(1)}; }
    }
    float u = clamp((ts - TAIL_START) / (1.0 - TAIL_START), 0.0, 1.0);
    float tw = maxW * (0.34 + 1.25 * pow(u, 0.8));
    float yn = td / max(tw, 1e-4);
    float st = soft + tw * 0.25 * u;
    float tIn = smoothstep(tw + st, tw - st * 0.5, td);
    float fork = 0.28 * exp(-yn * yn / 0.14) * smoothstep(0.35, 0.8, u);
    float fade = 1.0 - smoothstep(0.55, 1.05, u + fork);
    float tailV = mix(0.32, 0.58, pow(clamp(1.0 - yn, 0.0, 1.0), 0.8)) * mix(1.0, 0.75, smoothstep(0.0, 0.5, u)) * tIn * fade;
    float tailH = exp(-max(td - tw, 0.0) / (maxW * 2.0)) * (1.0 - smoothstep(0.0, 0.7, u));

    fish = max(bodyV, tailV);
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
      float finV = 0.3 * (1.0 - 0.6 * smoothstep(0.3, 1.0, x)) * finIn;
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
    float haze = mix(0.12, 0.82, depth);             // 水把深處的魚吞進水色
    vec3 fc = mix(PALE, LIFT * 1.6, haze);
    fc += LIGHT * glow * 0.45 * (1.0 - haze);         // 光網在魚身上晃：濕的反光
    col = mix(col, fc, clamp(fish * (1.0 - haze * 0.85), 0.0, 1.0));
    col += fc * halo * 0.05 * (1.0 - haze);
#else
    v = screenB(v, fish * dim);
#endif
  }

#if WATER
  // 光在最上面：光網也在魚背上晃——魚是在水裡，不是貼在水上（濕的關鍵）。
  col += LIGHT * glow * 0.05;
  col += vec3(0.5, 0.6, 0.6) * ring * 0.6;
  // 雨的漣漪在最上層（水面在魚之上）：迎光的一側微亮、背光的一側微暗，加一線細細的波峰。
  float rainShade = dot(rain.xy, vec2(-0.42, 0.91));
  col += vec3(0.46, 0.56, 0.55) * (rainShade * 0.045 + rain.z * 0.085);
  // 四周沉入更深的水（不是暗角裝飾，是視野邊緣的深度）。
  col *= 1.0 - 0.32 * smoothstep(0.35, 1.05, length(p0 * vec2(0.75, 1.0)));
  // 下潛：捲動時沉回暗房的黑（與頁面底色銜接，不留接縫）。
  vec3 GALLERY = vec3(0.063, 0.067, 0.063);
  gl_FragColor = vec4(mix(GALLERY, col, u_bright), 1.0);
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
  target: number;
  speed: number;
  bodyLen: number;
  maxW: number;
  depth: number;
  depthBase: number; // 水體模式：在霧裡緩慢浮沉的中心深度
  depthPhase: number;
  depthRate: number;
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
    target: heading,
    speed: 0.03,
    bodyLen,
    maxW: bodyLen * 0.21,
    depth,
    depthBase: depth,
    depthPhase: rnd() * 6.28,
    depthRate: (2 * Math.PI) / (38 + rnd() * 30), // 一次浮沉約 38–68 秒
    ...persona,
    thrustT: 0,
    restT: rnd() * 1.5,
    beat: rnd() * 6.28,
    amp: 0.3,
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
    // 水體模式本身是朦朧的：不需要視網膜解析度，降解析換省電（魚緣本就化開）。
    const dpr = water ? Math.min(ctx.dpr, ctx.mobile ? 1.25 : 1.5) : Math.min(ctx.dpr, 2);

    let aspect = 1;
    function resize() {
      const w = Math.max(1, Math.round(host.clientWidth * dpr));
      const h = Math.max(1, Math.round(host.clientHeight * dpr));
      aspect = w / h;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl!.viewport(0, 0, w, h);
      }
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const rnd = mulberry32(seed);
    // 手機直幅：魚身以畫面高為尺會顯得太大，縮至八成。
    const fishes = Array.from({ length: count }, (_, i) => createFish(rnd, i, aspect, ctx.mobile ? 0.8 : 1));
    (window as any).__pondIIFish = fishes; // 驗證用：可讀魚的位置與狀態

    // ── 行為模擬 ──────────────────────────────────────────────────────
    function step(dt: number) {
      if (water) {
        // 浮上、沉下：在霧裡出沒，深度決定被水色吞沒多少。
        for (const f of fishes) {
          const d = f.depthBase + 0.3 * Math.sin(simTime * f.depthRate + f.depthPhase);
          f.depth = Math.min(0.95, Math.max(0.02, d));
        }
      }
      const xMax = aspect / 2 - 0.1;
      const yMax = 0.5 - 0.1;
      const yMin = -0.5 + 0.1 + textBand; // 底部文字帶之上
      const yMid = (yMax + yMin) / 2;
      const yHalf = (yMax - yMin) / 2;
      for (const f of fishes) {
        // 節奏：擺尾加速 → 滑行減速。
        if (f.thrustT > 0) {
          f.thrustT -= dt;
          f.speed += f.cruise * 1.6 * dt;
        } else {
          f.restT -= dt;
          if (f.restT <= 0) {
            f.thrustT = 0.35 + rnd() * 0.45;
            f.restT = f.restMin + rnd() * (f.restMax - f.restMin);
            f.target = f.heading + (rnd() - 0.5) * 2 * f.wander;
          }
        }
        f.speed -= f.speed * 0.85 * dt; // 水的阻力：滑行逐漸慢下
        f.speed = Math.max(f.speed, 0.008); // 幾乎靜止時仍有一點漂

        // 轉向：漫遊目標＋邊界＋彼此分離，以向量合成。
        let sx = Math.cos(f.target);
        let sy = Math.sin(f.target);
        const ex = Math.abs(f.x) - (xMax - 0.12);
        const ey = Math.abs(f.y - yMid) - (yHalf - 0.12);
        if (ex > 0) sx -= Math.sign(f.x) * ex * 14;
        if (ey > 0) sy -= Math.sign(f.y - yMid) * ey * 14;
        for (const o of fishes) {
          if (o === f) continue;
          const dx = f.x - o.x;
          const dy = f.y - o.y;
          const d = Math.hypot(dx, dy);
          if (d < 0.18 && d > 1e-4) {
            const k = (0.18 - d) * 6;
            sx += (dx / d) * k;
            sy += (dy / d) * k;
          }
        }
        const desired = Math.atan2(sy, sx);
        if (ex > 0 || ey > 0) f.target = desired;
        const turnRate = f.thrustT > 0 ? 1.4 : 0.45; // 擺尾時才轉得動
        const diff = wrapAngle(desired - f.heading);
        f.heading += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));

        f.x += Math.cos(f.heading) * f.speed * dt;
        f.y += Math.sin(f.heading) * f.speed * dt;
        f.x = Math.max(-xMax, Math.min(xMax, f.x));
        f.y = Math.max(yMin, Math.min(yMax, f.y));

        // 擺尾：加速時快而大，滑行時慢而小。
        const thrusting = f.thrustT > 0;
        const targetAmp = thrusting ? 1 : 0.22;
        f.amp += (targetAmp - f.amp) * Math.min(1, dt * (thrusting ? 6 : 1.5));
        f.beat += dt * 2 * Math.PI * (thrusting ? 3.0 : 1.0);
        f.paddle += dt * 2 * Math.PI * 1.3;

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
      }
    }

    // ── 打包 uniform ─────────────────────────────────────────────────
    const spine = new Float32Array(MAX_FISH * M * 2);
    const fishU = new Float32Array(MAX_FISH * 4);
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
          const off = f.amp * f.bodyLen * 0.11 * Math.pow(s, 1.6) * Math.sin(f.beat - s * 5.5);
          pts.push({ x: a.x - ty * off, y: a.y + tx * off });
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

        fishU.set([f.maxW, f.depth, f.bodyLen, 0], i * 4);

        const mid = at(0.5);
        bound.set([mid.x, mid.y, (f.bodyLen / TAIL_START) * 0.62 + f.maxW * 2.2], i * 3);

        // 鰭：胸鰭划動（慢游時划得更多＝懸停的姿態），腹鰭較小較靜。
        const slow = 1 - Math.min(1, f.speed / 0.12);
        const paddle = Math.sin(f.paddle) * (0.12 + 0.3 * slow);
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
          const ang = heading + d.side * (d.base + d.osc);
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
      gl!.uniform4fv(uFish, fishU);
      gl!.uniform3fv(uBound, bound);
      gl!.uniform4fv(uFins, fins);
      gl!.uniform2fv(uEyes, eyes);
      gl!.uniform3fv(uRipple, ripples);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }

    // reduced-motion：先以固定步長模擬一段時間，凍結成一張構圖完整的投影。
    if (ctx.reducedMotion) {
      for (let k = 0; k < 24 * 30; k++) {
        step(1 / 30);
        simTime += 1 / 30;
      }
      draw();
    } else {
      // 開場先游一小段，避免第一幀所有魚都是筆直的。
      for (let k = 0; k < 90; k++) {
        step(1 / 30);
        simTime += 1 / 30;
      }
    }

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

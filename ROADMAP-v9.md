# ROADMAP v9 —《一種黑，三把尺》One Black, Three Rulers

> 2026-07-03 · PM/設計策略 · 受眾：**沒有審美直覺也能照做的實作 agent**＋創作者本人。
> 前作：[ROADMAP-v8-grammar.md](ROADMAP-v8-grammar.md)（P0–P4 全數完結：觀看文法九法、兩階層影像集、
> 節奏/字級 token 遷移 ↓96%、B4 放映抬升、grammar.spec）。母文件：[DESIGN.md](DESIGN.md) §十一。
> 本輪訴求（創作者 2026-07-03）：全站間距、元素互動、行距、字重、兩房主色調——
> **微觀校準**。v8 管的是「塊與塊的關係」；v9 管「字與字、色與色、毫秒與毫秒」。
> 參照站補充萃取：Marian Goodman（近白 #F5F5F5 底・**炭黑 #1A1A1A 文字（非純黑）**・
> 行距 1.5–1.8・節距 60–100px・互動靠字重不靠裝飾）；其餘六站沿用 v7/v8 已萃取結論。

---

## 〇、盤點結果 —— 五個真實病灶（先驗屍，不做表面功夫）

實測程式碼（grep 全站 CSS/.astro/.ts/.jsx），按嚴重度排序：

### 病灶 1：亮房的「墨」其實是中灰（★最重）
`--ink: #0f0f0ecd`（[tokens.css:8](src/styles/layers/tokens.css)）帶 alpha `cd`（80.4%）。
合成到紙上：`0f0f0e × 0.804 + f4f4f2 × 0.196 ≈ #3c3c3b`——**亮房主文字實際是
中灰，不是墨**。對比 ≈7.6:1（可讀但軟）。DESIGN §8.1 宣稱「亮房長文對比＝實墨」已跳票；
且 alpha 墨疊在不同底色上會漂移（半透明色的合成結果依底而變＝不可控的階）。
Marian Goodman 的文字是 **#1A1A1A 實色炭黑**（對比 ~15:1）——這才是「安靜的貴」。

### 病灶 2：兩種黑並存（一冷一暖）
`--gallery: #101110`（token，微綠冷黑）vs **`#0c0c0b`（微暖黑）硬編碼 8 處**：
放映層基色（media.css ×4）、影像集 hero 遮罩（post 頁 rgba(12,12,11)）、
[Hero3D.jsx](src/components/Hero3D.jsx) 背景與霧、[room-veil.ts](src/scripts/room-veil.ts)、
theme-color meta。**同一座館、兩種色溫的黑**——頁面表面與放映/3D/轉場層不同黑，
這就是「暗色主色調不協調」的物理來源。DESIGN §4.1 寫的是 #0c0c0b，token 卻是
#101110（文件與實作分裂）。

### 病灶 3：行距 15 種、無尺
`1 / 1.04 / 1.05 / 1.1 / 1.18 / 1.2 / 1.25 / 1.3 / 1.4 / 1.5 / 1.55 / 1.7 / 1.75 / 1.8 / 1.85`。
行距是「字的呼吸」，15 種＝每段各喘各的（v7 對間距的批評，原樣適用於行距）。
且 CJK 需要比拉丁更鬆的行距——現值多為西文慣性。

### 病灶 4：字距 18 種、字重 6 種寫法
字距從 -0.015em 到 0.3em 共 18 檔（含 CJK 不宜的負字距殘留）；
字重 300/500/600 硬寫繞過 token 梯（`--fw-*` 已存在卻未被全用）。

### 病灶 5：比例失衡的具名元素
- **Newsletter 訂閱框**：標題吃 `--title-display` 檔＝與「作品檔案」立面大標同級。
  服務性元素與策展宣言同重＝權重謊言（v5 十問：它賺得這個字級嗎？沒有）。
- 互動時長 3 處硬寫漏網（0.22s ×2 reticle snap、0.6s ×1 writings）。

---

## 一、法律增補（進 DESIGN §十一）

- **L10 一種黑（色的一體性）**：每個房間恰一個表面色、一個墨色——**黑只有一個、
  白只有一個、綠只有兩個亮度**（--life/--life-dark）。一切色值只經 token；
  中間階只經 `color-mix` 從這五個原色推導。**禁止 alpha 原色**（半透明合成依底漂移
  ＝不可控）；透明度只准出現在 color-mix 的刻意混階。跨介質（WebGL/JS/meta）讀不到
  CSS 變數者，以同數字寫死＋「諧波鎖定」註解（同 --pulse 前例）。
- **L11 三把尺（字的度量）**：行距、字距、字重各收斂為一把尺，只准取尺上的檔：
  - **行距尺（5 檔）**：`--leading-display 1.15`（大標，CJK 安全下限）／
    `--leading-title 1.3`（題名/標頭）／`--leading-ui 1.55`（介面）／
    `--leading-caption 1.7`（圖說/註）／`--leading-read 1.85`（長文）。
  - **字距尺（5 檔＋0）**：`--track-title 0.012em`（既有）／`--track-hair 0.04em`／
    `--track-ui 0.08em`／`--track-label 0.14em`／`--track-wide 0.24em`。
    **CJK 禁負字距**（負值是拉丁 kerning 慣性；漢字方塊負距＝擠壓）。
  - **字重梯（4 檔）**：`--fw-light 300`（暗房展示大標）／`--fw-regular 400`／
    `--fw-medium 500`（介面標籤）／`--fw-semibold 600`（亮房標頭）。禁止裸數字。

---

## 二、Phases（規格／禁止／驗收全數值化）

### C0 · 一種黑＋實墨（半天・全站最有感的一刀）

【規格】
1. **黑統一到 `#0c0c0b`**（PM 拍板，理由：①DESIGN 文件原案即此值 ②放映/3D/veil
   等沉浸面已全是它，改 token 一處 vs 改硬編碼八處 ③它更深——Todd Hido 的黑
   要沉得住）。`--gallery: #101110 → #0c0c0b`；media.css 四處硬編碼改
   `var(--gallery)`；post 頁遮罩 rgba(12,12,11,·) 改 `color-mix(in oklab,
   var(--gallery) N%, transparent)`；[room-veil.ts](src/scripts/room-veil.ts) 改
   執行期 `getComputedStyle` 讀 token（JS 不再存色值）；Hero3D／theme-color
   維持字面值＋「諧波鎖定 #0c0c0b」註解（WebGL/meta 讀不到 var）。
2. **墨實色化**：`--ink: #0f0f0ecd → #1a1a18`（實色軟炭，Marian Goodman 級；
   略暖的炭而非純黑——「紙上的墨」不是「螢幕的 #000」）。墨階 70/45/15 由
   color-mix 自動重推。
3. 亮房表面 `--paper #f4f4f2` 不動（已是參照站的近白緞面）；綠雙亮度不動（識別核心）。

【禁止】新增任何第六個原色；JS/JSX 裡出現無註解的色值。
【驗收】全站 grep 無 `#101110`；`#0c0c0b` 僅存於 tokens＋兩處諧波鎖定註解點；
亮房正文對比 ≥12:1（preview_eval 實測 computed color）；兩房各頁截圖無「異色黑」接縫
（放映開啟時背景與頁面同黑）。

### C1 · 三把尺落地（行距/字距/字重全站遷移）

【規格】tokens.css 立 L11 三把尺 → 全站遷移對照表（就近取檔）：
- 行距：`1/1.04/1.05/1.1 → --leading-display`；`1.18(--title-lead)/1.2/1.25/1.3 →
  --leading-title`（`--title-lead` 別名保留指向新 token）；`1.4/1.5/1.55 →
  --leading-ui`；`1.7/1.75 → --leading-caption`；`1.8/1.85 → --leading-read`。
- 字距：`0.01/0.02/0.03/0.04 → --track-hair`；`0.06/0.08/0.1 → --track-ui`；
  `0.12/0.14/0.16 → --track-label`；`0.2/0.3 → --track-wide`；
  **負值（-0.005/-0.01/-0.015）→ 0 或 --track-title**（CJK 禁負）。
- 字重：`300 → --fw-light`；`500 → --fw-medium`；`600 → --fw-semibold`；
  `.brand` 600 → `--fw-semibold`。
【禁止】為遷移而改變語意角色（只換值來源，不換層級）；一次改多頁不驗證。
【驗收】行距獨特值 ≤5、字距 ≤6（含 0）、字重全 token（grep 驗證）；
CJK 頁面無負字距（computed letterSpacing ≥0）；`test:visual` 逐頁 diff 人工過目一次。

### C2 · 具名比例修正（元素與元素的協調）

【規格】（每條引用法律）
1. **Newsletter 降權**（L2/十問）：標題 `--title-display → --step-1`＋
  `--fw-medium`；區塊上下距 `--rhythm-c → --rhythm-b`；lede 縮 caption 檔。
  訂閱框是服務台，不是展廳。
2. **圖說群內距校準**（L4）：`.gallery-cell__info` gap 0.35rem、`.cs-cell` 遺留樣式
   清理；圖說群（題名+日期）內距 : 圖說到下一塊 ≥ 1:2.5（群要讀作一件事）。
3. **hero 落地文字**（C2 遺留）：`.hero__title` 行距 1.04 → `--leading-display`；
   `.hero__sub` 字距入尺。
【驗收】preview_eval 量測：圖說群內距/群外距 ≥2.5；Newsletter 標題 computed
font-size ≤ section 大標 × 0.62（L2 主從）；hero 文字塊量測合尺。

### C3 · 互動微節奏（毫秒的一致性）

【規格】
1. 漏網時長入 token：`--dur-snap: 0.22s`（reticle 收框專用）；writings 硬寫
   `0.6s ease → var(--dur) var(--ease)`。
2. **hover 進出不對稱**（參照站的「高級感」微物理）：進場 `--dur-fast 0.4s`、
   退場 `--dur 0.6s`——手指離開後餘溫慢慢退，像顯影液的殘留。實作：base hover
   規則寫退場時長，`:hover` 寫進場時長。適用：nav 下緣、圖錄題名轉綠、
   B3 顯影微升、post-nav 箭頭。reduced-motion 全滅（既有全域規則已保證）。
3. focus-visible 環偏移統一（現 3px）＋暗房環色驗對比 ≥3:1。
【禁止】新增任何 hover 位移/縮放（L6/L7：顯影不移動）；新 easing 曲線。
【驗收】transition 時長 grep 全 token；hover 進 0.4s／出 0.6s（computed 抽查）；
grammar.spec 增補「interaction: 時長只准 token 檔」斷言（讀 computed transitionDuration
∈ {0.4, 0.6, 1.5, 0.22}s）。

### C4 · 治理（隨手）

- lint 擴充三條 WARN：`line-height:` 裸值（非 var/1 例外）、`letter-spacing:` 裸值、
  `font-weight:` 裸數字。基線記錄 → 應為 0（C1 遷移完才開）。
- grammar.spec 增補：L10（頁面 body 背景 ＝ 放映層背景，色值相等）、L11（行距/字距
  獨特值計數上限）。
- 全量 `test:visual:update` 重生（C0 動全站色、C1 動全站字——刻意改版）。

---

## 三、優先序（PM 拍板）

| 序 | 項目 | 為什麼 |
|---|---|---|
| 1 | **C0 一種黑＋實墨** | 兩房主色調的根治；改動最小、感受最大（亮房從灰變墨、暗房黑合一） |
| 2 | **C1 三把尺** | 行距/字距/字重的系統化——「字與字的關係」是本輪主訴求 |
| 3 | **C2 具名比例** | Newsletter 降權等實名修正，直接治「比例不夠協調」 |
| 4 | **C3 互動微節奏** | hover 進出不對稱＝最後一哩的精緻 |
| 5 | **C4 治理** | 三把尺與一種黑固化為 lint＋spec，永不回退 |

---

## 四、DoD（延續 v8 十一問＋數值驗收）

> **12. 這個值在尺上嗎？不在，是尺缺一檔（先修法），還是手滑（改到最近的檔）？**
>
> 重申：v8 第十一問（工藝而非儀器）、L2 果斷對比、L9 易用性底線；
> 每 phase：`lint:design` 0 error＋`grammar.spec` 綠＋受影響 baseline 重生＋
> 兩房/手機/導覽過去三條；C0/C1 屬刻意改版，全量 `test:visual:update`。

---

## 五、決策紀錄

| 日期 | 版本 | 關鍵決策 |
|---|---|---|
| 2026-07-03 | v9 | 建立 v9《一種黑，三把尺》。盤點五病灶：①`--ink` 帶 alpha `cd`→亮房主文字實為 #3c3c3b 中灰（「實墨」承諾跳票）②兩種黑並存（token #101110 冷 vs 硬編碼八處 #0c0c0b 暖＝暗色調不協調的物理來源）③行距 15 種無尺 ④字距 18 種＋CJK 負字距殘留、字重 6 種寫法 ⑤Newsletter 與立面大標同權重。立 L10（一種黑：五原色、禁 alpha 原色、跨介質諧波鎖定）與 L11（三把尺：行距 5 檔/字距 5 檔/字重 4 檔、CJK 禁負字距）。拍板：黑統一 #0c0c0b（DESIGN 原案、沉浸面已用、更深）；墨實色化 #1a1a18（Marian Goodman 級炭黑）；hover 進出不對稱（進 0.4s 出 0.6s＝顯影殘留）。Phases C0→C4。 |

# ROADMAP v10 —《一縫一主》One Gap, One Owner

> 2026-07-04 · PM/設計策略 · 受眾：**沒有審美直覺也能照做的實作 agent**＋創作者本人。
> 前作：[ROADMAP-v9.md](ROADMAP-v9.md)（一種黑／三把尺，已完結）。母文件：[DESIGN.md](DESIGN.md) §十一。
> 本輪訴求（創作者 2026-07-04）：全頁面間距校準——有些元素沒 padding、有些縫過寬
> （Section Title→影像）、有些太窄；放映「序列/總覽」控制壓到影像。
> 參照沿用 v7–v9 已萃取結論（Marian Goodman：節距 60–100px、元件內距 16–24px 一致；
> viewing room：影像的沉默由「可預測的縫」構成——**縫的美不在大小，在可預測**）。

---

## 〇、盤點結果 —— 三個真實病灶（grep/實測為證）

### 病灶 A：接縫雙擁有者（「Section Title 跟圖片距離過寬」的物理來源）
標頭自帶 `padding-block: var(--rhythm-b)`（上下各 2.4–4rem），內容塊**又**自帶
`margin-top: var(--rhythm-c)`（4.5–7.5rem）——兩個擁有者疊加：

| 頁 | 接縫組成 | 實際總距 | 判定 |
|---|---|---|---|
| /gallery 標頭→hero | head 底 b ＋ flow 頂 c | **6.9–11.5rem** | 過寬（創作者體感命中） |
| / 首頁標頭→年份 | head 底 b ＋ year-marker 頂 b | 4.8–8rem | 雙擁有、值不一致 |
| /about 標頭→內容 | head 底 b ＋ grid 頂 page-top | 4.9–10rem | 雙擁有、第三種值 |
| 影像集內頁 序列前 | filemeta 底 b ＋ plates 頂 c | 6.9–11.5rem | 過寬 |

**同站四種接縫總距**＝縫不可預測＝比例不協調的根源。

### 病灶 B：放映頂部無保留區（「序列/總覽壓到影像」）
`.pjx__stage` 底部有 `--pjx-chrome-h` 保留區（v4-A1 前例），**頂部只有
clamp(1rem,4vw,3rem)**——而頂部 chrome（序列/總覽切換＋關閉鈕，含 44px 命中區）
高 ≈4.4rem＋safe-area。直幅影像必然延伸進控制字元底下；影像色彩多元時可讀性劣化。

### 病灶 C：微間距層無尺（「有些太窄」）
硬編碼 rem 垂直間距 **30＋處**未進尺：`0.4/0.5/0.6/0.7/0.8/0.9/1` 家族（圖說到影像、
題名到日期等微縫）在 `--rhythm-a`（0.9–1.4）之下無檔可取；`1.5/1.6/2/3rem` 家族
落在 a 與 b（2.4–4）之間的 **L2 禁區**。lint 目前只掃 vh、不掃 rem 裸值＝盲區。

---

## 一、法律增補（進 DESIGN §十一）

- **L12 一縫一主（2026-07-04 立法）**：任何兩個相鄰區塊之間的垂直縫隙，**只准一個
  擁有者**。方向全站統一：**縫屬於下方元素的 margin-top**；標頭類（section-head、
  filemeta 等「上文」）的 padding-bottom 一律歸零。標頭→內容的縫**一律＝
  `--rhythm-c`**（章節停頓，單一值，全站可預測）。禁止 padding-bottom＋margin-top
  疊加成不可預測的總距。**縫的美不在大小，在可預測。**
- **L13 chrome 不壓影像（放映保留區）**：放映舞台上下各有 chrome 保留帶
  （頂 `--pjx-top-h`、底 `--pjx-chrome-h` 既有）——影像永不延伸到控制字元底下。
  不用 scrim 解（scrim＝在影像上疊東西，L7 不疊字的精神）；用**保留區**解
  （影像的界就是它的畫框）。
- **L4 補檔**：`--rhythm-i: clamp(0.4rem, 1vh, 0.7rem)`（微縫：圖說↔影像、題名↔日期
  等**同一件事內部**的呼吸）。i→a 比 ≈2.0–2.25 ✓ L2。四檔全尺：i＜a＜b＜c。

---

## 二、Phases（規格／禁止／驗收全數值化）

### S0 · 立法＋lint 盲區補上（半小時）
- L12/L13/L4 補檔寫進 DESIGN §十一＋決策行。
- tokens.css 立 `--rhythm-i`。
- lint 擴充：垂直 margin/padding 出現**裸 rem 值**（非 var）→ WARN「縫應走 rhythm 尺
  （L4/L12）」。基線記錄（預期 30+），S2 清零。
- 【驗收】lint 跑通、新 WARN 數為 S2 基線。

### S1 · 接縫歸一（治病灶 A ★創作者體感的主訴）
【規格】
1. `section-head` → `padding-block: var(--rhythm-b) 0`（標頭吐出縫的擁有權）。
2. 內容塊統一 `margin-top: var(--rhythm-c)`：gallery-flow（已是）、
   `.archive`（新增；首個 year-marker `padding-top: 0`——線仍在、縫歸一）、
   about-grid（`padding-block: var(--page-top)` → `margin-top: var(--rhythm-c)`＋
   底部 padding 另計）、writings essay-list、themes/series 索引、404、empty 態。
3. 接縫值拍板＝**c（4.5–7.5rem）**：比現況 gallery 的 b+c 收窄 ~35%、比首頁 b+b
   略放寬——全站歸一。
【禁止】任何內容塊再帶 padding-top 與 margin-top 並用；任何標頭再帶 padding-bottom。
【驗收】preview_eval 量測五個頁型（/、/gallery、/writings、/about、post-gallery）：
標頭最後一行字基線 → 內容第一個視覺元素頂緣的距離，**全站同值 ±4px**（clamp 同參數）。

### S2 · 微間距遷移（治病灶 C）
【規格】就近取檔對照：`0.35–0.8rem → --rhythm-i`；`0.9–1.2rem → --rhythm-a`；
`1.5/1.6rem → --rhythm-a`（收緊——它們是組內距，誤植成中距）；`2/3rem → --rhythm-b`；
inline style 的三處（404 標題、about CV 標籤、themes lede）一併入尺。
特例保留（註記 L4 例外）：`padding-top: 0.1rem`（光學對齊）、`0.2rem`（基線微調）
——光學微調不是節奏，≤0.25rem 者豁免。
【驗收】lint 裸 rem WARN → ≤3（豁免者）；`test:visual` diff 逐頁過目。

### S3 · 放映頂部保留區（治病灶 B）
【規格】media.css 立 `--pjx-top-h: calc(env(safe-area-inset-top, 0px) + 4.4rem)`；
`.pjx__stage` `padding-top: var(--pjx-top-h)`（對稱於底部 --pjx-chrome-h 前例）。
zoom 態不受限（放大本就允許溢出）。單張（data-single）無 views 仍有 close ——同帶。
【禁止】scrim 蓋圖；縮小 chrome 字級來「讓」空間。
【驗收】preview_eval：開放映、載入最高直幅影像，`img.top ≥ views.bottom + 8px`
且 `img.bottom ≤ chrome.top − 8px`；手機 swipe/拖曳關閉不受影響；grammar.spec 固化。

### S4 · 治理
- grammar.spec 增補：①接縫一致性（五頁型標頭→內容距同值 ±4px）②L13 保留區斷言。
- 全量 `test:visual:update`（S1/S2 動全站縫——刻意改版）＋讀 baseline 藝術家目視。

---

## 三、優先序（PM 拍板）

1 → S0 立法（半小時）；2 → S1 接縫歸一（主訴、最有感）；3 → S3 放映保留區
（獨立、小、直接治壓圖）；4 → S2 微間距（量大但機械）；5 → S4 固化。

---

## 四、DoD（延續十二問，加一條）

> **13. 這道縫有幾個擁有者？（答案必須是一）它的值可預測嗎？（同類縫全站同值）**

---

## 五、決策紀錄

| 日期 | 版本 | 關鍵決策 |
|---|---|---|
| 2026-07-04 | v10 | 建立 v10《一縫一主》。盤點三病灶：①接縫雙擁有者（標頭 padding-bottom＋內容 margin-top 疊加＝同站四種標頭→內容總距 4.8–11.5rem，Section Title→影像過寬的物理來源）②放映頂部無保留區（底有 --pjx-chrome-h 頂只有 1–3rem，序列/總覽與 close 壓直幅影像）③微間距層無尺（30+ 處裸 rem；1.5–2rem 落 L2 禁區；lint 只掃 vh 的盲區）。立 L12（一縫一主：縫屬下方 margin-top、標頭 padding-bottom 歸零、標頭→內容一律 rhythm-c——縫的美不在大小在可預測）、L13（chrome 不壓影像：保留區不 scrim）、L4 補 --rhythm-i 微縫檔（0.4–0.7rem）＋光學微調 ≤0.25rem 豁免。Phases S0–S4。 |

# ROADMAP v8 —《觀看的文法》The Grammar of Seeing

> 2026-07-02 · PM/設計策略 · 受眾：**沒有審美直覺也能照做的實作 agent**＋創作者本人。
> 前作：[ROADMAP-v7-craft.md](ROADMAP-v7-craft.md)（A1/A4/B1/B2/B3 已落地保留；C1 已 revert，屍檢見 §〇）。
> 母設計文件：[DESIGN.md](DESIGN.md)。
> 北極星參照（創作者指定，已逐站分析）：Magnum、Roden Crater（Turrell）、Olafur Eliasson、
> JR、Foam、Fondation Cartier、bureau-va、Sean Kelly viewing room、Marian Goodman、
> Hauser & Wirth、Todd Hido、Tyler Mitchell。
> 世界觀輸入：創作者提供的《Designing Seeing》宣言（網站＝知覺的建築，非介面）。

---

## 〇、C1 屍檢 —— 為什麼那個版面是醜的（把失敗編碼成法律）

2026-07-01 的 C1「編輯式不規則尺度」被創作者 revert，理由：「排版很醜、不是完美的比例」。
**這不是品味分歧，是可以被精確診斷的構圖錯誤。** 屍檢結果，四條根因：

### 死因 1：寬度驅動 → 高度失控（缺了規範線 regulating line）
C1 用 grid span（7/5）控制**寬度**，讓自然比例決定**高度**——兩張並排的圖高度隨機，
頂部對齊但底部參差，圖說各自落在不同高度。**參差不是編輯感，是噪音。**
所有參照站的做法剛好相反：**高度統一、寬度隨比例**（Magnum 的 justified row、
Eliasson 的 equal-height feed、本站自己在影像集內頁已驗證的 equal-area `--lin` 系統）。
> **法律 L1（等高列）**：凡兩張以上影像並排，必須共享同一渲染高度（誤差 ≤1px）。
> 高度是常數，寬度＝高度×寬高比。共同的頂線＋共同的底線＝一列的兩條規範線。

### 死因 2：對比不果斷（1.42:1 讀作「失手的相同」）
C1 的 7/5 成對＝660px vs 464px＝1.42:1。太接近＝看起來像對齊失敗；太遠又失衡。
> **法律 L2（果斷對比）**：任何兩個並存元素的尺寸關係，只允許兩種：
> **相等（1:1）**或**明確主從（≥1.6:1，黃金比 1.618 為準）**。
> 1.2–1.5 之間的比例一律禁止——「差一點的相同」比「相同」更醜。

### 死因 3：hero 置中漂浮（破壞左緣錨定）
C1 的 hero 用 `margin-inline:auto` 置中＋84vh 限高——它漂在版心，和全站
「單一左緣」（section-head 三聯式、Roden Crater、Fondation Cartier 全部左錨）打架。
> **法律 L3（左緣錨定）**：影像與文字的預設對齊＝容器左緣。**置中只保留給
> 「單件敬畏」語境**（作品內頁單張主影像——四周留白是它的畫框）。索引/列表頁禁止置中。
> 刻意的右對齊偏移（沉默拍）允許，但必須貼齊容器**右緣**（貼線，不是浮在中間）。

### 死因 4：間距比例顛倒（垂直 >> 水平＝成對被拆散）
C1 的 row-gap（64–128px）遠大於 column-gap（16–30px），並排的兩張圖被巨大的
垂直留白隔離成孤行——「對話」讀不出來。
> **法律 L4（留白的語意）**：留白大小＝關係遠近。同一列內的間距（--col-gap）＜
> 列與列之間（呼吸）＜ 章節之間（停頓）。三檔節奏 token，禁止其他垂直間距值（見 P2）。

**總結論**：「編輯式不規則」的美，從來不是隨機——是**在嚴格規範線內的受控變化**。
沒有規範線的不規則＝噪音。v8 的每一項都必須先給出規範線，才允許變化。

---

## 一、參照站萃取 —— 六條可量測的共性（全部有實證）

| # | 共性 | 實證 | 可量測形式 |
|---|---|---|---|
| R1 | **字級只有 3–4 檔** | Roden Crater 3–4 檔、Eliasson 3–4 檔、Magnum「單一主字級＋uppercase 小標」 | 介面 computed font-size 的獨特值 ≤ 5 |
| R2 | **等高列組圖** | Magnum「flexible widths, standardized heights」、Eliasson equal-height feed | 並排影像高度差 ≤1px |
| R3 | **左緣錨定＋結構化下降** | Fondation Cartier：title→dates→滿版圖→narrative；Roden Crater 左對齊 | 對齊邊誤差 ≤1px |
| R4 | **靜止即紀念碑** | Roden Crater 零動畫（"absence of animated elements emphasizes stillness"） | 動畫僅 reveal 一種目的 |
| R5 | **留白約佔六成** | Roden Crater「60% imagery+breathing room vs 40% text」 | 視口內容密度可抽查 |
| R6 | **影像不裁切、比例自持** | Magnum「aspect ratio preservation」＋本站 DESIGN §5 鐵律 | rendered AR ＝ natural AR（誤差 ≤0.02） |

這六條與《Designing Seeing》宣言的對應：R1→「Typography should disappear」、
R2/R3→「Rhythm is more important than Grid」、R4→「Motion should reveal」、
R5→「Negative Space is an Active Object」、R6→「Images are Architecture」。

---

## 二、觀看的文法 —— 八條法律（無審美 agent 的執行依據）

> 這一節是整份 roadmap 的核心。**美＝可量測的關係。** 每條法律都有數字與禁止項；
> 實作時不需要判斷「好不好看」，只需要判斷「合不合法」。

- **L1 等高列**：並排影像共享渲染高度（≤1px 誤差）。寬度＝`高度 × aspectRatio`，
  由 build 期以 Sanity `dimensions.aspectRatio` 算出 flex-basis 百分比注入，零執行期判斷。
- **L2 果斷對比**：尺寸關係只有 1:1 或 ≥1.6:1。禁區＝(1.0, 1.6)。
  適用於：列高 vs 列高、標題 vs 標題、影像 vs 影像。
- **L3 左緣錨定**：預設左對齊貼容器緣；置中只給單件敬畏；右偏移必須貼右緣。
- **L4 留白語意**：垂直間距只有三檔 token（P2 立法）：
  `--rhythm-a`（同組內，緊）＜`--rhythm-b`（組與組，呼吸）＜`--rhythm-c`（章節，停頓）。
  且 `--rhythm-b / --rhythm-a ≥ 1.6`、`--rhythm-c / --rhythm-b ≥ 1.6`（L2 遞迴適用）。
- **L5 字級消失**：介面字級收斂到 4 個角色：micro（0.72rem 標籤/資料）、
  ui（1rem 介面/圖說）、work（--title-work 單件題名）、display（--title-display 立面大標）。
  長文 `--read-size` 為第五檔（閱讀例外）。**禁止新增第六檔。**
- **L6 動作即揭示**：動畫只允許回答「眼睛現在該聚焦哪裡」——顯影（opacity/filter）、
  落定（translateY ≤ 26px）、框選（準星）。禁止：彈跳、旋轉、無目的 scale、
  裝飾性 stagger。所有循環動態吃 `--pulse` 母拍（既有 DoD 8）。
- **L7 影像神聖**：不裁切（索引縮圖與既有 3:2 印樣格為既核可例外）、
  不疊字（壓圖字只允許既核可的影像集 hero 顯影遮罩）、hover 只允許顯影式
  微升（brightness ≤1.05, contrast ≤1.02，B3 已落地）。
- **L8 節奏文法**：序列版面由**有限的列型（row template）循環**構成，禁止逐件隨機。
  列型是文法單位；變化來自列型的排列與影像本身，不來自參數抖動。

---

## 三、Phases（每項含【規格】【禁止】【驗收】——驗收全部機器可測）

### P0 · 立法與工具（半天，先做——讓法律可被機器守護）

1. **把 §二 八法寫進 [DESIGN.md](DESIGN.md) 新章節 §15「觀看的文法」**（原文照搬即可）。
2. **擴充 [tools/lint-design.mjs](tools/lint-design.mjs)**，新增兩條 WARN：
   - CSS/.astro `<style>` 中出現 `font-size:` 後接裸 `rem/px` 值（非 `var(--…)`）→ WARN
     「字級應走 token（L5）」。既有 prose/micro 例外清單可白名單。
   - `margin-block`/`margin-top`/`padding-block` 出現 `vh` 裸值 clamp → WARN
     「垂直節奏應走 --rhythm-*（L4）」。（先 WARN 盤點，不 ERROR，漸進遷移。）
3. 【驗收】`npm run lint:design` 跑通、error=0；新 WARN 數量被記錄為遷移基線。

### P1 · 影像集索引重排（C1′ ——「等高列文法」版）★本輪主菜

> 感性：Magnum 的印樣桌——一列一列被裁好的等高印樣，行與行之間是策展的呼吸。
> 理性：全部由資料決定，零審美判斷。**這是 C1 的正確版本，法律 L1–L4/L8 全數適用。**

【規格】三種列型（row template），全部下沉全域 `components.css`（VT 法律）：

- **獨奏 Solo**：一張圖佔一列。渲染高度 `H = clamp(22rem, 58vh, 34rem)`；
  寬度 `min(100%, H × ar)`；**左緣錨定**（L3，不置中）；右側自然留白＝呼吸。
- **對話 Pair**：兩張圖同列等高。build 期計算：
  `basis_i = ar_i / (ar_1 + ar_2) × 100%`，flex row、`gap: var(--col-gap)`、
  `align-items: stretch`——兩張自動等高、恰好填滿容器寬（Magnum justified row 標準算法）。
  列高上限：若算出高度 > `0.62 × H_solo` 則整列等比縮小並左錨。
- **沉默 Silence**：一張小圖。高度 `H × 0.5`（相對 Solo ＝ 1:2，滿足 L2 ≥1.6）；
  **右緣貼齊**（L3 的合法偏移）；左側大片留白＝這一拍的內容。

序列指派（純 index 驅動，L8）：`pattern = [Solo, Pair, Silence]` 循環；
不足湊 Pair 的尾件退成 Solo。`featured` 的一件固定佔第一個 Solo（策展重音）。

圖說：每件影像下方，左對齊影像左緣（Silence 對齊其右緣）；只留 題名（ui 檔）＋
日期（micro 檔）；沿用 A4 降噪原則。

行間距：列與列 `--rhythm-b`；影像→圖說 `--rhythm-a`；index 頂部 `--rhythm-c`。

【禁止】span 控寬（死因 1）；置中 hero（死因 3）；1.2–1.5 的任何比例（死因 2）；
row-gap 超過 `--rhythm-b`（死因 4）；頁級 `<style>` grid 軌道（VT 法律）；裁切。

【驗收】（preview_eval 數值斷言，全部機器可測）
1. Pair 兩圖 `|top_a − top_b| ≤ 1px` 且 `|height_a − height_b| ≤ 1px`（L1）。
2. Pair 兩圖寬度和＋gap ＝ 容器寬（誤差 ≤2px）。
3. `H_solo / H_pair ≥ 1.6` 或落在 `[0.95,1.05]`（L2）；`H_solo / H_silence ∈ [1.9, 2.1]`。
4. Solo/Pair 影像左緣＝容器左緣（≤1px）；Silence 右緣＝容器右緣（≤1px）（L3）。
5. 每張 `|rendered AR − natural AR| ≤ 0.02`（L7 不裁切）。
6. mobile（<720px）：全部退成單欄滿寬堆疊（flex column，無軌道可塌），影像自然比例。
7. `lint:design` error=0；`test:visual:update` 重生 gallery 兩張 baseline；
   VT 導覽過去再看（DoD 三條）。

### P2 · 節奏與字級立法落地（L4/L5 的遷移）

【規格】
- [tokens.css](src/styles/layers/tokens.css) 新增：
  `--rhythm-a: clamp(0.9rem, 2vh, 1.4rem)`；
  `--rhythm-b: clamp(2.4rem, 6vh, 4rem)`（≥1.6×a）；
  `--rhythm-c: clamp(4.5rem, 11vh, 7.5rem)`（≥1.6×b）。
- 遷移順序（每頁一 commit，便於回退）：影像集索引（P1 已用）→ 首頁 archive
  （`.entry` padding-block → rhythm-b；`.year-marker` → rhythm-c）→ 作品內頁
  （`.work__filemeta`/`.plates` 間距）→ 散文/關於。
- 字級 audit：全站 computed font-size 收斂到 5 檔角色（L5）。以 preview_eval
  `new Set([...document.querySelectorAll('*')].map(e=>getComputedStyle(e).fontSize))`
  逐頁列出現值，把不在 {micro, ui, work, display, read} 的值改到最近的角色檔。

【禁止】新增任何第六檔字級；遷移時改動語意層級（只換值，不換角色）。
【驗收】每頁獨特 font-size 值 ≤ 6（5 檔＋瀏覽器預設殘留容忍 1）；
lint 的 L4/L5 WARN 數量比 P0 基線下降 ≥80%；`test:visual` 差異僅間距（人工確認一次）。

### P3 · 互動的最後一哩（乙線收尾，全部既核可語言的延伸）

- **B4 放映抬升**（v7 遺留，創作者已核可）：點擊 zoomable 影像時，以 FLIP
  （First-Last-Invert-Play）讓影像從頁面位置抬升至放映舞台位置，
  時長 `--dur`、easing `--ease-out`；其餘 chrome 仍走既有 fade。
  【驗收】reduced-motion 退回純 fade；關閉時鏡像返回；手機 swipe/拖曳關閉不受影響；
  一行 flag 可回退成 fade。
- **L6 動作審計**：逐一過既有動畫（reveal/develop/threshold/acquire/breathe），
  每個填一行「它讓眼睛聚焦到哪」——填不出來的候選移除。產出一張審計表進 DESIGN §15。
  【驗收】審計表完成；被移除項各有 before/after 截圖。

### P4 · 治理（隨每 phase 順手）

- 每 phase 收尾：`npm run test:visual:update` 重生受影響 baseline ＋
  `npm run lint:design` ＋ DoD 三條（兩房／手機／導覽過去再看）。
- 把 P1 的驗收斷言存成 `tests/grammar.spec.ts`（Playwright 數值斷言，非截圖）——
  **法律變成迴歸測試**，未來任何 agent 改版面都會被擋。

---

## 四、優先序（PM 拍板）

| 序 | 項目 | 為什麼 |
|---|---|---|
| 1 | **P0 立法** | 半天，讓後續全部工作有法可依、有機器守護 |
| 2 | **P1 影像集等高列** | C1 的正確版本；創作者最痛的一頁；法律的第一次完整示範 |
| 3 | **P2 節奏/字級遷移** | 全站一致性的地基，參照站 R1/R5 的兌現 |
| 4 | **P3 B4＋動作審計** | 感受的最後一哩，依賴 P1/P2 的安定 |
| 5 | **P4 grammar.spec** | 把美固化成迴歸測試 |

---

## 五、給實作 agent 的鐵則（沒有審美也不會做錯）

1. **永遠先讀 §二 八法**；每個版面決定引用一條法律編號，引用不出來＝不許做。
2. **數字優先於直覺**：任何尺寸關係先過 L2（1:1 或 ≥1.6:1）；落在禁區就調到最近的合法值。
3. **每一步的驗收都用 preview_eval 量 DOM**（top/height/left/right/AR），不用「看起來如何」。
4. **改版面前先寫驗收斷言，改完立刻量**；量不過＝不合法，改到過為止。
5. **一次只動一頁**；動完跑 lint ＋ 該頁 VT 導覽（DoD）；baseline 刻意改版才 update。
6. **疑義時選更少**：拿不準要不要加＝不加（v5「危險不靠效果」護欄仍然有效）。

---

## 六、決策紀錄

| 日期 | 版本 | 關鍵決策 |
|---|---|---|
| 2026-07-02 | v8.1 | **P1′ 兩階層定稿＋L9 立法**：P1 初版三列型（獨奏/對話/沉默）數值驗收全過，但創作者指出沉默拍（半高右錨＋左側大留白）被真實觀者讀作「內容還沒載入」——審美平衡成立、易用性失敗。立 **L9 留白不得讀作缺件**（DESIGN §十一）、廢止右錨列型；索引收成兩階層：**置中敬畏（featured 首件，L3 修訂）＋由左至右等高列流（尾件同尺度左錨續流）**。驗收（1280）：hero 置中差 0px、pair 等高差 0px、hero/流對比 1.613、流左錨 0px；6 個 gallery 測試過、baseline 重生。教訓：**數值對的版面仍可能觀感壞——易用性是審美法律之上的底線。** |
| 2026-07-02 | v8 | 建立 v8。起因：v7-C1 編輯式版面被創作者 revert（「很醜、不是完美的比例」）。屍檢定出四死因（寬度驅動高度失控／對比 1.42 不果斷／hero 置中漂浮／垂直間距拆散成對），連同七＋五個參照站的可量測共性（字級 3–4 檔、等高列、左緣錨定、靜止、留白六成、比例自持）編碼成**八條觀看文法**（L1 等高列、L2 果斷對比 1:1 或 ≥1.6、L3 左緣錨定、L4 留白三檔語意、L5 字級五角色、L6 動作即揭示、L7 影像神聖、L8 列型文法）。核心主張：**美＝可量測的關係**——整份 roadmap 為無審美 agent 而寫，每項有規格/禁止/數值驗收，並以 grammar.spec 把法律固化為迴歸測試。Phases：P0 立法（DESIGN §15＋lint 擴充）→ P1 影像集等高列（C1 正確版）→ P2 節奏/字級遷移 → P3 B4 抬升＋動作審計 → P4 治理。v7 的 A1/A4/B1/B2/B3 保留；C1 廢棄；B4 移入 P3。 |

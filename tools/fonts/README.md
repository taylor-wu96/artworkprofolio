# 字體來源檔

全站字體都自架。這裡放的是**來源**（完整繁中約 12 MB），訪客不會下載到；
`npm run build` 時 [subset-fonts.mjs](../subset-fonts.mjs) 會掃過所有頁面，
只把用到的字打包進 `dist/fonts/`。在 Sanity 發新文章後重新建置，新字會自動進來。

| 檔案 | 用途 | 來源 |
|---|---|---|
| `inter-latin` | 介面與標題的英文、數字 | Inter |
| `jetbrains-mono-latin` | 編號等資料文字 | JetBrains Mono |
| `noto-sans-tc` | 介面中文 | Noto Sans TC（思源黑體） |
| `noto-serif-tc` | 內文、標題中文 | Noto Serif TC（思源宋體） |
| `noto-*-tc-extra` | 思源繁中版沒收的字（㓓） | Noto Sans/Serif SC |

全部取自 [google/fonts](https://github.com/google/fonts)，授權為 SIL OFL 1.1（見 `OFL-*.txt`）。

## 建置時出現「缺字」警告

代表文章用了思源繁中版沒有的字，那個字會掉回各台電腦的系統字體。補法：

1. 在 `build-sources.sh` 的 `EXTRA` 加上字碼（例：`U+34D3,U+XXXX`）。
2. 在 `src/lib/fonts.mjs` 兩個 `extra` 的 `range` 加上同樣的字碼。
3. 執行 `tools/fonts/build-sources.sh`，再重新建置。

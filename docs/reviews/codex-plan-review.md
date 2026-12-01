# bartools 規劃審閱

審閱日期 2026-12-01 · 開發與架構觀點

**結論。** 技術棧可用於六項工具共用的靜態 SPA。進入實作前，優先定案 JSON 編輯器的繁中範圍、HTML 預覽的腳本與網路政策、SQL／HTML 壓縮行為，以及 GIF 的尺寸與降畫質順序。建議保留六項工具同版上線，按風險拆成可各自驗收的實作里程碑。

本輪實證包括 npm registry 版本與授權、esbuild 瀏覽器產物大小、Google Fonts CSS API 回應、`ffprobe` 參考 GIF 資訊，以及 SQL 與 HTML 套件的本機輸出抽查。Vue 整站建置、各瀏覽器整合、Slack 實際上傳與 Pages 預覽站列入實作階段驗收。

## 1. 架構與工具註冊

- **共用介面**。Vue 3、Vite、TypeScript、Vue Router、Tailwind v4 與 shadcn-vue 可以一起使用。依 Vite 安裝文件設定 `@tailwindcss/vite` 及一致的 `@/` 路徑別名。shadcn-vue 透過 CLI 把所需元件加入專案，只有實際引用的元件及其相依套件進瀏覽器產物。由同一個深色設定控制 Tailwind、CodeMirror 主題與 JSON 編輯器容器的 `jse-theme-dark`。驗收 CSS reset、雙欄捲動、彈出元件焦點及窄螢幕換欄。 [shadcn-vue Vite 安裝](https://www.shadcn-vue.com/docs/installation/vite) · [JSON 編輯器主題](https://github.com/josdejong/svelte-jsoneditor#dark-theme)
- **編輯器生命週期**。共用一個 CodeMirror 容器元件，SQL、HTML 各載入自己的語言套件，比對頁自行擁有 `MergeView`／`unifiedMergeView`。在 Vue 掛載後建立實例，用交易或 `Compartment` 更新內容及主題，卸載時呼叫 `destroy()`。以 lockfile 檢查 `@codemirror/state` / `view` 的套件實例一致性。JSON 由另一個 Vue 容器持有，每欄各自建立及銷毀實例。 [CodeMirror API](https://codemirror.net/docs/ref/) · [vanilla-jsoneditor API](https://github.com/josdejong/svelte-jsoneditor#api)
- **設定與草稿**。用具版本的 storage key，如 `bartools:v1:json-editor:left`，保存獨立的左右原稿，含暫時無效的 JSON。讀寫例外由共用儲存層處理，依大小限制與 debounce 寫入，並在可行時於離開工具前保留最後一次修改。滿額時保留記憶體中的原稿並顯示狀態。收藏以工具 ID 保存，提供清除草稿。圖像與影片資料保留在頁面工作階段，`localStorage` 保存 GIF 文字與設定。瀏覽器以 origin 隔離資料，預覽站各自持有草稿。
- **工具引擎的依賴方向**。App shell 只匯入描述資料及路由的載入函式。SQL 美化／JSON 格式化由工具層提供純函式，比對按下「先格式化」才載入，避免兩個工具的 UI 或解析器一起進入初始載入。Ctrl/⌘+K 使用同一份工具資料，涵蓋繁中名稱、縮寫及別名。各工具處理非同步工作時以工作 ID 丟棄過期結果。

IT-Tools 的 `src/tools/index.ts` 先匯入各工具註冊資料，再建立分類及平坦清單。個別工具以 `defineTool` 登記名稱、路徑、描述、關鍵字、圖示與動態載入元件。bartools 可採用相同的註冊思路，自行撰寫 schema、元件與介面。 [IT-Tools 分類及清單](https://raw.githubusercontent.com/CorentinTh/it-tools/main/src/tools/index.ts) · [個別工具註冊](https://raw.githubusercontent.com/CorentinTh/it-tools/main/src/tools/text-diff/index.ts) · [IT-Tools 授權](https://github.com/CorentinTh/it-tools/blob/main/LICENSE)

```text
src/
  app/                       # 路由、側欄、搜尋、收藏與主題
  components/ui/             # shadcn-vue 元件
  shared/
    editor/                  # CodeMirror 容器、主題與共同文字操作
    storage.ts
  tools/
    registry.ts              # 唯一工具清單、分類與查找
    types.ts
    sql-format/              # index.ts、ToolView.vue、format.ts
    json-editor/             # index.ts、ToolView.vue、JSON 容器與結構比較
    html-format/             # index.ts、ToolView.vue、美化與壓縮整合
    html-preview/            # index.ts、ToolView.vue、iframe 文件組裝
    text-diff/               # index.ts、ToolView.vue、比較選項與結果
    slack-emoji/             # index.ts、ToolView.vue、engine/、encode.worker.ts
```

```ts
interface ToolDefinition {
  id: string                         // 唯一且穩定，供收藏與草稿使用
  category: 'data' | 'web' | 'text' | 'media'
  title: string                      // 繁中顯示名
  description: string
  keywords: readonly string[]
  icon: string                       // 共用圖示表中的鍵
  load: () => Promise<{ default: Component }>
}
```

`id` 採 kebab-case，路徑由路由層產生為 `/tools/:id`。例如 `sql-format` 歸入 `data`，`load` 指向 `() => import('./ToolView.vue')`。側欄分類順序由 registry 管理。驗收 ID／路徑唯一、收藏重新整理後仍可使用，以及首頁只載入殼層，在首次進入各頁時才載入相應的工具程式碼。

## 2. 套件版本、授權、大小與 Vue 3 整合

於 2026-12-01 以 npm 11.4.2 查詢公開 registry。Prettier 的 standalone 與 HTML plugin 都屬同一個 npm 套件，版本及授權相同。

```sh
for pkg in sql-formatter prettier vanilla-jsoneditor @codemirror/merge gifenc gifuct-js shadcn-vue html-minifier-terser jsondiffpatch @minify-html/wasm; do
  npm view "$pkg" version license --json
done
```

大小以 esbuild 0.28.2 選取實際入口，使用 `bundle: true`、`platform: 'browser'`、`format: 'esm'`、`target: 'es2022'`、`minify: true`，再用 Node `gzipSync` level 9 計算，取約數（1 KiB = 1,024 B）。獨立量測會納入可達的相依套件。實際 Vite chunk 仍須用 `npm run build` 驗收，因為共用依賴與拆包會改變各路由的下載量。

| 套件／入口 | 版本 | 授權 | gzip 約值 | Vue 3 整合要點 |
|---|---|---|---:|---|
| `sql-formatter` | 15.10.0 | MIT | 74 KiB | 通用 `format` 含多種 SQL 方言。僅保留 T-SQL 的 `formatDialect` 實測約 18 KiB。計畫既要切方言，先明列支援名單，CodeMirror 語法高亮與 formatter 共用同一項設定。 [SQL Formatter](https://github.com/sql-formatter-org/sql-formatter) |
| `prettier/standalone` | 3.10.1 | MIT | 27 KiB | `format()` 為非同步，明確傳入 `parser: 'html'` 及 plugins。處理解析錯誤與晚到的結果。 [Prettier Browser](https://prettier.io/docs/browser) |
| `prettier/plugins/html` | 3.10.1 | MIT | 51 KiB | 核心加 HTML 約 78 KiB。若要求格式化內嵌 JS／CSS，再明確載入 Babel、Estree、PostCSS，三者另約 186 KiB。首版可將內嵌程式的格式化設為關閉，以樣本驗收內容保留。 [Prettier Browser](https://prettier.io/docs/browser) |
| `vanilla-jsoneditor` | 3.13.1 | ISC | 315 KiB | 兩欄共用下載、各自持有實例。使用 `createJSONEditor`、`onChange`、`update` 或 `updateProps`，明確處理雙向更新與卸載。以不可變內容及 `shallowRef` 或普通變數管理物件。另載入深色 CSS 約 1 KiB。 [JSON 編輯器 API](https://github.com/josdejong/svelte-jsoneditor#api) |
| `@codemirror/merge` | 6.13.0 | MIT | 88 KiB | 量測包括 CodeMirror 相依套件。若將 CodeMirror 共同入口列為外部相依，merge 增量約 20 KiB。用 `MergeView` 並排、`unifiedMergeView` 單欄、`goToNextChunk` 跳轉、`getChunks` 取變更區塊。 [CodeMirror Merge API](https://codemirror.net/docs/ref/#merge) |
| `gifenc` | 1.0.3 | MIT | 4.2 KiB | 以 `quantize`、`applyPalette`、`GIFEncoder` 實作瀏覽器端量化與編碼，放進按需載入的 Worker。 [gifenc API](https://github.com/mattdesl/gifenc) |
| `gifuct-js` | 2.1.2 | MIT | 2.8 KiB | 用 `parseGIF`、`decompressFrames` 讀本機檔。解碼會回傳 patch、延遲及 disposal 等資訊，由工具還原完整影格。 [gifuct-js API](https://github.com/matt-way/gifuct-js) |
| `shadcn-vue` | 2.9.0 | MIT | CLI 入口約 35 KiB | 35 KiB 只計 CLI 本身檔案。CLI 沒有進入站點 runtime，產物大小看實際加入的元件、Reka UI、圖示與編譯 CSS。使用被鎖定的 Node 版本執行 CLI，本機 22.17.0 試裝時部分傳遞依賴已出現 engines 警告。 [shadcn-vue CLI](https://www.shadcn-vue.com/docs/cli) |

**HTML 壓縮候選。** `html-minifier-terser@7.2.0`（MIT）的套件根匯入含 Node 內建模組，esbuild 的瀏覽器打包找不到 `fs`、`path` 等模組。其隨附的 `html-minifier-terser/dist/htmlminifier.esm.bundle` 可打包，約 231 KiB gzip。以 Node 模擬必要瀏覽器全域後，`conservativeCollapse` 樣本保留行內標籤間的空白及 `pre` 內容，沒有送出 XHR。建議先用此入口，點「壓縮」才載入，關閉 JS／CSS／URL 改寫，並驗證自訂 CSS 的 `white-space` 特例。另一候選 `@minify-html/wasm@0.18.1`（MIT）的 WASM 檔約 1.64 MiB gzip，實測樣本移除了相鄰 `span` 之間的空白，且該版本入口直接匯入 WASM。綜合下載成本、Vite 整合與保留空白的需求，建議優先驗收前者。 [html-minifier-terser](https://github.com/terser/html-minifier-terser) · [minify-html](https://github.com/wilsonzlin/minify-html#wasm) · [Vite WebAssembly](https://vite.dev/guide/features.html#webassembly)

## 3. GIF 引擎

| 階段 | 責任與資料 |
|---|---|
| `sources/` 及 `timeline.ts` | 將文字、單圖、多圖、GIF 或影片輸入轉成尺寸與時間軸。GIF 解碼依 patch 座標、透明索引及 disposal 2／3 合成完整 RGBA，維持來源延遲。多圖統一套用使用者選擇的裁切／留白方式。 |
| `render.ts`、`text-layout.ts`、`effects.ts` | 使用同一個 Canvas 2D 排版、裁切與效果流程，供預覽及輸出共用。影格包含 RGBA、尺寸、播放時間及所在分格，可重採樣而保持分格順序。 |
| `encode.worker.ts` | Worker 執行量化、調色盤映射、編碼和壓縮重試，回傳進度、結果與採用的編碼參數。主執行緒先載入字型及繪製，傳輸影格 buffer 時明確管理所有權，保留重試所需的資料。畫面允許取消，換素材或離開時中止工作、釋放 bitmap 與 object URL。 |
| `size-fit.ts` | 從高品質往低品質測試有限組配方，用 `Blob.size` 驗證每次結果，輸出第一個達標的版本。嘗試失敗時顯示可操作的調整方向，例如縮短片段或降低尺寸。 |

- **直書排版。** 以 `Intl.Segmenter` 的 grapheme 粒度分字，保留組合字、變體選擇符號與連字 emoji。依上到下、右到左配置文字欄，用 `measureText` 的實際邊界和安全留白，二分搜尋能容納描邊與陰影的最大字級。第一版可明訂中日文字與 emoji 直立、拉丁字串成段旋轉、常用全形標點配置對應的直書位置及替代字形。CSS 的 `writing-mode` 不會代 Canvas 排字，應保留可驗的字形與標點樣本。 [CSS Writing Modes](https://drafts.csswg.org/css-writing-modes-3/#text-orientation)
- **一格一字輪播。** 預設按 grapheme 分格。自訂分格用明確開關決定以換行或空白分隔，保留同格文字的其餘空白規則，例如按行分格時保留行內空白。時間軸以每格停留毫秒作輸入。有閃爍、脈動等效果時，一個分格內可有數個實際 GIF 影格。穩定的靜態分格合併為一個影格並使用其全部延遲。匯出將毫秒換算為 GIF 的 10ms 單位，用累積時間量化減少漂移。
- **效果疊加。** 讓各效果以時間 (t)、分格進度及種子計算數值。先算打字機揭露範圍與閃爍透明度，再合成跑馬燈／抖動／彈跳的位移、脈動的縮放、旋轉／搖擺、彩虹等著色，依固定順序繪製。使用 `save()/restore()` 避免 Canvas 狀態外洩。梯度、發光及半透明邊緣經 GIF 量化會失真，需在 22／44 px 的亮／暗底預覽驗收。 [GIF89a 規格](https://www.w3.org/Graphics/GIF/spec-gif89a.txt) · [gifenc 透明色與編碼選項](https://github.com/mattdesl/gifenc)
- **尺寸與上限。** Slack 公開指南建議正方形、低於 128KB、透明背景，GIF 最多 50 格。因 128KB 的 byte 定義及邊界未明列，建議首版採保守 `size < 128_000` 且 `frames <= 50`。先用 128×128、合併相同影格及 256 色開始，依序降至 128／64／32 色、降低效果／影片的取樣率、最後重畫至 112／96／80／64。抽樣時保留每個文字分格或來源段的關鍵影格，加總被省略的 delay 以保留週期。透明採單一 palette index，量化時保留該槽位並顯式設定 disposal，驗證連續透明影格沒有殘影。若 128×128 是硬性驗收，保持畫布尺寸並在品質下限仍超標時要求調整，或另經樣本驗證採縮小內容並置入同尺寸透明畫布。 [Slack 自訂 Emoji 指南](https://slack.com/help/articles/206870177-Add-custom-emoji-and-aliases-to-your-workspace)
- **影片擷取。** 以本機 File 產生 object URL、等待 `loadedmetadata`，依裁切範圍選取時間點，逐次設定 `currentTime` 並等 `seeked`、有可用畫面再繪到 canvas。有 `requestVideoFrameCallback` 時可用 `mediaTime` 檢查已呈現的影格。實際解碼由瀏覽器、容器、codec、關鍵影格及可變影格率決定，驗收應定義為指定時間點取樣，允許重複或跳過來源時戳。不要用播放時的計時器推算每個原始影格。以常見本機 MP4/H.264 及支援的 WebM 樣本驗 Chrome、Firefox、Safari／iOS，處理不支援 codec、讀檔失敗、seek 逾時與取消。可用 5 秒區段及最多 50 個輸出影格作起始限制，依手機實測再決定允許來源大小和解析度。動畫 GIF 走 GIF 解碼。 [HTML 影片規格](https://html.spec.whatwg.org/multipage/media.html) · [影片影格回呼](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback) · [gifuct-js patch 說明](https://github.com/matt-way/gifuct-js#disposal-method)
- **Canvas 字型。** 選字型後，以固定 family／weight 取得 Google Fonts CSS，等待 stylesheet 的 `load`。用 `await document.fonts.load('700 48px "Noto Sans TC"', actualText)` 載入涵蓋當前字串的 face，確認得到結果，再以同樣的 weight、size、family 設定 `ctx.font`，重新量測、排版、重畫。字型選擇或文字變更時，用工作 ID 防止舊載入覆蓋新結果。`load` 成功仍須以缺字樣本驗收字型回退。網路失敗時顯示使用回退字型並讓使用者重試。維持文字留在本機的約定，將 `actualText` 只交給本機 FontFaceSet，Google Fonts URL 只帶 family 和樣式，不使用 `text=`。 [CSS Font Loading 規格](https://drafts.csswg.org/css-font-loading/#dom-fontfaceset-load) · [Google Fonts CSS API](https://developers.google.com/fonts/docs/css2)

本機以 `ffprobe -v error -select_streams v:0 -show_entries stream=width,height,duration,nb_frames:format=size -of json 99_Attachments/xiezhulongen.gif` 查得參考 GIF 為 128×128、4 格、1.800 秒、5,369 bytes。另以 `-show_entries frame=pts_time,duration_time` 查得各格 400／400／400／600ms。若驗收只要求統一停留，四格各 450ms 即可重現同總時長。若要重現參考檔節奏，需支援最後一格延長或每格自訂時間。匯出測試建議檢查 bytes、畫布、影格數、順序、延遲、循環、透明合成及壓縮後畫質，並以 Slack 實際上傳一支接近上限的動畫做確認。

## 4. Google Fonts 繁中字型查證

2026-12-01，以現代 Chrome User-Agent 請求 `https://fonts.googleapis.com/css2?family=<family>`。下表每款都回傳 HTTP 200、同名字型的 `@font-face` 與 WOFF2 URL。表中也列出以 CSS API 成功查得的字重，供下拉選單使用。

| 正式名稱 | 介面辨識 | 實測可請求字重 |
|---|---|---|
| [Noto Sans TC](https://fonts.google.com/specimen/Noto+Sans+TC) | Noto 繁中黑體 | 100–900 |
| [Noto Serif TC](https://fonts.google.com/specimen/Noto+Serif+TC) | Noto 繁中宋體 | 200–900 |
| [LXGW WenKai TC](https://fonts.google.com/specimen/LXGW+WenKai+TC) | 霞鶩文楷 TC | 300、400、700 |
| [Iansui](https://fonts.google.com/specimen/Iansui) | 芫荽 | 400 |
| [Huninn](https://fonts.google.com/specimen/Huninn) | 粉圓 | 400 |
| [Chiron Hei HK](https://fonts.google.com/specimen/Chiron+Hei+HK) | 昭源黑體，香港字形 | 200–900 |
| [Cactus Classical Serif](https://fonts.google.com/specimen/Cactus+Classical+Serif) | 仙人掌明體 | 400 |
| [Chiron Sung HK](https://fonts.google.com/specimen/Chiron+Sung+HK) | 昭源宋體，香港字形 | 200–900 |

日文候選實測通過 [Noto Sans JP](https://fonts.google.com/specimen/Noto+Sans+JP)（100–900）與 [Noto Serif JP](https://fonts.google.com/specimen/Noto+Serif+JP)（200–900）。拉丁展示字型實測通過 [Bungee](https://fonts.google.com/specimen/Bungee) 與 [Rubik Mono One](https://fonts.google.com/specimen/Rubik+Mono+One)（皆 400）。選單只顯示各家族有提供的字重。香港字形及混合中日文須各用實際樣本確認在 Canvas 的字形與回退。

## 5. Cloudflare Pages Git 整合

| 項目 | 設定 |
|---|---|
| 專案來源 | Cloudflare Pages 串接 GitHub 個人 repo `s813082/bartools`。Production branch 用 `main`，功能分支使用自動 Preview Deployment，網址以 Cloudflare 配發的 `*.pages.dev` 為準。 |
| 根目錄 | Repo 根目錄，欄位可留空。Vue preset。 |
| 建置指令／輸出 | `npm run build`，輸出 `dist`，首版在網域根目錄使用 Vite 預設 `base: '/'`。保留 npm lockfile，CI 用 `npm ci` 驗可重現建置，Pages 走自動相依安裝。 |
| Node | 建議使用與當前 Pages v3 build image 一致的 Node **22.23.4**，已確認 Node 官方發行網址可取得。放在 repo 根目錄的 `.node-version`，或以 `NODE_VERSION` 在 Production、Preview 設定成同版，擇一作為來源。npm 實查 `vite@8.4.0` 的 engines 為 `^20.19.0 \|\| >=22.12.0`。 |
| SPA fallback | Vue Router 採 `createWebHistory()`，`dist/` 保留 `index.html`，根層不放 `404.html`。Pages 會把沒有相符檔案與自訂 404 的請求回落到 `index.html`，由 Vue Router 顯示工具或站內查無頁面。需要真正的靜態資產 404 時，可在 `dist/assets/` 放資產專用 404。 |

設定來源。 [Pages Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/) · [Vue 建置設定](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Pages build image](https://developers.cloudflare.com/pages/configuration/build-image/) · [Node 22.23.4 發行檔](https://nodejs.org/dist/v22.23.4/SHASUMS256.txt) · [Pages SPA fallback](https://developers.cloudflare.com/pages/configuration/serving-pages/#single-page-application-spa-rendering)

驗收以分支 push 觸發 Pages Preview，再測首頁、六個深連結直接開啟／重新整理、未知路徑、JS/CSS/Worker 資產正確載入，以及匹配提交的 Cloudflare build log。正式上線由 `main` 的 Git 整合觸發。 [Pages Preview Deployments](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

## 6. 風險、優先序與實作順序

| 優先 | 風險 | 進入實作前要寫進規格的決定 |
|---|---|---|
| P0 | 全站繁中與 JSON 編輯器衝突 | 所安裝的 `3.13.1` 型別無 `locale`／`language` 選項，上游 i18n PR 仍開放中。外層 Vue 工具列可自行翻譯，但內建搜尋、選單、修復／查詢對話框和提示須逐項查驗。若內建 UI 也要求全繁中，先確認可維護的本地化補丁或替代套件能同時保留三模式。若接受局部英文，明確列出例外交 Barry 定案。CodeMirror 本身可透過 `EditorState.phrases` 翻譯可見介面。 [i18n issue](https://github.com/josdejong/svelte-jsoneditor/issues/564) · [上游 i18n PR](https://github.com/josdejong/svelte-jsoneditor/pull/585) · [CodeMirror phrases](https://codemirror.net/docs/ref/#state.EditorState%5Ephrases) |
| P0 | HTML 預覽與「資料留在瀏覽器」的承諾 | 用 iframe `srcdoc` 與 sandbox 隔離。建議預設 HTML/CSS 即時預覽，按下執行腳本才切至 `sandbox="allow-scripts"`，持續禁止 `allow-same-origin`。明確定義外部資源政策，預覽文件在使用者 HTML 之前建立限制性 CSP，限制外連與嵌入，並驗證 iframe 自身導覽、外部資源及父頁儲存的隔離。若要求可信的零外傳且要支援任意 JS，單靠此 sandbox 和 meta CSP 有邊界，先確定產品政策再承諾。外部資源若允許載入，介面說明預覽可對外發出請求。 [HTML iframe sandbox 規格](https://html.spec.whatwg.org/multipage/iframe-embed-object.html#attr-iframe-sandbox) · [CSP 規格](https://w3c.github.io/webappsec-csp/) |
| P0 | 通用壓縮破壞內容 | SQL 美化可用 `sql-formatter`，單行化要依方言辨識字串、註解、引號與 batch 邊界。T-SQL 的 `GO` 及換行終止的 `--` 註解必須有保留換行或拒絕單行化的明確規則。用含 `GO`、字串內重複空白、未閉合引號測試。formatter 回報有位置時標行列，無位置時顯示可讀錯誤，SQL 語意驗證不在 formatter 能力內。HTML 壓縮依第 2 節另設入口，測行內空白、`pre`／`textarea`、內嵌程式與 CSS。 [SQL Formatter 錯誤與方言](https://github.com/sql-formatter-org/sql-formatter#parse-error-unexpected--at-line-) · [Microsoft GO](https://learn.microsoft.com/en-us/sql/t-sql/language-elements/sql-server-utilities-statements-go) |
| P0 | GIF 壓縮保真與影片相容性 | 先驗證參考文字、彩色照片、半透明邊緣、含不同 disposal 的 GIF、手機影片。確認畫布規格、總播放時間／保留的關鍵格、輸入限制、成功 byte 門檻和無法達標時的回饋。影片解碼需在實際支援瀏覽器中測。 |
| P1 | 文本比對的忽略選項及統計 | `collapseUnchanged` 能折疊相同區段，適合定義為可展開的「只看差異」，調整 context 行數。忽略空白／大小寫需自訂規則，例如折疊行內空白並保留換行，且須維持原文 UTF-16 座標。較簡單做法是先產生正規化副本來比較，顯示在正規化檢視且保留可回到原文的入口。若必須在原文標色，才使用 `diffConfig.override` 配合位置映射。增減以行級差異統計，規定替換、空檔、末尾換行的計數。拖入檔案先寫明 UTF-8／BOM 支援與大小限制，並驗超限。先格式化用副本並保留來源。 [CodeMirror Merge API](https://codemirror.net/docs/ref/#merge) |
| P1 | JSON 結構比對與跳脫字串 | `vanilla-jsoneditor` 提供編輯功能，結構比對另由 `jsondiffpatch@0.7.7`（MIT，`diff` 入口約 5.2 KiB gzip）或等價函式處理。先約定 object key 次序可忽略，array 次序有效，陣列差異預設以位置呈現，必要時明訂元素 ID。無效內容保留原稿、顯示是哪一欄的解析錯誤。跳脫字串用使用者觸發的 JSON 解析流程，明確定義去除一層外部引號後遇到一般字串或可解析 JSON 的顯示行為。另驗大整數及重複 key，決定精度保留與提示策略。查詢／轉換優先以 JMESPath 等宣告式語言提供。 [jsondiffpatch](https://github.com/benjamine/jsondiffpatch) · [JSON Editor API](https://github.com/josdejong/svelte-jsoneditor#api) |
| P2 | 首頁載入效能與多欄編輯體驗 | 以 Vite 產物與瀏覽器 Network 驗證首頁、各工具首次載入和重返頁面。特別量測 JSON、HTML 壓縮、兩欄 CodeMirror diff 及 GIF Worker。手機保留原稿、選擇及捲動狀態，依工具切成單欄或分頁。 |

**建議的實作順序。** 第一個里程碑做共用殼層、儲存、路由，以及 SQL／HTML 格式化與 HTML 預覽，同時驗證 JSON 的繁中方案及 GIF 參考樣本能否達標。第二個里程碑交付 JSON 雙欄與文本比對，驗證比較語意、原稿保存及縱橫排列。第三個里程碑依文字與靜態圖、多圖與 GIF、影片的順序完成 GIF，整合所有效果並跑端到端驗收。六項工具都通過後再合併正式分支，維持首版一次上線的既定承諾。各里程碑可在 Git 預覽站驗收，將高風險工作提前試證，能及早決定套件及介面契約。

## 對計畫的修改建議

- **必要**　將 JSON 全繁中列為套件選型的驗收項，寫明內建選單、查詢與錯誤訊息要涵蓋的範圍，及可接受的方案。
- **必要**　將 HTML 預覽的腳本執行時機、外部資源許可及草稿隔離寫成可測案例。
- **必要**　明列 SQL 支援方言與單行化例外，HTML 則各自指定美化與壓縮入口，驗證既定範圍內的空白與嵌入內容。
- **必要**　把 GIF 的 128×128 條件、`<128_000 bytes`、最多 50 格、壓縮降階、透明合成及影片支援範圍寫入 spec，並決定參考動畫是否要求最後一格延長。
- **必要**　明訂比對的空白／大小寫語意、行數計算、JSON 資料精度與格式化失敗時的行為，獨立保留左右原稿。
- **建議**　依工具 registry 後載入頁面及重量級處理器，為首頁、JSON、HTML 壓縮及 GIF Worker 各留一筆實際載入量。
- **建議**　按上述里程碑實作並在 Preview 分段驗收，六項工具齊備後由 `main` 的 Git 整合上線。
- **可選**　將參考 GIF 的末格延長做成獨立設定，讓統一停留時間仍可作為一般輪播的預設。

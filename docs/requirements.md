# bartools：個人工具箱網站 — 最終計畫

## Context
Barry 想要一個專屬工具箱，取代平常分散使用的 jsoneditoronline、text-compare.com、my-util Slack emoji 產生器等工具，部署在 Cloudflare Pages。需求經過 grilling 五輪收斂，再由 Codex（架構觀點）和 agy（實測對標網站、驗收觀點）各自審閱，最後由 Barry 定案 D1–D8。兩份審閱報告在：
- `docs/reviews/codex-plan-review.md`
- `docs/reviews/agy-plan-review.md`（含 9 張截圖，放在 `agy-screens/`）

## 全站決策
| 項目 | 決定 |
|---|---|
| 名稱／位置 | `bartools`，`~/Documents/bartools`，個人 GitHub `s813082/bartools` 公開 repo（設定 `core.sshCommand` 使用 personal key） |
| 架構 | 從零開始做，參考 it-tools 的註冊方式：`src/tools/registry.ts` 是唯一工具清單；每個工具的 `ToolDefinition { id, category, title, description, keywords, icon, load }` 用動態 import 載入；路由為 `/tools/:id`；首頁只載入外殼 |
| 技術棧 | Vue 3、Vite、TS、Vue Router（`createWebHistory`）、Tailwind v4、shadcn-vue。SQL／HTML／比對用 CodeMirror 6，JSON 用 vanilla-jsoneditor |
| 導覽 | 側欄分類、Ctrl／⌘+K 搜尋（繁中名稱＋英文別名，例如輸入 diff 可以找到「文本比對」）、收藏、深色模式（Tailwind、CodeMirror、`jse-theme-dark` 共用同一個開關）。介面只做繁中 |
| 資料 | 沒有後端，全部在瀏覽器處理。草稿存在 localStorage，key 用 `bartools:v1:<tool>:<field>`。**單一欄位超過 500KB 不自動暫存**，會提示，但內容仍留在記憶體中可以編輯。上傳檔案上限 20MB |
| 版面 | 桌機優先。寬度小於 768px 時，左右並排改成上下堆疊，側欄收成抽屜 |
| 錯誤訊息 | 常見錯誤一律用繁中說明，可以展開看原始錯誤和行號 |
| 部署 | Cloudflare Pages Git 整合：`npm run build` 輸出到 `dist`，Node 22（`.node-version`），使用 SPA fallback。**禁止手動部署** |

## 工具規格
1. **SQL 格式化**：用 `sql-formatter@15.10.0`，語法可切換 T-SQL（預設）、PostgreSQL、MySQL、標準 SQL。可以調整縮排（2／4 空白或 Tab）、關鍵字大寫／小寫／保留原樣，也有一鍵複製。錯誤時標出行列。**壓縮成一行**：`--` 註解改寫成 `/* */`，依 `GO` 分成數個批次，各批次壓成一行，批次之間保留 `GO` 換行；字串常值內的空白不能動。
2. **JSON 編輯器**：`vanilla-jsoneditor@3.13.1` 雙面板，開頁就是左右兩欄，各自可切換 text／tree／table 模式。中間是直向操作列（往右複製、往左複製、比對）。比對用 `jsondiffpatch@0.7.7`：忽略 key 順序、陣列依位置比較。快捷鍵沿用原本的 Ctrl+I／Ctrl+Shift+I／Ctrl+F。另外可以解析跳脫字串；左右兩邊的原稿各自保存，格式錯誤的內容也要存。**內建介面繁中化（D1）**：用 `patch-package` 翻譯選單、搜尋、修復與查詢對話框、提示文字，版本鎖死在 3.13.1，升級時要重新對修正檔。
3. **HTML 格式化**：美化用 `prettier@3.10.1` standalone 加 HTML plugin。壓縮用 `html-minifier-terser` 的 `dist/htmlminifier.esm.bundle`，按下才載入，設定 `conservativeCollapse`，並保留 `pre`／`textarea` 的內容。
4. **HTML 預覽（D2）**：左邊 CodeMirror，右邊用 `srcdoc` 的 iframe，`sandbox="allow-scripts allow-modals allow-forms"`，**不加 allow-same-origin**，可以即時執行 JS，也允許載入 CDN 等外部資源，介面上註明「預覽可能對外連線」。寬度可切換 375、768 或 100%，並顯示目前的寬度。
5. **文本比對**：用 `@codemirror/merge`（`MergeView` 並排、`unifiedMergeView` 單欄），整行用淡紅或淡綠底色，逐字差異用深色強調。頂部工具列一排放：並排／單欄切換、上一處或下一處差異（顯示 2/3 這類位置）、交換左右、忽略空白、忽略大小寫（做法是先產生正規化副本再比對）、只看差異（`collapseUnchanged`）、增減行數統計、清空、先格式化 SQL／JSON 再比對（用副本處理，原稿保留）。可以拖入 UTF-8 檔案。
6. **Slack Emoji GIF 工房**
   - **模式**：文字、單張圖片套特效、GIF 或影片裁切壓縮（`<video>` 依時間點 seek 擷取，**一次最多 5 秒**；GIF 用 `gifuct-js@2.1.2` 解碼）、多張圖片合成。
   - **版面**：參考 my-util，左邊是設定、右邊是固定的即時預覽。預覽包含 128px、Slack 22／44px、淺色和深色背景，並即時顯示檔案大小。另外有常用詞快捷按鈕。
   - **文字**：
     - 樣式：字型、字重、顏色或透明背景、描邊、漸層、陰影或發光、配色預設組（含綠底紅字）。
     - 排版：「逐行最大」或「全行統一」、對齊、多行。
     - **直書**：用 `Intl.Segmenter` 分字，中日文直立，拉丁字串整段旋轉，全形標點放在直書的位置。
   - **字型**：Google Fonts，選到才載入。URL 不帶 `text=`，以免送出你輸入的文字。用 `document.fonts.load` 確認載入完成後才重畫；載入失敗時改用替代字型並提供重試。可選字型如下：
     - 繁中：Noto Sans TC、Noto Serif TC、LXGW WenKai TC、Iansui、Huninn、Chiron Hei HK、Chiron Sung HK、Cactus Classical Serif。
     - 日文：Noto Sans JP、Noto Serif JP。
     - 英文：Bungee、Rubik Mono One。
   - **輪播（D3）**：預設一格一字，可以用換行或空白自訂分格。設定方式是統一停留時間（預設 400ms），加上**最後一格額外延長**（預設 +200ms），這樣就能重現 `xiezhulongen.gif` 的 400／400／400／600ms。
   - **特效**：閃爍、跑馬燈、縮放脈動、抖動、旋轉、party 彩虹、彈跳、搖擺、打字機，可以疊加。每個特效都是時間 t 的函式，依固定順序繪製。
   - **輸出**：沒加任何動畫就輸出 PNG，有動畫就輸出 GIF。編碼用 `gifenc@1.0.3`，放在 Worker 裡執行。
   - **壓縮（D4）**：目標是小於 128,000 bytes 且最多 50 格。依序嘗試：合併相同的影格 → 顏色數 256／128／64／32 → 降低取樣率（保留每個分格的關鍵影格，被省略的停留時間加到保留的影格上）→ 內容縮到 112／96／80／64px，**輸出畫布永遠維持 128×128 透明**。全部做完仍超過上限時，停下來提示「縮短片段或減少特效」。

## 實作派工（D8：一次全部做完再驗收）
目前在 Herdr 內（自己的終端機是 t56，space 是 `sp722061da136d29b7b46fcbb3d01622f7`），依 herdr-dispatch SOP 進行。
1. **Claude 準備**：建立 `~/Documents/bartools` 並執行 `git init`，設定個人 SSH；把本計畫寫成 `docs/requirements.md`。兩份審閱報告複製到 `docs/reviews/`。
2. **Codex 開發**（GPT-6.2 Sol / high，分頁名稱「codex · 實作 bartools 六工具」）：
   - 依 `docs/requirements.md` 一次完成 6 個工具、Vitest 單元測試，以及 `docs/dev-spec.md`。
   - 任務書必備項：必讀 `barry-dev-style`；**禁止 commit／push／部署**；三條星狀禁令（不得自行啟動其他 agent／不得對派工者以外的終端機 `hc send`／做完只寫報告並 `hc send t56` 回報）；憑證零貼上。
   - 驗收標準：`npm run build` 成功、`npm test` 全過、`npm run dev` 能開啟 6 個工具。
3. **Claude 核對**：比對 `git status`，重跑 build 和 test，用 ffprobe 驗證輸出的 GIF。
4. **agy 驗收**（Gemini 4 Neon / low，分頁名稱「agy · 驗收 bartools 六工具」，用 `npm run dev` 的本機站）：
   - 依 agy 審閱報告的 39 條驗收案例，加上本計畫 D1–D7 補上的案例，用真實點擊和打字測試。
   - 標準答案用同版本套件算出。
   - 報告寫到 `docs/test-reports/`。
   - 這一步開始前，會先問 Barry 要不要加派 agy。
5. 有問題時，由 Claude 整理修正指示，在原來的 Codex 分頁續派。
6. 全部通過後，請 Barry 同意，再 commit 並 push 到 `s813082/bartools`。Cloudflare Pages 綁 Git 這一步需要 Barry 在 Dashboard 連 repo，這是一次性設定，不屬於手動部署。之後每次 push 都自動部署。
7. 分頁完成後先保留，回報可資遣清單；規劃輪的 t5m、t5n 也一起列入。

## 驗證
- `npm run build`、`npm test`（涵蓋 SQL 壓縮的 GO 和註解案例、JSON 跳脫字串、GIF size-fit）都通過。
- 用 ffprobe 驗證「謝主隆恩」輪播：128×128、4 格、400／400／400／600ms、小於 128,000 bytes。
- HTML 預覽的沙箱隔離：預覽內的程式改不到父頁的 title 和 localStorage。
- agy 測試報告每一條案例都是 PASS，Claude 抽查數據屬實。
- push 之後，`*.pages.dev` 的首頁和 6 個深層連結直接開啟或重新整理都正常。

## 0.3.0 新增工具（2026-12-02 討論定案，Barry 指定 Claude 自己實作）
範圍：新增三個純前端工具，無後端、不對外連線。**匯率轉換、縮網址先不做**（匯率需外部 API，縮網址需後端儲存，與「沒有後端」決策衝突，之後另開一輪）。分類新增「換算」；編碼轉換歸「文字」。

7. **編碼轉換**：分頁 URL／Base64／Unicode／ASCII，每頁「編碼／解碼」切換、上下排列（輸入→選項→輸出＋複製），參考 base64decode.org 的呈現，即時轉換預設開（可關，改按「轉換」）。
   - URL：整段（`encodeURIComponent`）或整個網址（`encodeURI`），中文 ↔ `%E4%B8%AD`。
   - Base64：字元集（編碼 UTF-8／ASCII／ISO-8859-1；解碼另加 Big5／GBK／Shift_JIS／EUC-KR）、LF／CRLF、逐行、76 字元分行、URL-safe；只做文字，不做檔案。
   - Unicode：`中`、`&#x4e2d;`、`&#20013;` ↔ 中文。
   - ASCII：字元碼位或 UTF-8 位元組 ↔ 十／十六／二進位；0–127 對照表（可搜尋）。
8. **單位轉換**：輸入一個數值，同類別全部單位同時顯示，點結果即複製。類別：時間（奈秒～年，月＝30 日、年＝365 日標註近似）、長度、重量（含台斤、台兩）、面積（含坪、甲）、體積、資料量（1000 與 1024 並列）。數值最多 12 位有效數字。
9. **日期計算**：兩日期相差（天／週／小時／分／秒／毫秒＋年月日拆解，預設不含起迄當天、可勾選含）、日期加減、工作日（只排除週六日，可貼入假日，標註未含國定假日與補班日）、Unix 時間戳互轉；預設瀏覽器時區、可切 UTC，日期相差與加減以日曆時間計算、不受時區影響。

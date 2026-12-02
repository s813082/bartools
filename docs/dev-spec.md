# bartools 開發規格

- 工作範圍為專案根目錄的應用程式、套件設定、測試、腳本與樣本。需求及審閱資料維持唯讀。
- 首頁與工具採 Vue Router 歷史路由，工具登錄表負責分類、搜尋及按需載入。各工具保有自己的原稿與設定，共用本機草稿儲存、程式碼編輯器與錯誤提示。
- 驗收要求為乾淨安裝後套用 JSON 翻譯修正、TypeScript 建置成功、單元測試通過、六條工具路由在 Chromium 可開啟、兩支 GIF 通過 ffprobe。

## 執行方式

```sh
node -v
npm ci
npm run dev
npm test
npm run build
```

採 Node 22。Vite 將正式文件輸出到 `dist/`。Cloudflare Pages 以 Git 整合執行建置，根目錄保留 `index.html`，由 Pages 的 SPA 回落機制將深層路徑交給 Vue Router。

## 目錄與依賴

| 位置 | 責任 |
| --- | --- |
| `src/app/` | 首頁、側欄、手機抽屜、搜尋對話框、收藏、主題及歷史路由 |
| `src/components/ui/` | shadcn-vue 樣式的 Button，使用 Reka Primitive、CVA 與 Tailwind v4 的主題變數 |
| `src/tools/registry.ts` | 工具 ID、繁中標題、分類、搜尋別名、圖示、動態載入函式 |
| `src/shared/` | 草稿、檔案上限、剪貼簿、CodeMirror 共同組態與繁中錯誤 |
| `src/tools/` | 工具頁與各工具處理邏輯 |
| `tests/`、`scripts/` | Vitest、Chrome 煙霧測試、GIF 樣本匯出、安裝後本地化 |
| `patches/`、`docs/samples/` | JSON 繁中補丁與瀏覽器產出的 GIF 參考樣本 |

首頁只解析登錄資料與外殼。第一次進入工具才載入工具元件。HTML 壓縮發行檔在執行壓縮時載入，Prettier 在 HTML 美化 Worker 中執行，GIF 量化與編碼在另一支 Worker 執行。

草稿識別字採 `bartools:v1:<tool>:<field>`。單一欄位以 UTF-8 計至 500,000 bytes，超過上限時保留在頁面工作階段，最近一次成功暫存仍可於重新整理後取回。草稿切換路由時立即結清等待中的寫入。上傳檔案單檔上限為 20,000,000 bytes。瀏覽器主題共用根節點的 `.dark` 設定，以同步 Tailwind、CodeMirror 與 JSON 編輯器。

## 工具模組

| 工具 | 實作重點 |
| --- | --- |
| SQL 格式化 | `sql-formatter@15.10.0` 美化四個方言。單行化用逐段掃描保留引號及跳脫內容，將單行註解改為區塊註解，在 T-SQL 的 GO 行保留批次邊界。詞法錯誤在原稿標出行列。 |
| JSON 編輯器 | `vanilla-jsoneditor@3.13.1` 管理左右獨立實例、模式、歷史及查詢。用 `jsondiffpatch@0.7.7` 判斷值差異，遍歷物件鍵與陣列索引以維持位置比較。結構差異列出高亮路徑與前後值，支援選擇差異定位。 |
| HTML 格式化 | `prettier@3.10.1` standalone 與 HTML plugin 美化。壓縮用 `html-minifier-terser@7.2.0` 的瀏覽器 ESM 發行檔與保守折疊，保留 `pre`、`textarea` 與 `code` 的內容。 |
| HTML 預覽 | 220ms 等待後以 `srcdoc` 預覽。iframe 使用 `allow-scripts allow-modals allow-forms`，保持獨立來源。允許預覽發出外部請求。375px、768px 與 100% 寬度在欄內捲動。 |
| 文本比對 | `MergeView` 提供並排輸入，`unifiedMergeView` 提供單欄差異。忽略空白會折疊行內空白並去除行首尾空白，保留換行。忽略大小寫與格式化皆只修改比對副本。 |
| Slack Emoji GIF 工房 | `engine/` 處理素材載入、時間軸、直書、特效及畫布。GIF 透過 `gifuct-js@2.1.2` 解碼並依清除、還原規則合成。影片依指定時間逐格 seek，片段最長 5 秒。搭配 `gifenc@1.0.3` 的 Worker 依序合併影格、降色、抽樣、縮小內容。 |
| 編碼轉換（0.3.0） | `encode/codec.ts` 為純函式。URL 用 `encodeURIComponent`／`encodeURI`；Unicode 跳脫還原 `\uXXXX`、`\u{X}`、`&#x;`、`&#;`；ASCII 支援碼位或 UTF-8 位元組、十／十六／二進位與 0–127 對照表。Base64 編碼限 UTF-8／ASCII／ISO-8859-1，解碼另以 `TextDecoder` 支援 Big5、GBK、Shift_JIS、EUC-KR；選項含 LF／CRLF、逐行、76 字元分行與 URL-safe（逐行與分行互斥）。只處理文字，不做檔案。 |
| 單位轉換（0.3.0） | `unit-convert/units.ts` 以各類別基準單位的係數換算（時間＝秒、長度＝公尺、重量＝公斤、面積＝平方公尺、體積＝公升、資料量＝位元組）。月＝30 日、年＝365 日為近似值並於畫面標註；1 坪＝400/121 平方公尺、1 台斤＝0.6 公斤。數值最多 12 位有效數字，避免浮點雜訊。 |
| 日期計算（0.3.0） | `date-calc/calc.ts` 把年月日時分秒當成 UTC 欄位的「牆上時間」計算，因此相差與加減不受時區、日光節約影響；年月日拆解遇月底時取月底。工作日只排除週六日，另可貼入假日（不含補班日）。時區只影響「現在」與 Unix 時間戳互轉。 |

GIF 以 10ms 量化並累加省略影格的時間。文字輪播與多圖的抽樣保留各分格第一格。GIF 透明槽位固定為 0，縮小的內容置中繪於 128×128 的透明畫布。Google Fonts 只請求已選字型與字重，將輸入文字留在本機 `document.fonts.load` 做覆蓋檢查，載入完成後再繪圖。

## 維護 JSON 本地化

`npm ci` 先由 `patch-package` 將繁中字典加入已精確鎖定的 `vanilla-jsoneditor@3.13.1`，再執行 `scripts/localize-json-editor.mjs` 產生本機翻譯版入口。短字串限定可見標籤的語境，選單模式、CodeMirror 詞彙與快速切換所需修正使用版本限定的完整片段。片段遇到上游變動會讓安裝失敗並指出定位，字典仍可獨立審查。上游升級時請比對發布包的來源映射，更新補丁版本與片段，重新跑乾淨安裝、三模式切換、搜尋、修復、排序、查詢和草稿驗證。

## 已知限制

- SQL 格式化做詞法與排版檢查。資料庫伺服器的方言擴充和語意仍由資料庫驗證。含實際換行的 SQL 字串依規格完整保留內容。
- JSON 解析採瀏覽器 JavaScript 數值語意。超出安全整數範圍可用字串保存。重複鍵名會依原生 JSON 解析結果保留最後一項。
- 影片容器及解碼器支援取決於瀏覽器。圖片與影片檔案留在該次工具檢視中。GIF 使用單位元透明，半透明邊緣會被量化。
- 若瀏覽器封鎖 CDN 或所選字型缺字，工房提供系統字型預覽及重試。Canvas 直書使用 Unicode 全形標點替代形式與拉丁段落旋轉。
- 首頁及工具路由已用本機 Chrome 檢查。Slack 工作區實際上傳、Safari／Firefox 和 Cloudflare Pages 遠端路徑仍需目標環境驗證。

## 重製瀏覽器證據

以 `npm run dev -- --host 127.0.0.1 --port 4173 --strictPort` 啟動前端。另一個終端執行 `npm run export:samples` 與 `npm run test:browser`。腳本預設使用已安裝的 Google Chrome，可透過 `BARTOOLS_CHROMIUM` 指定 Chromium 執行檔，或用 `BARTOOLS_URL` 指向其他測試站。

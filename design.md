# Design: bartools

鎖定的設計系統。之後每次 Hallmark 執行都會先讀這份，所有頁面共用。要改請刻意改，這份檔案就是規則。

## System
- Genre: modern-minimal
- Shape of the first page: app screen（側欄站名列表＋工作區；首頁是發車看板）
- Theme: Wayfind（地鐵指標）· colourways: platform（淺色）＋ night（深色）
- Axes: light/mono/cool · posture: committed

## Tokens
`src/tokens.css` 是唯一來源。角色如下（淺色；深色在 `[data-mode="dark"]` 與 `prefers-color-scheme` 區塊中重新推導，不是直接反轉）：
```css
:root {
  --color-paper: oklch(95.5% 0.006 250);  --color-paper-2: oklch(91% 0.009 250);  --color-paper-3: oklch(99.5% 0.005 250);
  --color-ink: oklch(16% 0.014 262);  --color-ink-2: oklch(29% 0.014 262);  --color-muted: oklch(47% 0.016 260);  --color-rule: oklch(80% 0.011 250);
  --color-accent: oklch(46% 0.2 264);  --color-accent-ink: oklch(99.5% 0.003 250);  --color-focus: oklch(46% 0.2 264);
  --color-accent-2: oklch(81% 0.16 82);   /* 琥珀：只用在墨色 plate 上的數字 */
  --color-plate: oklch(16% 0.014 262);    /* 墨色看板底 */
  --font-display: "Chivo Mono", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", ui-monospace, monospace;  --font-body: var(--font-display);
  --radius-card: 0;  --rule-hair: 1px;  --rule-bar: 2px;  --shadow-card: 只給浮起的搜尋面板，深色模式為 none;
}
```
專案額外 token：`--color-line-{data,web,text,media}`（分類路線色）、`--color-add-*`／`--color-remove-*`（diff）、`--color-slack-*`（Slack 預覽底）、`--color-checker`、`--color-overlay`、`--color-error-soft`。間距、字級、easing、時長沿用 scaffold，定義在 `tokens.css`。

## Controls
- Primary：鈷藍實心 · 直角 · 40px 高 · 2px 墨色邊（`.button-primary`），每個畫面只出現一次
- Secondary：同尺寸的直角 2px 墨框格；按下或 `aria-pressed` 時填滿墨色
- 相鄰選項用 `.segmented` 把格子並在一起（邊框互相重疊 2px）
- 數字（位元組、差異位置、增減行數）放在 `.plate`：墨底配琥珀色 `<b>`

## Motion
- Character: severe。顏色變化用 `steps(1)` 瞬間切換，沒有淡入；reduced motion 下全部直接到位。

## Exports
`src/tokens.css`（Tailwind v4 `@theme static`）。如需 DTCG 或 shadcn 區塊，再依需求加在這裡。

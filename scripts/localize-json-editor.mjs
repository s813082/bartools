import { readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../node_modules/vanilla-jsoneditor/', import.meta.url)
const bundle = new URL('index.js', root)
const dictionary = JSON.parse(readFileSync(new URL('zh-Hant.json', root), 'utf8'))
const marker = '/* bartools zh-Hant */'
let source = readFileSync(bundle, 'utf8')
if (source.startsWith(marker)) process.exit(0)

for (const [from, to] of Object.entries(dictionary.phrases)) {
  const quoted = JSON.stringify(from)
  // 短詞同時可能是型別、DOM API 或查詢語言值，只翻譯可見標籤。
  if (from.length >= 13) source = source.replaceAll(quoted, () => JSON.stringify(to))
  else for (const property of ['text:', 'title:', 'placeholder:', 'label:']) {
    source = source.replaceAll(property + quoted, () => property + JSON.stringify(to))
  }
  source = source.replaceAll('>' + from + '<', '>' + to + '<')
  source = source.replaceAll('="' + from + '"', '="' + to + '"')
}
for (const [from, to] of Object.entries(dictionary.fragments)) {
  if (!source.includes(from)) throw new Error('JSON 編輯器版本的翻譯定位已失效：' + from)
  source = source.replaceAll(from, () => to)
}
writeFileSync(bundle, marker + '\n' + source.replace(/\n?\/\/# sourceMappingURL=index\.js\.map\s*$/, '\n'))
console.log('vanilla-jsoneditor 3.13.1 繁中介面已套用。')

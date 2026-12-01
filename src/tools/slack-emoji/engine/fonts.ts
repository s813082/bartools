const stylesheets = new Map<string, Promise<void>>()

function stylesheet(family: string, weight: number) {
  const key = family + ':' + weight
  const existing = stylesheets.get(key)
  if (existing) return existing
  const result = new Promise<void>((resolve, reject) => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    const params = new URLSearchParams({ family: family + ':wght@' + weight, display: 'swap' })
    link.href = 'https://fonts.googleapis.com/css2?' + params
    const timeout = window.setTimeout(fail, 7000)
    function fail() {
      window.clearTimeout(timeout)
      stylesheets.delete(key)
      link.remove()
      reject(new Error('字型樣式載入失敗'))
    }
    link.onload = () => { window.clearTimeout(timeout); resolve() }
    link.onerror = fail
    document.head.append(link)
  })
  stylesheets.set(key, result)
  return result
}

export async function loadFont(family: string, weight: number, text: string) {
  if (!family) return
  await stylesheet(family, weight)
  let timeout = 0
  try {
    const faces = await Promise.race([
      document.fonts.load(weight + ' 48px "' + family + '"', text),
      new Promise<never>((_, reject) => { timeout = window.setTimeout(() => reject(new Error('字型載入逾時')), 7000) }),
    ])
    if (!faces.length) throw new Error('所選字型沒有對應字形')
  } finally { window.clearTimeout(timeout) }
}

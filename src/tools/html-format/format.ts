export async function beautifyHtml(source: string) {
  if (!source.trim()) return ''
  const [prettier, html] = await Promise.all([import('prettier/standalone'), import('prettier/plugins/html')])
  return prettier.format(source, { parser: 'html', plugins: [html.default] })
}

export async function compactHtml(source: string) {
  if (!source.trim()) return ''
  const { minify } = await import('html-minifier-terser/dist/htmlminifier.esm.bundle')
  return minify(source, {
    collapseWhitespace: true,
    conservativeCollapse: true,
    removeComments: true,
    ignoreCustomFragments: [/<code\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/code\s*>/gi],
  })
}

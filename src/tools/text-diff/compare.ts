export function normalizeText(text: string, ignoreSpace: boolean, ignoreCase: boolean) {
  if (ignoreSpace) text = text.split('\n').map(line => line.replace(/[^\S\n]+/g, ' ').trim()).join('\n')
  return ignoreCase ? text.toLowerCase() : text
}

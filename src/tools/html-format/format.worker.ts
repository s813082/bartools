import { beautifyHtml } from './format'

self.onmessage = async (event: MessageEvent<string>) => {
  try {
    self.postMessage({ output: await beautifyHtml(event.data) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}

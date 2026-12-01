import { mkdir } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { base, launchBrowser } from './browser.ts'

const browser = await launchBrowser()
await mkdir('docs/samples', { recursive: true })
try {
  const page = await browser.newPage({ acceptDownloads: true, viewport: { width: 1440, height: 1024 } })
  await page.goto(base + '/tools/slack-emoji')
  await page.getByRole('textbox', { name: '文字', exact: true }).fill('謝主隆恩')
  await page.getByRole('button', { name: '綠底紅字' }).click()
  await page.getByRole('checkbox', { name: '文字輪播' }).check()
  await expect(page.getByLabel('分格方式')).toHaveValue('character')
  await page.getByLabel('每格停留（毫秒）').fill('400')
  await page.getByLabel('末格額外停留（毫秒）').fill('200')
  const gifLink = page.getByRole('link', { name: '下載 GIF' })
  await expect(gifLink).toBeVisible({ timeout: 30000 })
  const first = page.waitForEvent('download')
  await gifLink.click()
  await (await first).saveAs('docs/samples/xiezhulongen.gif')
  console.log('謝主隆恩：' + await page.getByTestId('file-size').innerText())

  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')!
    const frame = ctx.createImageData(128, 128)
    let seed = 10897
    for (let i = 0; i < frame.data.length; i += 4) {
      for (let channel = 0; channel < 3; channel++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        frame.data[i + channel] = seed >>> 24
      }
      frame.data[i + 3] = 255
    }
    ctx.putImageData(frame, 0, 0)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  await page.getByRole('button', { name: '單張圖片' }).click()
  for (const label of ['縮放脈動', '抖動', '旋轉', 'party 彩虹', '彈跳', '搖擺']) {
    await page.getByRole('checkbox', { name: label, exact: true }).check()
  }
  await page.locator('input[type=file]').setInputFiles({ name: 'stress-source.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') })
  await expect(page.getByTestId('fit-summary')).toBeVisible({ timeout: 60000 })
  await expect(gifLink).toBeVisible()
  const stress = page.waitForEvent('download')
  await gifLink.click()
  await (await stress).saveAs('docs/samples/stress.gif')
  console.log('壓力樣本：' + await page.getByTestId('file-size').innerText() + '｜' + await page.getByTestId('fit-summary').innerText())
} finally {
  await browser.close()
}

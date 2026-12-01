import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

export const base = process.env.BARTOOLS_URL || 'http://127.0.0.1:4173'

export async function launchBrowser() {
  const scratch = resolve('.cache/browser')
  await mkdir(scratch, { recursive: true })
  process.env.TMPDIR = scratch
  return chromium.launch({
    ...(process.env.BARTOOLS_CHROMIUM ? { executablePath: process.env.BARTOOLS_CHROMIUM } : { channel: 'chrome' }),
    downloadsPath: scratch, headless: true,
  })
}

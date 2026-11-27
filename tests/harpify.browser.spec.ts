import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'

const fixture = (name: string) => fileURLToPath(new URL('fixtures/' + name, import.meta.url))

async function downloadCard(page: Page) {
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download PDF' }).click()
  const download = await pending
  expect(download.suggestedFilename()).toMatch(/\.pdf$/)
  const pdf = await PDFDocument.load(await readFile((await download.path())!))
  for (const sheet of pdf.getPages()) expect(sheet.getSize()).toEqual({ width: 792, height: 612 })
  return pdf
}

test('search a ready melody, preview multiple cards, download and open the print view', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('beethoven')
  await expect(page.getByRole('heading', { name: 'Ode to Joy' })).toBeVisible()
  await page.getByRole('button', { name: 'Create card' }).click()
  await expect(page.getByRole('heading', { name: 'Ode to Joy' })).toBeVisible()
  await expect(page.getByText('Provisional alignment.')).toBeVisible()
  await expect(page.locator('circle[data-note]').first()).toBeVisible()
  await page.getByRole('button', { name: 'Original', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.getByText(/Card 1 of [2-9]/)).toBeVisible()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText(/Card 2 of/)).toBeVisible()
  expect((await downloadCard(page)).getPageCount()).toBeGreaterThan(1)
  const print = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'Print card' }).click()
  const printable = await print
  await printable.waitForURL(url => url.protocol === 'blob:')
  await printable.close()
})

test('external instructions lead to local MXL import and a printable excerpt', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('charli xcx apple')
  await page.getByRole('button', { name: 'Open source' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/export MIDI/)).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Open Hooktheory' })).toHaveAttribute('href', /hooktheory\.com/)
  await dialog.getByRole('button', { name: 'Import file' }).click()
  await expect(dialog.getByLabel('Source URL')).toHaveValue(/hooktheory\.com/)
  await dialog.getByLabel('Melody file').setInputFiles(fixture('voices.mxl'))
  await dialog.getByRole('button', { name: 'Review melody' }).click()
  await expect(page.getByRole('heading', { name: 'Two Voices Study' })).toBeVisible()
  await expect(page.getByText(/written order/)).toBeVisible()
  await page.getByLabel('Melody part').selectOption({ label: 'Clarinet in B flat · Staff 1 · Voice 2 · D4–F4 · 2 notes' })
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeDisabled()
  await page.getByLabel('Overlapping notes').selectOption('highest')
  await page.getByText('Trim to a section').click()
  await page.getByLabel('First measure').selectOption('1')
  await page.getByRole('button', { name: 'Apply trim' }).click()
  await expect(page.getByText(/Card 1 of 1 · Measure 1/)).toBeVisible()
  await downloadCard(page)
  await page.getByRole('button', { name: 'Song library', exact: true }).last().click()
  await expect(page.getByRole('searchbox')).toHaveValue('charli xcx apple')
})

test('unknown titles and missing catalog assets keep import available', async ({ page }) => {
  await page.route('**/catalog/melodies/ode-to-joy.json', route => route.fulfill({ status: 404 }))
  await page.goto('/')
  const search = page.getByRole('searchbox')
  await search.fill('beethoven')
  await page.getByRole('button', { name: 'Create card' }).click()
  await expect(page.getByRole('alert')).toHaveText(/choose another song, or import a file/)
  await search.fill('no matching title in the catalog')
  await expect(page.getByRole('heading', { name: 'No songs found' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'MuseScore' })).toHaveAttribute('href', /no%20matching/)
  await page.getByRole('button', { name: 'Import file', exact: true }).nth(1).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Melody file').setInputFiles({ name: 'broken.mid', mimeType: 'audio/midi', buffer: Buffer.from('bad') })
  await dialog.getByRole('button', { name: 'Review melody' }).click()
  await expect(dialog.getByRole('alert')).toHaveText(/invalid MIDI header/)
  await dialog.getByLabel('Melody file').setInputFiles(fixture('multitrack.mid'))
  await dialog.getByRole('button', { name: 'Review melody' }).click()
  await expect(page.getByRole('heading', { name: 'Percussion and Melody' })).toBeVisible()
  await expect(page.getByLabel('Melody part').locator('option')).toHaveCount(1)
  await downloadCard(page)
})

test('resolving a chromatic pitch updates the SVG and unblocks PDF generation', async ({ page }) => {
  await page.goto('/import')
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Melody file').setInputFiles(fixture('chromatic.musicxml'))
  await dialog.getByRole('button', { name: 'Review melody' }).click()
  await expect(page.getByRole('heading', { name: 'Chromatic Study' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Download PDF' })).toBeDisabled()
  await expect(page.locator('circle[data-note]')).toHaveCount(7)
  await page.getByLabel(/Edit G♯4 at beat 7/).selectOption('67')
  await expect(page.locator('circle[data-note]')).toHaveCount(8)
  await downloadCard(page)
})

test('calibration exports an alignment test and saves a custom profile', async ({ page }) => {
  await page.goto('/calibrate')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Calibrate your harp' })).toBeVisible()
  const pending = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Alignment test' }).click()
  const file = await pending
  const pdf = await PDFDocument.load(await readFile((await file.path())!))
  expect(pdf.getPage(0).getSize()).toEqual({ width: 792, height: 612 })
  await dialog.getByLabel('Profile name').fill('My measured harp')
  await dialog.getByRole('button', { name: 'Save profile' }).click()
  await expect(dialog).not.toBeVisible()
  await page.reload()
  await expect(dialog.getByLabel('Profile name')).toHaveValue('My measured harp')
})

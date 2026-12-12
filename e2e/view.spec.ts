import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type ElectronApplication, expect, type Page, test } from '@playwright/test'
import { importLegacy, launch, tempUserData } from './helpers'

let data: ReturnType<typeof tempUserData>
let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  data = tempUserData()
  ;({ app, page } = await launch(data.dir))
  await importLegacy(page)
})
test.afterEach(async () => {
  await app.close()
  data.cleanup()
})

const undoTitle = () => page.getByRole('button', { name: 'Deshacer', exact: true }).first()

async function layout(name: RegExp | string) {
  await page.getByRole('button', { name: 'Organizar' }).click()
  await page.getByRole('button', { name }).click()
  await page.keyboard.press('Escape')
}

test('los layouts reorganizan la red como un paso deshacible', async () => {
  await layout(/Anillos de cercanía/)
  await expect(undoTitle()).toHaveAttribute('title', /Reorganizar: anillos de cercanía/)
  await layout(/Por círculos/)
  await expect(undoTitle()).toHaveAttribute('title', /Reorganizar: por círculos/)
  await page.locator('body').press('Control+z')
  await expect(undoTitle()).toHaveAttribute('title', /Reorganizar: anillos de cercanía/)
})

test('el layout orgánico arranca, se detiene y guarda', async () => {
  await page.getByRole('button', { name: 'Organizar' }).click()
  await page.getByRole('button', { name: 'Ejecutar' }).click()
  await expect(page.getByRole('button', { name: 'Detener' })).toBeVisible()
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: 'Detener' }).click()
  await expect(page.getByRole('button', { name: 'Ejecutar' })).toBeVisible()
  await expect(undoTitle()).toHaveAttribute('title', /Reorganizar: orgánico/)
})

test('exporta la red a PNG y a SVG', async () => {
  for (const format of ['png', 'svg'] as const) {
    const target = join(data.dir, `red.${format}`)
    await app.evaluate(({ dialog }, path) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
    }, target)
    await page.getByRole('button', { name: 'Exportar' }).click()
    await page.getByRole('menuitem', { name: format === 'png' ? /PNG/ : /SVG/ }).click()
    await expect(page.getByText(`Imagen guardada en ${target}`)).toBeVisible()
    const bytes = readFileSync(target)
    if (format === 'png') {
      expect([...bytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
      expect(bytes.length).toBeGreaterThan(20_000)
    } else {
      const svg = bytes.toString('utf-8')
      expect(svg).toContain('<svg')
      expect(svg).toContain('Marta tia')
      expect(svg.match(/<circle /g)?.length).toBe(96)
    }
  }
})

test('el tema se puede cambiar y se recuerda al reiniciar', async () => {
  const html = page.locator('html')
  await page.getByRole('button', { name: /^Tema:/ }).click() // sistema → claro
  await expect(html).toHaveAttribute('data-theme', 'light')
  await page.getByRole('button', { name: /^Tema:/ }).click() // claro → oscuro
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await app.close()
  ;({ app, page } = await launch(data.dir))
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('modo presentación: solo la red, en claro, y Esc para salir', async () => {
  await page.getByRole('button', { name: /^Tema:/ }).click()
  await page.getByRole('button', { name: /^Tema:/ }).click() // oscuro
  await page.getByRole('button', { name: 'Presentar' }).click()
  await expect(page.getByTestId('presentation')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('complementary', { name: 'Círculos' })).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary', { name: 'Círculos' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('vista 3D: se dibuja, comparte la selección y exporta PNG', async () => {
  await page.getByRole('tab', { name: '3D' }).click()
  const view = page.getByTestId('network-3d')
  await expect(view.locator('canvas').first()).toBeVisible()
  await page.getByRole('button', { name: 'Rotación' }).click()
  await expect(page.getByRole('button', { name: 'Rotación' })).toHaveAttribute('aria-pressed', 'true')

  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: 'Buscar personas o círculos' }).fill('marta')
  await page.keyboard.press('Enter')
  await page.getByRole('tab', { name: '3D' }).click()
  await expect(page.getByTestId('person-panel').getByRole('textbox', { name: 'Nombre' })).toHaveValue(
    'Marta tia',
  )

  const target = join(data.dir, 'red-3d.png')
  await app.evaluate(({ dialog }, path) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: path })
  }, target)
  await page.getByRole('button', { name: 'Exportar' }).click()
  await page.getByRole('menuitem', { name: /PNG/ }).click()
  await expect(page.getByText(`Imagen guardada en ${target}`)).toBeVisible()
  expect([...readFileSync(target).subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
})

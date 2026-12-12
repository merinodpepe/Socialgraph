import { type ElectronApplication, expect, type Page, test } from '@playwright/test'
import { launch, tempUserData } from './helpers'

let data: ReturnType<typeof tempUserData>
let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  data = tempUserData()
  ;({ app, page } = await launch(data.dir))
})

test.afterEach(async () => {
  await app.close()
  data.cleanup()
})

test('arranca con el espacio de trabajo y la vista Red activa', async () => {
  await expect(page).toHaveTitle('Social Graph')
  await expect(page.getByRole('tab', { name: 'Red' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('complementary', { name: 'Círculos' })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toBeVisible()
})

test('las pestañas cambian la vista', async () => {
  await page.getByRole('tab', { name: 'Árbol familiar' }).click()
  await expect(page.getByRole('tabpanel', { name: 'Árbol familiar' })).toBeVisible()
})

test('el menú nativo cambia la vista', async () => {
  await app.evaluate(({ Menu }) => {
    const view = Menu.getApplicationMenu()?.items.find((i) => i.label === 'Ver')
    view?.submenu?.items.find((i) => i.label === 'Análisis')?.click()
  })
  await expect(page.getByRole('tab', { name: 'Análisis' })).toHaveAttribute('aria-selected', 'true')
})

test('el renderer está aislado de Node', async () => {
  expect(await page.evaluate(() => typeof (globalThis as { require?: unknown }).require)).toBe('undefined')
  expect(
    await page.evaluate(() => typeof (globalThis as { api?: { onMenuAction?: unknown } }).api?.onMenuAction),
  ).toBe('function')
})

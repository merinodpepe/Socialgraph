import { type ElectronApplication, expect, type Page, test } from '@playwright/test'
import { importLegacy, launch, tempUserData } from './helpers'

let data: ReturnType<typeof tempUserData>
let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  data = tempUserData()
  ;({ app, page } = await launch(data.dir))
  await importLegacy(page)
  await page.getByRole('tab', { name: 'Análisis' }).click()
  await expect(page.getByTestId('analysis')).toBeVisible()
})
test.afterEach(async () => {
  await app.close()
  data.cleanup()
})

test('personas clave: tres rankings, sin contarte a ti', async () => {
  const card = page.getByRole('region', { name: 'Personas clave' })
  await expect(card.getByRole('listitem')).toHaveCount(10)
  await expect(card.getByRole('button', { name: 'Pepe' })).toHaveCount(0)
  await card.getByRole('tab', { name: 'Puentes' }).click()
  await expect(card.getByText('Unen grupos')).toBeVisible()
  await card.getByRole('tab', { name: 'Más cercanas' }).click()
  await expect(card.getByRole('listitem').first()).toBeVisible()
})

test('¿cómo llego a…? calcula el camino y lo resalta en la red', async () => {
  const card = page.getByRole('region', { name: '¿Cómo llego a…?' })
  await card.getByRole('combobox', { name: 'Hasta' }).selectOption({ label: 'Candela' })
  const path = card.getByRole('list', { name: 'Camino' })
  await expect(path.getByRole('button', { name: 'Pepe' })).toBeVisible()
  await expect(path.getByRole('button', { name: 'Candela' })).toBeVisible()
  await card.getByRole('button', { name: 'Ver en la red' }).click()
  await expect(page.getByRole('tab', { name: 'Red' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Resaltado: Camino hasta Candela')).toBeVisible()
  await page.getByRole('button', { name: 'Quitar resaltado' }).click()
  await expect(page.getByText(/Resaltado:/)).toBeHidden()
})

test('una comunidad sin etiquetar se convierte en círculo con un clic (y se puede deshacer)', async () => {
  const card = page.getByRole('region', { name: 'Comunidades detectadas' })
  await expect(card.getByText('Sin etiquetar').first()).toBeVisible()
  await card.getByRole('button', { name: 'Crear círculo' }).first().click()
  const circles = page.getByRole('complementary', { name: 'Círculos' })
  await expect(circles.getByRole('button', { name: /^Grupo \d+$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click()
  await expect(circles.getByRole('button', { name: /^Grupo \d+$/ })).toBeHidden()
})

test('calidad de datos: cada punto lista a las personas afectadas', async () => {
  const card = page.getByRole('region', { name: 'Calidad de los datos' })
  const issue = card.getByRole('button', { name: /Sin ningún círculo/ })
  await issue.click()
  await expect(issue).toHaveAttribute('aria-expanded', 'true')
  await expect(card.getByRole('button', { name: 'Julia marras' })).toBeVisible()
})

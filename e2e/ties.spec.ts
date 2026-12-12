import { type ElectronApplication, expect, type Page, test } from '@playwright/test'
import { importLegacy, launch, search, tempUserData } from './helpers'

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

test('editar un vínculo desde la ficha: tipo, cercanía (ratón) y etiqueta; se guarda', async () => {
  await search(page, 'marta')
  await page.getByTestId('person-panel').getByRole('button', { name: 'Editar vínculo con Lucia' }).click()
  const panel = page.getByTestId('tie-panel')
  await expect(panel.getByRole('button', { name: 'Marta tia' })).toBeVisible()

  await panel.getByRole('combobox', { name: 'Tipo de vínculo' }).selectOption('amistad')
  const slider = panel.getByRole('slider', { name: 'Cercanía' })
  const box = await slider.boundingBox()
  if (!box) throw new Error('sin deslizador')
  // Clic en el extremo izquierdo: -5.
  await page.mouse.click(box.x + 2, box.y + box.height / 2)
  await expect(panel.getByText('-5', { exact: true })).toBeVisible()
  await panel.getByRole('textbox', { name: 'Etiqueta' }).fill('discutimos')
  await panel.getByRole('textbox', { name: 'Etiqueta' }).press('Enter')

  await app.close()
  ;({ app, page } = await launch(data.dir))
  await search(page, 'marta')
  await page.getByTestId('person-panel').getByRole('button', { name: 'Editar vínculo con Lucia' }).click()
  const again = page.getByTestId('tie-panel')
  await expect(again.getByRole('combobox', { name: 'Tipo de vínculo' })).toHaveValue('amistad')
  await expect(again.getByRole('textbox', { name: 'Etiqueta' })).toHaveValue('discutimos')
  await expect(again.getByText('-5', { exact: true })).toBeVisible()
})

test('nuevo vínculo eligiendo a la persona en el buscador', async () => {
  await search(page, 'clara font')
  const card = page.getByTestId('person-panel')
  await card.getByRole('button', { name: 'Nuevo vínculo' }).click()
  const picker = page.getByRole('dialog', { name: 'Nuevo vínculo de Clara Font' })
  await picker.getByRole('textbox', { name: 'Buscar o escribir un nombre' }).fill('candela')
  await picker.getByRole('button', { name: 'Candela' }).click()
  const panel = page.getByTestId('tie-panel')
  await expect(panel.getByRole('button', { name: 'Clara Font' })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Candela' })).toBeVisible()
  await panel.getByRole('combobox', { name: 'Tipo de vínculo' }).selectOption('companero')
  await panel.getByRole('button', { name: 'Clara Font' }).click()
  await expect(
    page.getByTestId('person-panel').getByRole('button', { name: 'Editar vínculo con Candela' }),
  ).toBeVisible()
})

test('nuevo vínculo con alguien que no existe: lo crea y se deshace de una vez', async () => {
  await search(page, 'clara font')
  await page.getByTestId('person-panel').getByRole('button', { name: 'Nuevo vínculo' }).click()
  const input = page.getByRole('dialog').getByRole('textbox', { name: 'Buscar o escribir un nombre' })
  await input.fill('Compañera nueva')
  await input.press('Enter')
  await expect(page.getByTestId('tie-panel').getByRole('button', { name: 'Compañera nueva' })).toBeVisible()
  await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click()
  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: 'Buscar personas o círculos' }).fill('Compañera nueva')
  await expect(page.getByText('Nada encontrado.')).toBeVisible()
})

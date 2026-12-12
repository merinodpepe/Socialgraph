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

const row = (name: string) => page.getByTestId(`circle-row-${name}`)

test('ocultar un círculo oculta sus subcírculos y se recuerda al reiniciar', async () => {
  await row('Familia').hover()
  await page.getByRole('button', { name: 'Ocultar Familia', exact: true }).click()
  await expect(page.getByText('1 oculto')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ocultar Materna', exact: true })).toBeDisabled()

  await app.close()
  ;({ app, page } = await launch(data.dir))
  await expect(page.getByText('1 oculto')).toBeVisible()
  await page.getByRole('button', { name: /Mostrar todo/ }).click()
  await expect(page.getByRole('button', { name: /Mostrar todo/ })).toBeHidden()
})

test('colapsar y expandir desde el menú del círculo', async () => {
  await row('Uni').hover()
  await page.getByRole('button', { name: 'Acciones de Uni' }).click()
  await page.getByRole('menuitem', { name: 'Colapsar en un nodo' }).click()
  await expect(row('Uni').getByLabel('colapsado')).toBeVisible()
  await row('Uni').hover()
  await page.getByRole('button', { name: 'Acciones de Uni' }).click()
  await page.getByRole('menuitem', { name: 'Expandir' }).click()
  await expect(row('Uni').getByLabel('colapsado')).toBeHidden()
})

test('crear, renombrar con doble clic y borrar un círculo (con deshacer)', async () => {
  await page.getByRole('button', { name: 'Nuevo círculo' }).click()
  const input = page.getByRole('textbox', { name: 'Nuevo nombre del círculo' })
  await input.fill('Pádel')
  await input.press('Enter')
  await expect(row('Pádel')).toBeVisible()

  await row('Pádel').getByRole('button', { name: 'Pádel', exact: true }).dblclick()
  await page.getByRole('textbox', { name: 'Nuevo nombre del círculo' }).fill('Pádel domingos')
  await page.getByRole('textbox', { name: 'Nuevo nombre del círculo' }).press('Enter')
  await expect(row('Pádel domingos')).toBeVisible()

  await row('Pádel domingos').hover()
  await page.getByRole('button', { name: 'Acciones de Pádel domingos' }).click()
  await page.getByRole('menuitem', { name: 'Borrar círculo' }).click()
  await expect(row('Pádel domingos')).toBeHidden()
  await page.getByRole('button', { name: 'Deshacer', exact: true }).last().click()
  await expect(row('Pádel domingos')).toBeVisible()
})

test('mover un círculo dentro de otro', async () => {
  await row('Stignasi').hover()
  await page.getByRole('button', { name: 'Acciones de Stignasi' }).click()
  await page.getByRole('menuitem', { name: 'Mover dentro de…' }).click()
  await page.getByRole('menuitem', { name: 'Uni' }).click()
  // Queda indentado debajo de Uni: justo después de Uni y sus subcírculos en la lista.
  const names = await page
    .getByRole('list', { name: 'Lista de círculos' })
    .getByRole('listitem')
    .allTextContents()
  const uni = names.findIndex((n) => n.startsWith('Uni'))
  expect(names.slice(uni + 1, uni + 4).some((n) => n.startsWith('Stignasi'))).toBe(true)
})

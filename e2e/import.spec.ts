import { expect, test } from '@playwright/test'
import { launch, tempUserData } from './helpers'

let data: ReturnType<typeof tempUserData>
test.beforeEach(() => {
  data = tempUserData()
})
test.afterEach(() => data.cleanup())

test('importa mis_amistades.json con el asistente y los datos sobreviven a reiniciar', async () => {
  let { app, page } = await launch(data.dir)
  await expect(page.getByText('Todavía no hay nadie')).toBeVisible()

  await page.getByRole('button', { name: /Importar JSON/ }).click()
  const wizard = page.getByRole('dialog', { name: 'Importar datos de la versión anterior' })
  await expect(wizard.getByText('personas', { exact: true })).toBeVisible()

  await wizard.getByRole('button', { name: '4. Padres y madres' }).click()
  await expect(wizard.getByText(/invertida automáticamente/).first()).toBeVisible()

  await wizard.getByRole('button', { name: 'Importar', exact: true }).click()
  await expect(wizard).toBeHidden()
  await expect(page.getByText(/Importado: 96 personas, 532 vínculos/)).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Círculos' }).getByText('Materna')).toBeVisible()
  await expect(page.getByTestId('network-canvas')).toBeVisible()

  await app.close()
  ;({ app, page } = await launch(data.dir))
  await expect(page.getByTestId('network-canvas')).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Círculos' }).getByText('Materna')).toBeVisible()
  await app.close()
})

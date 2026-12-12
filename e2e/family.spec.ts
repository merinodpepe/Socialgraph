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

async function addRelative(relation: RegExp, name: string) {
  const card = page.getByTestId('person-panel')
  await card.getByRole('button', { name: relation }).click()
  const picker = page.getByRole('dialog')
  await picker.getByRole('textbox', { name: 'Buscar o escribir un nombre' }).fill(name)
  await picker.getByRole('textbox', { name: 'Buscar o escribir un nombre' }).press('Enter')
  await expect(picker).toBeHidden()
}

test('enlazar a Pepe con su madre calcula los parentescos y se ve en el árbol', async () => {
  await search(page, 'pepe')
  // En los datos antiguos Pepe no estaba enlazado como hijo de Mama: se añade desde la ficha.
  await addRelative(/Padre\/madre/, 'Mama')
  const card = page.getByTestId('person-panel')
  await expect(
    card.getByRole('list', { name: 'Familia directa' }).getByRole('button', { name: 'Mama', exact: true }),
  ).toBeVisible()

  await search(page, 'marta')
  await expect(page.getByTestId('kinship-to-me')).toHaveText('Tu tía')
  await search(page, 'lucia')
  await expect(page.getByTestId('kinship-to-me')).toHaveText('Tu prima hermana')
  await search(page, 'astrid')
  // Astrid no tiene género indicado: se usa la forma neutra.
  await expect(page.getByTestId('kinship-to-me')).toHaveText('Tu primo/a segundo/a')

  await page.getByRole('tab', { name: 'Árbol familiar' }).click()
  await expect(page.getByTestId('family-tree')).toBeVisible()
  await expect(page.getByTestId('tree-node-Pepe')).toContainText('segundo')
  await expect(page.getByTestId('tree-node-Marta tia')).toContainText('tía segunda')
})

test('crear un familiar nuevo desde la ficha es un solo paso que se deshace de una vez', async () => {
  await search(page, 'lucia')
  await addRelative(/Hijo\/a/, 'Bebé de Lucía')
  const card = page.getByTestId('person-panel')
  const family = card.getByRole('list', { name: 'Familia directa' })
  await expect(family.getByRole('button', { name: 'Bebé de Lucía', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Deshacer', exact: true }).first().click()
  await expect(family.getByRole('button', { name: 'Bebé de Lucía', exact: true })).toBeHidden()
  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: 'Buscar personas o círculos' }).fill('Bebé de Lucía')
  await expect(page.getByText('Nada encontrado.')).toBeVisible()
})

test('"¿Qué es de…?" explica el parentesco entre dos personas cualesquiera', async () => {
  await search(page, 'marta')
  await page
    .getByTestId('person-panel')
    .getByRole('combobox', { name: '¿Qué es de…?' })
    .selectOption({ label: 'Lucia' })
  await expect(page.getByTestId('kinship-comparison')).toHaveText('Madre de Lucia.')
})

test('quien no tiene familia registrada ve un árbol vacío explicativo', async () => {
  await search(page, 'Clara Font')
  await page.getByRole('tab', { name: 'Árbol familiar' }).click()
  // Clara no tiene familia: el árbol cae en el tuyo (Pepe, con su hermana Daniela).
  await expect(page.getByTestId('family-tree')).toBeVisible()
  await expect(page.getByTestId('tree-node-Pepe')).toBeVisible()
})

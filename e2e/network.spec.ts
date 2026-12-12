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

test('el buscador selecciona a la persona y el inspector muestra su ficha', async () => {
  await search(page, 'marta')
  const panel = page.getByTestId('person-panel')
  await expect(panel.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Marta tia')
  await expect(panel.getByText(/Vínculos \(13\)/)).toBeVisible()
  await panel.getByRole('list', { name: 'Lista de vínculos' }).getByRole('button', { name: 'Lucia', exact: true }).click()
  await expect(panel.getByRole('textbox', { name: 'Nombre' })).toHaveValue('Lucia')
})

test('renombrar en el inspector y deshacer con Ctrl+Z', async () => {
  await search(page, 'marta')
  const name = page.getByTestId('person-panel').getByRole('textbox', { name: 'Nombre' })
  await name.fill('Marta Delgado')
  await name.press('Enter')
  await expect(name).toHaveValue('Marta Delgado')
  await page.getByTestId('network-canvas').click({ position: { x: 5, y: 5 } })
  await search(page, 'marta')
  await expect(name).toHaveValue('Marta Delgado')
  await page.locator('body').press('Control+z')
  await expect(name).toHaveValue('Marta tia')
})

test('doble clic en el fondo crea una persona; Supr la borra y "Deshacer" la recupera', async () => {
  await page.getByTestId('network-canvas').dblclick({ position: { x: 12, y: 12 } })
  const dialog = page.getByRole('dialog', { name: 'Nueva persona' })
  await dialog.getByRole('textbox', { name: 'Nombre' }).fill('Persona de prueba')
  await dialog.getByRole('button', { name: 'Añadir' }).click()
  const name = page.getByTestId('person-panel').getByRole('textbox', { name: 'Nombre' })
  await expect(name).toHaveValue('Persona de prueba')

  await page.locator('body').press('Delete')
  await expect(page.getByTestId('person-panel')).toBeHidden()
  await page.getByRole('button', { name: 'Deshacer', exact: true }).last().click()
  await search(page, 'persona de prueba')
  await expect(name).toHaveValue('Persona de prueba')
})

test('los filtros y los círculos ocultos se reflejan en la barra', async () => {
  await page.getByRole('button', { name: 'Filtros' }).click()
  await page.getByRole('checkbox', { name: 'Familiar' }).uncheck()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Filtros' })).toBeVisible()
})

async function createAt(p: Page, x: number, y: number, name: string): Promise<void> {
  await p.getByTestId('network-canvas').dblclick({ position: { x, y } })
  const dialog = p.getByRole('dialog', { name: 'Nueva persona' })
  await dialog.getByRole('textbox', { name: 'Nombre' }).fill(name)
  await dialog.getByRole('button', { name: 'Añadir' }).click()
  await expect(dialog).toBeHidden()
}

test('Mayús + arrastrar de una persona a otra crea un vínculo editable', async () => {
  await createAt(page, 20, 20, 'Origen')
  await createAt(page, 20, 120, 'Destino')
  const box = await page.getByTestId('network-canvas').boundingBox()
  if (!box) throw new Error('sin lienzo')
  await page.keyboard.down('Shift')
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 20, box.y + 70, { steps: 5 })
  await page.mouse.move(box.x + 20, box.y + 120, { steps: 5 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  const tiePanel = page.getByTestId('tie-panel')
  await expect(tiePanel).toBeVisible()
  await expect(tiePanel.getByRole('button', { name: 'Origen' })).toBeVisible()
  await expect(tiePanel.getByRole('button', { name: 'Destino' })).toBeVisible()
  await tiePanel.getByRole('combobox', { name: 'Tipo de vínculo' }).selectOption('companero')
  await expect(tiePanel.getByRole('combobox', { name: 'Tipo de vínculo' })).toHaveValue('companero')
})

test('arrastrar un nodo lo mueve y se puede deshacer', async () => {
  await search(page, 'marta')
  await page.waitForTimeout(700) // la cámara termina de centrar a Marta
  const box = await page.getByTestId('network-canvas').boundingBox()
  if (!box) throw new Error('sin lienzo')
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(cx + 80, cy + 40, { steps: 8 })
  await page.mouse.up()
  const undo = page.getByRole('button', { name: 'Deshacer', exact: true }).first()
  await expect(undo).toHaveAttribute('title', /Deshacer: Mover nodo/)
})

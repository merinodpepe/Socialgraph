import { resolve } from 'node:path'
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

function inDays(days: number): { iso: string; birthYear: string } {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  const birth = `1990-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  return { iso: birth, birthYear: '1990' }
}

test('ficha completa: foto, datos, contacto, etiquetas y notas; todo se guarda', async () => {
  await search(page, 'marta')
  const card = page.getByTestId('person-panel')
  await expect(card.getByText(/Ficha al \d+% · falta/)).toBeVisible()

  // Foto: el diálogo nativo devuelve el icono de la app como imagen de prueba.
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, resolve('resources/icon.png'))
  await card.getByRole('button', { name: 'Añadir foto' }).click()
  const img = card.getByRole('button', { name: 'Cambiar foto' }).locator('img')
  await expect(img).toHaveAttribute('src', /^sg-photo:\/\/p\/.+\.jpg$/)
  await expect
    .poll(() => img.evaluate((el) => ('naturalWidth' in el ? Number(el.naturalWidth) : 0)))
    .toBe(512)

  const { iso } = inDays(3)
  await card.getByRole('textbox', { name: 'Cumpleaños' }).fill(iso)
  await card.getByRole('textbox', { name: 'Cumpleaños' }).press('Enter')
  await expect(card.getByText(/años · cumple en 3 días/)).toBeVisible()
  const birthdays = page.getByRole('region', { name: 'Próximos cumpleaños' })
  await expect(birthdays.getByText('Marta tia')).toBeVisible()
  await expect(birthdays.getByText('en 3 días')).toBeVisible()

  await card.getByRole('textbox', { name: 'Teléfono' }).fill('600 000 000')
  await card.getByRole('textbox', { name: 'Teléfono' }).press('Enter')
  await card.getByRole('textbox', { name: 'Red social' }).fill('Instagram')
  await card.getByRole('textbox', { name: 'Usuario' }).fill('@marta')
  await card.getByRole('button', { name: 'Añadir red social' }).click()
  await expect(card.getByText('@marta')).toBeVisible()

  await card.getByRole('textbox', { name: 'Nueva etiqueta' }).fill('madrina')
  await card.getByRole('textbox', { name: 'Nueva etiqueta' }).press('Enter')
  await expect(card.getByText('madrina')).toBeVisible()

  await card.getByRole('button', { name: 'Editar notas' }).click()
  await card.getByRole('textbox', { name: 'Notas' }).fill('Le encanta **el mar**\n- pádel\n- cocina')
  await card.getByRole('textbox', { name: 'Apodo' }).click() // salir del textarea guarda
  await expect(card.locator('strong', { hasText: 'el mar' })).toBeVisible()
  await expect(card.getByRole('listitem').filter({ hasText: 'pádel' })).toBeVisible()
  await expect(card.getByText(/Ficha al/)).toBeHidden() // ya está completa

  await app.close()
  ;({ app, page } = await launch(data.dir))
  await search(page, 'marta')
  const again = page.getByTestId('person-panel')
  await expect(again.getByText('@marta')).toBeVisible()
  await expect(again.getByText('madrina')).toBeVisible()
  await expect(again.locator('strong', { hasText: 'el mar' })).toBeVisible()
  await expect(again.getByRole('button', { name: 'Cambiar foto' }).locator('img')).toHaveAttribute(
    'src',
    /sg-photo/,
  )
})

test('los vínculos de la ficha se pueden ordenar por nombre', async () => {
  await search(page, 'marta')
  const card = page.getByTestId('person-panel')
  await card.getByRole('button', { name: /por cercanía/ }).click()
  await expect(card.getByRole('button', { name: /por nombre/ })).toBeVisible()
  const names = await card
    .getByRole('list', { name: 'Lista de vínculos' })
    .locator('li button.flex-1')
    .allTextContents()
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'es')))
})

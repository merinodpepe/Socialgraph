import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { type ElectronApplication, _electron as electron, expect, type Page } from '@playwright/test'

export const LEGACY_FIXTURE = resolve('tests/fixtures/legacy-mis-amistades.json')

export function tempUserData(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'social-graph-e2e-'))
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

/** Arranca la app con datos aislados. El diálogo nativo de abrir se sustituye por `openFile`. */
export async function launch(
  userData: string,
  openFile: string = LEGACY_FIXTURE,
): Promise<{ app: ElectronApplication; page: Page }> {
  // Si se hereda ELECTRON_RUN_AS_NODE (lo pone VS Code), Electron arranca como Node puro y no abre ventana.
  const { ELECTRON_RUN_AS_NODE: _ignored, ...env } = process.env
  const app = await electron.launch({ args: ['.'], env: { ...env, SOCIAL_GRAPH_USER_DATA: userData } })
  const page = await app.firstWindow()
  await expect(page.getByRole('tab', { name: 'Red' })).toBeVisible()
  await app.evaluate(({ dialog }, path) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
  }, openFile)
  return { app, page }
}

/** Importa el JSON antiguo aceptando todo lo propuesto por el asistente. */
export async function importLegacy(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Importar JSON/ }).click()
  const wizard = page.getByRole('dialog', { name: 'Importar datos de la versión anterior' })
  await wizard.getByRole('button', { name: 'Importar', exact: true }).click()
  await expect(wizard).toBeHidden()
}

export async function search(page: Page, text: string): Promise<void> {
  await page.keyboard.press('Control+k')
  await page.getByRole('textbox', { name: 'Buscar personas o círculos' }).fill(text)
  await page.keyboard.press('Enter')
}

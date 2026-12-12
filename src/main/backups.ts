import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'

const DAILY_PREFIX = 'diaria-'
const PRE_IMPORT_PREFIX = 'antes-de-importar-'
export const DAILY_KEEP = 14
export const PRE_IMPORT_KEEP = 5

/** Copia diaria: una por día como mucho; se conservan las últimas DAILY_KEEP. */
export function dailyBackup(db: DatabaseSync, dir: string, today = new Date()): string | null {
  mkdirSync(dir, { recursive: true })
  const name = `${DAILY_PREFIX}${today.toISOString().slice(0, 10)}.db`
  if (readdirSync(dir).includes(name)) return null
  const path = join(dir, name)
  db.prepare('VACUUM INTO ?').run(path)
  prune(dir, DAILY_PREFIX, DAILY_KEEP)
  return path
}

/** Copia justo antes de sustituir los datos; se conservan las últimas PRE_IMPORT_KEEP. */
export function preImportBackup(db: DatabaseSync, dir: string, now = new Date()): string {
  mkdirSync(dir, { recursive: true })
  const stamp = now.toISOString().replace(/[:.]/g, '-')
  const path = join(dir, `${PRE_IMPORT_PREFIX}${stamp}.db`)
  db.prepare('VACUUM INTO ?').run(path)
  prune(dir, PRE_IMPORT_PREFIX, PRE_IMPORT_KEEP)
  return path
}

function prune(dir: string, prefix: string, keep: number): void {
  const files = readdirSync(dir)
    .filter((f) => f.startsWith(prefix))
    .sort()
  for (const f of files.slice(0, Math.max(0, files.length - keep))) rmSync(join(dir, f))
}

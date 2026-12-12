import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { DAILY_KEEP, dailyBackup, PRE_IMPORT_KEEP, preImportBackup } from '@main/backups'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

let dir: string
let db: DatabaseSync

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sg-backups-'))
  db = new DatabaseSync(':memory:')
  db.exec("CREATE TABLE t (x); INSERT INTO t VALUES ('hola')")
})

afterEach(() => {
  db.close()
  rmSync(dir, { recursive: true, force: true })
})

describe('copias de seguridad', () => {
  it('hace una copia diaria legible y no repite el mismo día', () => {
    const path = dailyBackup(db, dir, new Date('2026-09-26T10:00:00Z'))
    expect(path).not.toBeNull()
    expect(dailyBackup(db, dir, new Date('2026-09-26T18:00:00Z'))).toBeNull()
    const copy = new DatabaseSync(path ?? '')
    expect(copy.prepare('SELECT x FROM t').get()?.x).toBe('hola')
    copy.close()
  })

  it(`conserva solo las últimas ${DAILY_KEEP} copias diarias`, () => {
    for (let d = 1; d <= DAILY_KEEP + 3; d++) {
      dailyBackup(db, dir, new Date(Date.UTC(2026, 0, d)))
    }
    const files = readdirSync(dir).sort()
    expect(files).toHaveLength(DAILY_KEEP)
    expect(files[0]).toBe('diaria-2026-01-04.db')
  })

  it(`conserva solo las últimas ${PRE_IMPORT_KEEP} copias previas a importar`, () => {
    for (let i = 0; i < PRE_IMPORT_KEEP + 2; i++) {
      preImportBackup(db, dir, new Date(Date.UTC(2026, 0, 1, 0, 0, i)))
    }
    expect(readdirSync(dir)).toHaveLength(PRE_IMPORT_KEEP)
  })
})

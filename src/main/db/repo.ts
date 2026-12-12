import { DatabaseSync } from 'node:sqlite'
import type { HistoryInfo } from '@shared/ipc'
import { type Command, type Op, OpSchema, type Row, type Snapshot, type TableName } from '@shared/schema'
import { z } from 'zod'
import { migrate } from './migrations'
import { decodeRow, encodeRow, INSERT_ORDER, TABLES } from './tables'

/** Máximo de pasos que se pueden deshacer. */
export const HISTORY_LIMIT = 500

const OpsSchema = z.array(OpSchema)

export interface AppliedChange {
  label: string
  ops: Op[]
}

/**
 * Acceso a la base de datos. Todo cambio pasa por aquí dentro de una transacción:
 * o se aplica entero o no se aplica nada. La inversa de cada comando se calcula leyendo
 * el estado anterior, así deshacer nunca depende de que alguien la escriba a mano.
 */
export class Repo {
  readonly db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec('PRAGMA journal_mode = WAL')
    this.db.exec('PRAGMA foreign_keys = ON')
    migrate(this.db)
  }

  close(): void {
    this.db.close()
  }

  snapshot(): Snapshot {
    return {
      persons: this.all('persons'),
      circles: this.all('circles'),
      memberships: this.all('memberships'),
      familyLinks: this.all('familyLinks'),
      ties: this.all('ties'),
      layout: this.all('layout'),
    }
  }

  /** Aplica un comando y lo apunta en el historial. Devuelve las operaciones aplicadas. */
  apply(command: Command): AppliedChange {
    this.transaction(() => {
      const inverse: Op[] = []
      for (const op of command.ops) {
        const inv = this.inverseOf(op)
        if (inv) inverse.push(inv)
        this.exec(op)
      }
      inverse.reverse()
      this.db.prepare('DELETE FROM history WHERE undone = 1').run()
      this.db
        .prepare('INSERT INTO history (label, ops, inverse, at) VALUES (?, ?, ?, ?)')
        .run(command.label, JSON.stringify(command.ops), JSON.stringify(inverse), new Date().toISOString())
      this.db.prepare('DELETE FROM history WHERE id <= (SELECT MAX(id) FROM history) - ?').run(HISTORY_LIMIT)
    })
    return { label: command.label, ops: command.ops }
  }

  undo(): AppliedChange | null {
    const entry = this.db
      .prepare('SELECT id, label, inverse FROM history WHERE undone = 0 ORDER BY id DESC LIMIT 1')
      .get()
    if (!entry) return null
    const ops = OpsSchema.parse(JSON.parse(String(entry.inverse)))
    this.transaction(() => {
      for (const op of ops) this.exec(op)
      this.db.prepare('UPDATE history SET undone = 1 WHERE id = ?').run(entry.id ?? null)
    })
    return { label: String(entry.label), ops }
  }

  redo(): AppliedChange | null {
    const entry = this.db
      .prepare('SELECT id, label, ops FROM history WHERE undone = 1 ORDER BY id ASC LIMIT 1')
      .get()
    if (!entry) return null
    const ops = OpsSchema.parse(JSON.parse(String(entry.ops)))
    this.transaction(() => {
      for (const op of ops) this.exec(op)
      this.db.prepare('UPDATE history SET undone = 0 WHERE id = ?').run(entry.id ?? null)
    })
    return { label: String(entry.label), ops }
  }

  history(): HistoryInfo {
    const undo = this.db.prepare('SELECT label FROM history WHERE undone = 0 ORDER BY id DESC LIMIT 1').get()
    const redo = this.db.prepare('SELECT label FROM history WHERE undone = 1 ORDER BY id ASC LIMIT 1').get()
    return {
      undoLabel: undo ? String(undo.label) : null,
      redoLabel: redo ? String(redo.label) : null,
    }
  }

  /** Sustituye todos los datos (importar). Vacía el historial: no se puede deshacer, por eso se hace copia antes. */
  replaceAll(snapshot: Snapshot): void {
    this.transaction(() => {
      for (const table of [...INSERT_ORDER].reverse())
        this.db.prepare(`DELETE FROM ${TABLES[table].sql}`).run()
      this.db.prepare('DELETE FROM history').run()
      for (const table of INSERT_ORDER) {
        for (const row of snapshot[table]) this.upsert(table, row)
      }
    })
  }

  /** Preferencias de visualización (filtros, ocultos…). No entran en el historial de deshacer. */
  getViewState(key: string): unknown {
    const row = this.db.prepare('SELECT value FROM view_state WHERE key = ?').get(key)
    return row ? JSON.parse(String(row.value)) : null
  }

  setViewState(key: string, value: unknown): void {
    this.db
      .prepare(
        'INSERT INTO view_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      )
      .run(key, JSON.stringify(value))
  }

  private all<T extends TableName>(table: T): Row<T>[] {
    return this.db
      .prepare(`SELECT * FROM ${TABLES[table].sql}`)
      .all()
      .map((raw) => decodeRow(table, raw))
  }

  private get<T extends TableName>(table: T, id: string): Row<T> | null {
    const raw = this.db.prepare(`SELECT * FROM ${TABLES[table].sql} WHERE id = ?`).get(id)
    return raw ? decodeRow(table, raw) : null
  }

  private inverseOf(op: Op): Op | null {
    const id = op.op === 'upsert' ? op.row.id : op.id
    const previous = this.previousRowOp(op.table, id)
    if (op.op === 'upsert') return previous ?? { op: 'delete', table: op.table, id }
    return previous
  }

  /** Operación que restaura la fila tal y como está ahora (o null si no existe). */
  private previousRowOp(table: TableName, id: string): Op | null {
    switch (table) {
      case 'persons': {
        const row = this.get('persons', id)
        return row && { op: 'upsert', table, row }
      }
      case 'circles': {
        const row = this.get('circles', id)
        return row && { op: 'upsert', table, row }
      }
      case 'memberships': {
        const row = this.get('memberships', id)
        return row && { op: 'upsert', table, row }
      }
      case 'familyLinks': {
        const row = this.get('familyLinks', id)
        return row && { op: 'upsert', table, row }
      }
      case 'ties': {
        const row = this.get('ties', id)
        return row && { op: 'upsert', table, row }
      }
      case 'layout': {
        const row = this.get('layout', id)
        return row && { op: 'upsert', table, row }
      }
    }
  }

  private exec(op: Op): void {
    if (op.op === 'delete') {
      this.db.prepare(`DELETE FROM ${TABLES[op.table].sql} WHERE id = ?`).run(op.id)
      return
    }
    switch (op.table) {
      case 'persons':
        this.upsert('persons', op.row)
        break
      case 'circles':
        this.upsert('circles', op.row)
        break
      case 'memberships':
        this.upsert('memberships', op.row)
        break
      case 'familyLinks':
        this.upsert('familyLinks', op.row)
        break
      case 'ties':
        this.upsert('ties', op.row)
        break
      case 'layout':
        this.upsert('layout', op.row)
        break
    }
  }

  private upsert<T extends TableName>(table: T, row: Row<T>): void {
    const spec = TABLES[table]
    const cols = spec.columns.map(([, col]) => col)
    const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`)
    this.db
      .prepare(
        `INSERT INTO ${spec.sql} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
         ON CONFLICT (id) DO UPDATE SET ${updates.join(', ')}`,
      )
      .run(...encodeRow(table, row))
  }

  /** Transacción con claves foráneas diferidas: el orden de las operaciones dentro de un comando da igual. */
  private transaction(fn: () => void): void {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db.exec('PRAGMA defer_foreign_keys = ON')
      fn()
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
}

import type { Op, Snapshot, TableName } from './schema'

/**
 * Aplica operaciones a una foto en memoria y devuelve una nueva (no muta la original).
 * Las tablas que no se tocan conservan la misma referencia, así React no repinta lo que no cambió.
 */
export function applyOps(snapshot: Snapshot, ops: readonly Op[]): Snapshot {
  return {
    persons: applyTable(snapshot.persons, ops, 'persons', (o) =>
      o.op === 'upsert' && o.table === 'persons' ? o.row : null,
    ),
    circles: applyTable(snapshot.circles, ops, 'circles', (o) =>
      o.op === 'upsert' && o.table === 'circles' ? o.row : null,
    ),
    memberships: applyTable(snapshot.memberships, ops, 'memberships', (o) =>
      o.op === 'upsert' && o.table === 'memberships' ? o.row : null,
    ),
    familyLinks: applyTable(snapshot.familyLinks, ops, 'familyLinks', (o) =>
      o.op === 'upsert' && o.table === 'familyLinks' ? o.row : null,
    ),
    ties: applyTable(snapshot.ties, ops, 'ties', (o) =>
      o.op === 'upsert' && o.table === 'ties' ? o.row : null,
    ),
    layout: applyTable(snapshot.layout, ops, 'layout', (o) =>
      o.op === 'upsert' && o.table === 'layout' ? o.row : null,
    ),
  }
}

function applyTable<R extends { id: string }>(
  rows: R[],
  ops: readonly Op[],
  table: TableName,
  upsertedRow: (op: Op) => R | null,
): R[] {
  if (!ops.some((o) => o.table === table)) return rows
  const map = new Map(rows.map((r) => [r.id, r]))
  for (const op of ops) {
    if (op.table !== table) continue
    const row = upsertedRow(op)
    if (row) map.set(row.id, row)
    else if (op.op === 'delete') map.delete(op.id)
  }
  return [...map.values()]
}

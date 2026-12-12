import { applyOps } from '@shared/ops'
import { emptySnapshot, type Op, type Snapshot } from '@shared/schema'
import { circle, membership, person, tie } from '../fixtures'

/** Red sintética grande y realista: grupos densos, algunos puentes y un "yo" muy conectado. */
export function syntheticNetwork(persons: number, ties: number, circles: number, seed = 1): Snapshot {
  let s = seed
  const rand = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  const ops: Op[] = [{ op: 'upsert', table: 'persons', row: person('me', { isMe: true }) }]
  for (let c = 0; c < circles; c++)
    ops.push({ op: 'upsert', table: 'circles', row: circle(`c${c}`, { name: `Círculo ${c}`, sort: c }) })
  const groupOf = (i: number) => i % circles
  for (let i = 0; i < persons; i++) {
    ops.push({ op: 'upsert', table: 'persons', row: person(`p${i}`, { name: `Persona ${i}` }) })
    ops.push({ op: 'upsert', table: 'memberships', row: membership(`p${i}`, `c${groupOf(i)}`, true) })
  }
  for (let t = 0; t < ties; t++) {
    const a = Math.floor(rand() * persons)
    // 85 % de los vínculos dentro del mismo grupo.
    const b =
      rand() < 0.85 ? (a + circles * (1 + Math.floor(rand() * 20))) % persons : Math.floor(rand() * persons)
    if (a === b) continue
    ops.push({
      op: 'upsert',
      table: 'ties',
      row: tie(`t${t}`, `p${a}`, `p${b}`, {
        closeness: Math.max(-5, Math.min(5, Math.round(rand() * 10 - 3))),
      }),
    })
  }
  for (let i = 0; i < persons; i += 25)
    ops.push({ op: 'upsert', table: 'ties', row: tie(`m${i}`, 'me', `p${i}`, { closeness: 4 }) })
  return applyOps(emptySnapshot(), ops)
}

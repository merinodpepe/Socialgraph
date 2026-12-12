import type { NodeAttrs } from '@domain/graph-model'
import { relationship } from '@domain/kinship/kinship'
import { useGenealogy } from '@renderer/hooks/useGenealogy'
import { useData } from '@renderer/store/data'
import { useMemo } from 'react'
import { Avatar } from '../person-card/Avatar'

/** Tarjeta que aparece al pasar el ratón por un nodo (persona o círculo colapsado). */
export function HoverCard({
  nodeId,
  attrs,
  x,
  y,
}: {
  nodeId: string
  attrs: NodeAttrs
  x: number
  y: number
}) {
  const snapshot = useData((s) => s.snapshot)
  const genealogy = useGenealogy()
  const info = useMemo(() => {
    const circle = snapshot.circles.find((c) => c.id === attrs.primaryCircleId)
    if (attrs.kind === 'circle') {
      return {
        person: null,
        title: circle?.name ?? attrs.label,
        subtitle: `${attrs.memberCount} personas · clic para expandir`,
      }
    }
    const person = snapshot.persons.find((p) => p.id === nodeId) ?? null
    const ties = snapshot.ties.filter((t) => t.a === nodeId || t.b === nodeId).length
    const me = snapshot.persons.find((p) => p.isMe)
    const kinship = me && me.id !== nodeId ? relationship(genealogy, me.id, nodeId) : null
    const parts = [
      kinship ? `Tu ${kinship.term}` : null,
      circle?.name ?? 'Sin círculo',
      `${ties} vínculo${ties === 1 ? '' : 's'}`,
    ]
    return { person, title: attrs.label, subtitle: parts.filter(Boolean).join(' · ') }
  }, [snapshot, nodeId, attrs, genealogy])
  return (
    <div
      className="pointer-events-none absolute z-10 flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2 shadow-lg"
      style={{ left: x + 14, top: y + 14 }}
      role="tooltip"
    >
      {info.person ? (
        <Avatar person={info.person} color={attrs.color} />
      ) : (
        <span className="size-9 rounded-full" style={{ background: attrs.color }} aria-hidden />
      )}
      <span className="flex flex-col">
        <span className="font-medium text-sm">{info.title}</span>
        <span className="text-muted text-xs">{info.subtitle}</span>
      </span>
    </div>
  )
}

import { NO_CIRCLE_COLOR } from '@domain/encoding'
import { buildFamilyTree } from '@domain/family-tree'
import { relationship } from '@domain/kinship/kinship'
import { useGenealogy } from '@renderer/hooks/useGenealogy'
import { cn } from '@renderer/lib/cn'
import { useData } from '@renderer/store/data'
import { useSelection } from '@renderer/store/selection'
import { EmptyState } from '@renderer/ui/EmptyState'
import type { Person } from '@shared/schema'
import {
  Background,
  Controls,
  type Edge,
  Handle,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { GitFork } from 'lucide-react'
import { memo, useEffect, useMemo, useState } from 'react'
import { Avatar } from '../person-card/Avatar'
import { layoutTree, PERSON_H, PERSON_W, UNION_SIZE } from './layoutTree'

type PersonData = {
  person: Person
  color: string
  kinship: string | null
  isFocus: boolean
  selected: boolean
}
type PersonNodeType = Node<PersonData, 'person'>
type UnionNodeType = Node<Record<string, never>, 'union'>

const PersonNode = memo(function PersonNode({ data }: NodeProps<PersonNodeType>) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 rounded-lg border bg-surface px-2 text-fg shadow-sm',
        data.isFocus ? 'border-accent ring-2 ring-accent' : data.selected ? 'border-accent' : 'border-border',
      )}
      style={{ width: PERSON_W, height: PERSON_H, borderLeft: `5px solid ${data.color}` }}
      data-testid={`tree-node-${data.person.name}`}
    >
      <Handle type="target" position={Position.Top} className="!opacity-0" />
      <Avatar person={data.person} color={data.color} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-sm">{data.person.name}</span>
        {data.kinship && <span className="truncate text-muted text-xs">{data.kinship}</span>}
      </span>
      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
    </div>
  )
})

function UnionNode() {
  return (
    <div className="rounded-full bg-muted" style={{ width: UNION_SIZE, height: UNION_SIZE }}>
      <Handle type="target" position={Position.Top} className="!opacity-0" />
      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
    </div>
  )
}

const NODE_TYPES = { person: PersonNode, union: UnionNode }

/** Árbol familiar de la persona seleccionada (o el tuyo), con el parentesco de cada uno. */
export function FamilyTreeView() {
  const snapshot = useData((s) => s.snapshot)
  const selection = useSelection((s) => s.selection)
  const genealogy = useGenealogy()
  const [positions, setPositions] = useState<Map<string, { x: number; y: number }> | null>(null)

  const me = snapshot.persons.find((p) => p.isMe)
  const selectedId = selection?.kind === 'person' ? selection.id : null
  const hasFamily = (id: string) => snapshot.familyLinks.some((f) => f.a === id || f.b === id)
  const focusId = selectedId && hasFamily(selectedId) ? selectedId : (me?.id ?? null)
  const tree = useMemo(() => (focusId ? buildFamilyTree(snapshot, focusId) : null), [snapshot, focusId])

  useEffect(() => {
    let cancelled = false
    setPositions(null)
    if (tree && tree.persons.length > 1) {
      void layoutTree(tree).then((p) => {
        if (!cancelled) setPositions(p)
      })
    }
    return () => {
      cancelled = true
    }
  }, [tree])

  const { nodes, edges } = useMemo(() => {
    if (!tree || !positions || !focusId) return { nodes: [], edges: [] }
    const personById = new Map(snapshot.persons.map((p) => [p.id, p]))
    const colorOf = new Map(snapshot.circles.map((c) => [c.id, c.color]))
    const primary = new Map(
      snapshot.memberships.filter((m) => m.isPrimary).map((m) => [m.personId, m.circleId]),
    )
    const nodes: Array<PersonNodeType | UnionNodeType> = []
    for (const id of tree.persons) {
      const person = personById.get(id)
      if (!person) continue
      const k = id === focusId ? null : relationship(genealogy, focusId, id)
      nodes.push({
        id,
        type: 'person',
        position: positions.get(id) ?? { x: 0, y: 0 },
        data: {
          person,
          color: colorOf.get(primary.get(id) ?? '') ?? NO_CIRCLE_COLOR,
          kinship: id === focusId ? (person.isMe ? 'Tú' : 'Centro del árbol') : (k?.term ?? null),
          isFocus: id === focusId,
          selected: id === selectedId,
        },
        draggable: false,
      })
    }
    for (const u of tree.unions) {
      nodes.push({
        id: u.id,
        type: 'union',
        position: positions.get(u.id) ?? { x: 0, y: 0 },
        data: {},
        draggable: false,
        selectable: false,
      })
    }
    const stroke = { stroke: 'var(--color-muted)', strokeWidth: 1.5 }
    const edges: Edge[] = tree.unions.flatMap((u) => [
      ...u.partners.map((p) => ({
        id: `${p}->${u.id}`,
        source: p,
        target: u.id,
        type: 'smoothstep',
        style: stroke,
      })),
      ...u.children.map((c) => ({
        id: `${u.id}->${c}`,
        source: u.id,
        target: c,
        type: 'smoothstep',
        style: stroke,
      })),
    ])
    return { nodes, edges }
  }, [tree, positions, snapshot, genealogy, focusId, selectedId])

  if (tree && tree.persons.length > 1 && nodes.length === 0) return null // calculando la disposición

  if (!focusId || !tree || tree.persons.length <= 1) {
    const name = snapshot.persons.find((p) => p.id === focusId)?.name ?? 'Esta persona'
    return (
      <EmptyState icon={GitFork} title="Sin árbol familiar">
        {name} no tiene familia registrada. Abre su ficha y usa «+ Padre/madre», «+ Hijo/a», «+ Pareja» o «+
        Hermano/a».
      </EmptyState>
    )
  }

  return (
    <div className="absolute inset-0" data-testid="family-tree">
      <ReactFlow
        // Se vuelve a montar al cambiar de familia para encuadrarla entera (fitView al montar).
        key={focusId}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        nodesConnectable={false}
        minZoom={0.1}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) =>
          node.type === 'person' && useSelection.getState().select({ kind: 'person', id: node.id })
        }
        onPaneClick={() => useSelection.getState().select(null)}
        colorMode="system"
      >
        <Background gap={24} color="var(--color-border)" />
        <Controls showInteractive={false} />
      </ReactFlow>
      <p className="pointer-events-none absolute top-3 left-3 rounded-md bg-surface/90 px-3 py-1.5 text-muted text-xs shadow">
        {tree.persons.length} personas · clic en alguien para centrar el árbol en su familia
      </p>
    </div>
  )
}

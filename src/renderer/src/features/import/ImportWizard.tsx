import type { Classification, ImportPlan } from '@domain/legacy-import/analyze'
import { buildSnapshot } from '@domain/legacy-import/build'
import { cn } from '@renderer/lib/cn'
import { useData } from '@renderer/store/data'
import { toast } from '@renderer/store/toasts'
import { Button } from '@renderer/ui/Button'
import { Dialog } from '@renderer/ui/Dialog'
import { Select } from '@renderer/ui/Select'
import { AlertTriangle, ArrowLeftRight, RotateCcw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  CLASSIFICATION_OPTIONS,
  circleTree,
  classificationValue,
  type ParentOverride,
  parseClassification,
  resolveParents,
} from './wizardState'

const STEPS = ['Resumen', 'Círculos', 'Vínculos', 'Padres y madres'] as const

interface ImportWizardProps {
  plan: ImportPlan
  fileName: string
  onClose: () => void
}

export function ImportWizard({ plan, fileName, onClose }: ImportWizardProps) {
  const [step, setStep] = useState(0)
  const [rules, setRules] = useState<Map<string, Classification>>(
    () => new Map(plan.labelRules.map((r) => [r.key, r.suggestion])),
  )
  const [circleParents, setCircleParents] = useState<Map<string, string | null>>(
    () => new Map(plan.circles.map((c) => [c.key, c.suggestedParent])),
  )
  const [overrides, setOverrides] = useState<Map<number, ParentOverride>>(() => new Map())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasData = useData((s) => s.snapshot.persons.length > 0)
  const replaceAll = useData((s) => s.replaceAll)

  const parents = useMemo(() => resolveParents(plan, rules, overrides), [plan, rules, overrides])
  const nameOf = useMemo(() => new Map(plan.persons.map((p) => [p.key, p.name])), [plan])
  const countKind = (kind: Classification['kind']) =>
    plan.edges.filter((e) => !e.special && rules.get(e.labelKey)?.kind === kind).length

  async function doImport() {
    setBusy(true)
    setError(null)
    try {
      const { snapshot, report } = buildSnapshot(plan, {
        rules,
        circleParents,
        parents: parents.filter((p) => !p.excluded),
      })
      await replaceAll(snapshot)
      onClose()
      const skipped = report.skipped.length ? ` · ${report.skipped.length} relaciones omitidas` : ''
      toast(
        `Importado: ${report.persons} personas, ${report.ties} vínculos, ${report.circles} círculos, ${report.parentLinks} relaciones padre/madre${skipped}.`,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const setOverride = (edgeIndex: number, value: ParentOverride | null) =>
    setOverrides((prev) => {
      const next = new Map(prev)
      if (value) next.set(edgeIndex, value)
      else next.delete(edgeIndex)
      return next
    })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Importar datos de la versión anterior"
      description={`${fileName} · revisa cada paso o importa directamente con lo propuesto.`}
      className="h-[86vh] w-[min(94vw,1000px)]"
    >
      <nav className="flex gap-1 border-border border-b px-5 py-2" aria-label="Pasos">
        {STEPS.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(i)}
            aria-current={i === step ? 'step' : undefined}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm',
              i === step ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
            )}
          >
            {i + 1}. {label}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {step === 0 && (
          <SummaryStep
            plan={plan}
            parentCount={parents.filter((p) => !p.excluded).length}
            partnerCount={countKind('partner')}
            siblingCount={countKind('sibling')}
            flagged={parents.filter((p) => p.note && !p.excluded && !p.flipped).length}
            unrecognized={plan.labelRules.filter((r) => r.unrecognized).length}
          />
        )}
        {step === 1 && (
          <CirclesStep
            plan={plan}
            parents={circleParents}
            onChange={(key, parent) => setCircleParents((prev) => new Map(prev).set(key, parent))}
          />
        )}
        {step === 2 && (
          <LabelsStep
            plan={plan}
            rules={rules}
            onChange={(key, c) => setRules((prev) => new Map(prev).set(key, c))}
          />
        )}
        {step === 3 && (
          <section aria-label="Padres y madres">
            <p className="mb-3 text-muted text-sm">
              La versión anterior no guardaba bien quién es el padre o la madre. Comprueba cada fila: pulsa{' '}
              <ArrowLeftRight className="inline size-3.5" aria-label="invertir" /> si está al revés, o
              descártala si no es una relación padre/madre (la conexión se conserva igualmente como vínculo
              familiar).
            </p>
            {parents.length === 0 && (
              <p className="text-muted text-sm">Ninguna etiqueta está clasificada como padre/madre.</p>
            )}
            <ul className="flex flex-col gap-1">
              {[...parents]
                .sort((a, b) => Number(!!b.note) - Number(!!a.note))
                .map((p) => (
                  <li
                    key={p.edgeIndex}
                    className={cn(
                      'flex items-center gap-3 rounded-md border px-3 py-2 text-sm',
                      p.excluded
                        ? 'border-border opacity-50'
                        : p.note
                          ? 'border-amber-500/50 bg-amber-500/10'
                          : 'border-border',
                    )}
                  >
                    <span className="flex-1">
                      <strong>{nameOf.get(p.parentKey)}</strong>
                      <span className="text-muted"> es padre/madre de </span>
                      <strong>{nameOf.get(p.childKey)}</strong>
                      <span className="ml-2 text-muted text-xs">(etiqueta: {p.label})</span>
                      {p.note && !p.excluded && (
                        <span className="mt-0.5 flex items-center gap-1 text-amber-600 text-xs dark:text-amber-400">
                          <AlertTriangle className="size-3" aria-hidden /> {p.note}
                        </span>
                      )}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={p.excluded}
                      title="Invertir: el otro es el padre/madre"
                      onClick={() => setOverride(p.edgeIndex, p.flipped ? null : 'flip')}
                    >
                      <ArrowLeftRight className="size-3.5" /> Invertir
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setOverride(p.edgeIndex, p.excluded ? null : 'exclude')}
                    >
                      {p.excluded ? <RotateCcw className="size-3.5" /> : <Trash2 className="size-3.5" />}
                      {p.excluded ? 'Incluir' : 'Descartar'}
                    </Button>
                  </li>
                ))}
            </ul>
          </section>
        )}
      </div>

      <footer className="flex items-center gap-3 border-border border-t px-5 py-3">
        {error ? (
          <p className="flex-1 text-red-500 text-sm" role="alert">
            {error}
          </p>
        ) : (
          <p className="flex-1 text-muted text-xs">
            {hasData
              ? 'Se sustituirán los datos actuales. Antes se hace una copia de seguridad automática.'
              : 'Tus datos se guardarán en la base de datos local de la app.'}
          </p>
        )}
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
          Atrás
        </Button>
        {step < STEPS.length - 1 && <Button onClick={() => setStep((s) => s + 1)}>Siguiente</Button>}
        <Button variant="primary" disabled={busy} onClick={doImport}>
          {busy ? 'Importando…' : 'Importar'}
        </Button>
      </footer>
    </Dialog>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-4 py-3">
      <div className="font-semibold text-2xl tabular-nums">{value}</div>
      <div className="text-muted text-xs">{label}</div>
    </div>
  )
}

function SummaryStep(props: {
  plan: ImportPlan
  parentCount: number
  partnerCount: number
  siblingCount: number
  flagged: number
  unrecognized: number
}) {
  const { plan } = props
  return (
    <section aria-label="Resumen" className="flex flex-col gap-5">
      <div className="grid grid-cols-6 gap-3">
        <Stat value={plan.persons.length} label="personas" />
        <Stat value={plan.circles.length} label="círculos" />
        <Stat value={plan.edges.length} label="vínculos" />
        <Stat value={props.parentCount} label="padres/madres" />
        <Stat value={props.partnerCount} label="parejas" />
        <Stat value={props.siblingCount} label="hermanos" />
      </div>
      {(props.flagged > 0 || props.unrecognized > 0) && (
        <div className="rounded-lg border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm">
          <p className="font-medium">Conviene revisar:</p>
          <ul className="mt-1 list-disc pl-5 text-muted">
            {props.flagged > 0 && <li>{props.flagged} relaciones padre/madre dudosas (paso 4).</li>}
            {props.unrecognized > 0 && (
              <li>{props.unrecognized} etiquetas que no he sabido clasificar (paso 3).</li>
            )}
          </ul>
        </div>
      )}
      {plan.warnings.length > 0 && (
        <div>
          <h3 className="mb-2 font-medium text-sm">Limpieza automática</h3>
          <ul className="flex flex-col gap-1 text-muted text-sm">
            {plan.warnings.map((w) => (
              <li key={w}>• {w}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function CirclesStep(props: {
  plan: ImportPlan
  parents: ReadonlyMap<string, string | null>
  onChange: (key: string, parent: string | null) => void
}) {
  const nameOf = new Map(props.plan.circles.map((c) => [c.key, c.name]))
  return (
    <section aria-label="Círculos">
      <p className="mb-3 text-muted text-sm">
        Los grupos se convierten en círculos. He propuesto qué círculos van dentro de otros (cuando todos sus
        miembros están también en el otro). Puedes cambiarlo aquí o más adelante.
      </p>
      <table className="w-full text-sm">
        <thead className="text-left text-muted text-xs">
          <tr>
            <th className="py-1 font-normal">Círculo</th>
            <th className="py-1 font-normal">Personas</th>
            <th className="py-1 font-normal">Dentro de</th>
          </tr>
        </thead>
        <tbody>
          {circleTree(props.plan.circles, props.parents).map(({ circle: c, depth }) => (
            <tr key={c.key} className="border-border border-t">
              <td className="py-1.5" style={{ paddingLeft: depth * 20 }}>
                <span className="inline-flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ background: c.color }} aria-hidden />
                  {c.name}
                  {c.mergedFrom.length > 0 && (
                    <span className="text-muted text-xs">(unido: {c.mergedFrom.join(' + ')})</span>
                  )}
                </span>
              </td>
              <td className="py-1.5 text-muted tabular-nums">{c.memberKeys.length}</td>
              <td className="py-1.5">
                {c.parentOptions.length === 0 ? (
                  <span className="text-muted text-xs">—</span>
                ) : (
                  <Select
                    label={`Círculo padre de ${c.name}`}
                    value={props.parents.get(c.key) ?? ''}
                    onChange={(v) => props.onChange(c.key, v || null)}
                    options={[
                      { value: '', label: 'Ninguno' },
                      ...c.parentOptions.map((k) => ({ value: k, label: nameOf.get(k) ?? k })),
                    ]}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function LabelsStep(props: {
  plan: ImportPlan
  rules: ReadonlyMap<string, Classification>
  onChange: (key: string, c: Classification) => void
}) {
  return (
    <section aria-label="Vínculos">
      <p className="mb-3 text-muted text-sm">
        Cada etiqueta antigua se convierte en un tipo de vínculo. La etiqueta original se conserva en el
        vínculo y la cercanía (-5 a 5) se mantiene. "Padre / madre" y "Pareja" además alimentan el árbol
        familiar.
      </p>
      <table className="w-full text-sm">
        <thead className="text-left text-muted text-xs">
          <tr>
            <th className="py-1 font-normal">Etiqueta</th>
            <th className="py-1 font-normal">Veces</th>
            <th className="py-1 font-normal">Ejemplo</th>
            <th className="py-1 font-normal">Tipo</th>
          </tr>
        </thead>
        <tbody>
          {props.plan.labelRules.map((r) => {
            const current = props.rules.get(r.key) ?? r.suggestion
            return (
              <tr key={r.key} className={cn('border-border border-t', r.unrecognized && 'bg-amber-500/10')}>
                <td className="py-1.5">
                  {r.label}
                  {r.unrecognized && (
                    <span className="ml-2 text-amber-600 text-xs dark:text-amber-400">sin reconocer</span>
                  )}
                </td>
                <td className="py-1.5 text-muted tabular-nums">{r.count}</td>
                <td className="max-w-64 truncate py-1.5 text-muted" title={r.example}>
                  {r.example}
                </td>
                <td className="py-1.5">
                  <Select
                    label={`Tipo para "${r.label}"`}
                    value={classificationValue(current)}
                    onChange={(v) => props.onChange(r.key, parseClassification(v))}
                    options={CLASSIFICATION_OPTIONS}
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

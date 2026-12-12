import {
  closenessColor,
  FAMILY_LINK_COLOR,
  ME_COLOR,
  NEGATIVE_EDGE,
  NEUTRAL_EDGE,
  POSITIVE_EDGE,
  SIZE_MODES,
  SPECIAL_TIE_STYLE,
} from '@domain/encoding'
import { useNetwork } from '@renderer/store/network'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState } from 'react'

/** Leyenda siempre a mano: explica qué significa cada color, grosor y forma. */
export function Legend() {
  const [open, setOpen] = useState(true)
  const sizeMode = useNetwork((s) => s.sizeMode)
  const sizeLabel = SIZE_MODES.find((m) => m.id === sizeMode)?.label ?? ''
  return (
    <section
      aria-label="Leyenda"
      className="absolute bottom-4 left-4 z-10 w-64 rounded-lg border border-border bg-surface/95 text-xs shadow-lg"
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-3 py-2 font-medium text-sm"
        aria-expanded={open}
      >
        Leyenda {open ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-3">
          <div>
            <div className="mb-1 text-muted">Cercanía del vínculo (color y grosor)</div>
            <div
              className="h-2.5 rounded-full"
              style={{
                background: `linear-gradient(to right, ${NEGATIVE_EDGE}, ${closenessColor(-2)}, ${NEUTRAL_EDGE}, ${closenessColor(2)}, ${POSITIVE_EDGE})`,
              }}
            />
            <div className="mt-0.5 flex justify-between text-muted">
              <span>-5 mala</span>
              <span>0</span>
              <span>+5 muy cercana</span>
            </div>
          </div>
          <ul className="flex flex-col gap-1">
            {Object.entries(SPECIAL_TIE_STYLE).map(([type, style]) => (
              <li key={type} className="flex items-center gap-2">
                <svg width="28" height="10" aria-hidden>
                  <path
                    d="M1 9 Q14 -3 27 9"
                    fill="none"
                    stroke={style?.color ?? NEUTRAL_EDGE}
                    strokeWidth="2"
                  />
                </svg>
                {style?.label} <span className="text-muted">(línea curva)</span>
              </li>
            ))}
          </ul>
          <ul className="flex flex-col gap-1">
            <li className="flex items-center gap-2">
              <span className="h-px w-7" style={{ background: FAMILY_LINK_COLOR }} aria-hidden />
              Árbol familiar <span className="text-muted">(botón «Familia»)</span>
            </li>
            <li className="flex items-center gap-2">
              <span
                className="size-3.5 rounded-full border-2 border-fg"
                style={{ background: ME_COLOR }}
                aria-hidden
              />
              Tú (con anillo)
            </li>
            <li className="flex items-center gap-2">
              <span className="size-3 rounded-full bg-muted" aria-hidden /> Color = círculo principal
            </li>
            <li className="flex items-center gap-2">
              <span className="flex items-end gap-0.5" aria-hidden>
                <span className="size-1.5 rounded-full bg-muted" />
                <span className="size-3 rounded-full bg-muted" />
              </span>
              Tamaño = {sizeLabel.toLowerCase()}
            </li>
          </ul>
        </div>
      )}
    </section>
  )
}

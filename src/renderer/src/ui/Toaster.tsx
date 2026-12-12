import { cn } from '@renderer/lib/cn'
import { useToasts } from '@renderer/store/toasts'
import { X } from 'lucide-react'

export function Toaster() {
  const toasts = useToasts((s) => s.toasts)
  const dismiss = useToasts((s) => s.dismiss)
  return (
    <ol
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-96 flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <li
          key={t.id}
          className={cn(
            'pointer-events-auto flex items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg',
            t.tone === 'error'
              ? 'border-red-500/40 bg-red-950 text-red-100'
              : 'border-border bg-surface-2 text-fg',
          )}
        >
          <span className="flex-1">{t.message}</span>
          {t.action && (
            <button
              type="button"
              className="font-semibold text-accent hover:underline"
              onClick={() => {
                t.action?.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
          <button
            type="button"
            aria-label="Cerrar aviso"
            className="text-muted hover:text-fg"
            onClick={() => dismiss(t.id)}
          >
            <X className="size-4" />
          </button>
        </li>
      ))}
    </ol>
  )
}

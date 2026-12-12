import { useData } from '@renderer/store/data'
import { Button } from '@renderer/ui/Button'
import { Dialog } from '@renderer/ui/Dialog'
import { Select } from '@renderer/ui/Select'
import { type FormEvent, useEffect, useRef, useState } from 'react'

interface NewPersonDialogProps {
  onClose: () => void
  onCreate: (name: string, circleId: string | null) => Promise<void>
}

export function NewPersonDialog({ onClose, onCreate }: NewPersonDialogProps) {
  const circles = useData((s) => s.snapshot.circles)
  const [name, setName] = useState('')
  const [circleId, setCircleId] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  // Radix enfoca el botón de cerrar; aquí lo útil es escribir el nombre directamente.
  useEffect(() => {
    const id = setTimeout(() => inputRef.current?.focus(), 0)
    return () => clearTimeout(id)
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim()) void onCreate(name.trim(), circleId || null)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Nueva persona">
      <form onSubmit={submit} className="flex flex-col gap-4 px-5 py-4">
        <label className="flex flex-col gap-1 text-sm">
          Nombre
          <input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-9 rounded-md border border-border bg-surface-2 px-3 text-fg focus:outline-2 focus:outline-accent"
          />
        </label>
        <div className="flex flex-col gap-1 text-sm">
          Círculo
          <Select
            label="Círculo"
            value={circleId}
            onChange={setCircleId}
            options={[
              { value: '', label: 'Sin círculo' },
              ...[...circles]
                .sort((a, b) => a.name.localeCompare(b.name, 'es'))
                .map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" disabled={!name.trim()}>
            Añadir
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

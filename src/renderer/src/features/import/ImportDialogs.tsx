import { useData } from '@renderer/store/data'
import { toast, toastError } from '@renderer/store/toasts'
import { Button } from '@renderer/ui/Button'
import { Dialog } from '@renderer/ui/Dialog'
import { useState } from 'react'
import { ImportWizard } from './ImportWizard'
import { useImport } from './importExport'

/** Muestra el asistente (JSON antiguo) o la confirmación (copia del formato propio) cuando hay una importación. */
export function ImportDialogs() {
  const pending = useImport((s) => s.pending)
  const close = useImport((s) => s.close)
  if (!pending) return null
  if (pending.kind === 'legacy')
    return <ImportWizard plan={pending.plan} fileName={pending.fileName} onClose={close} />
  return <NativeImportConfirm fileName={pending.fileName} onClose={close} />
}

function NativeImportConfirm({ fileName, onClose }: { fileName: string; onClose: () => void }) {
  const pending = useImport((s) => s.pending)
  const replaceAll = useData((s) => s.replaceAll)
  const [busy, setBusy] = useState(false)
  if (pending?.kind !== 'native') return null
  const { snapshot } = pending

  async function confirm() {
    if (pending?.kind !== 'native') return
    setBusy(true)
    try {
      await replaceAll(pending.snapshot)
      toast(`Restaurado desde ${fileName}.`)
      onClose()
    } catch (error) {
      toastError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Restaurar una copia"
      description={`${fileName}: ${snapshot.persons.length} personas, ${snapshot.ties.length} vínculos, ${snapshot.circles.length} círculos.`}
    >
      <p className="px-5 py-4 text-sm">
        Se sustituirán todos los datos actuales por los de este archivo. Antes se hace una copia de seguridad
        automática.
      </p>
      <footer className="flex justify-end gap-3 border-border border-t px-5 py-3">
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="primary" disabled={busy} onClick={confirm}>
          Restaurar
        </Button>
      </footer>
    </Dialog>
  )
}

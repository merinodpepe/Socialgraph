import { create } from 'zustand'

export type Selection = { kind: 'person'; id: string } | { kind: 'tie'; id: string } | null

/** Petición de mover la cámara (la atiende la vista activa). `seq` cambia en cada petición. */
export type FocusRequest = {
  seq: number
  target: { kind: 'person'; id: string } | { kind: 'circle'; id: string }
}

interface SelectionState {
  selection: Selection
  hoveredPersonId: string | null
  focusRequest: FocusRequest | null
  select: (selection: Selection) => void
  hover: (personId: string | null) => void
  /** Selecciona a la persona y centra la cámara en ella. */
  focusPerson: (personId: string) => void
  focusCircle: (circleId: string) => void
}

let seq = 0

/** Selección compartida por todas las vistas: lo que eliges en la Red sigue elegido en el Árbol o el 3D. */
export const useSelection = create<SelectionState>()((set) => ({
  selection: null,
  hoveredPersonId: null,
  focusRequest: null,
  select: (selection) => set({ selection }),
  hover: (hoveredPersonId) => set({ hoveredPersonId }),
  focusPerson: (id) =>
    set({ selection: { kind: 'person', id }, focusRequest: { seq: ++seq, target: { kind: 'person', id } } }),
  focusCircle: (id) => set({ focusRequest: { seq: ++seq, target: { kind: 'circle', id } } }),
}))

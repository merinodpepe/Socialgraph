import { useViewStore } from '@renderer/store/view'
import { VIEWS } from '@shared/ipc'
import { describe, expect, it } from 'vitest'

describe('useViewStore', () => {
  it('empieza en la vista Red', () => {
    expect(useViewStore.getState().activeView).toBe('red')
  })

  it('cambia a cualquier vista declarada en el contrato', () => {
    for (const v of VIEWS) {
      useViewStore.getState().setActiveView(v.id)
      expect(useViewStore.getState().activeView).toBe(v.id)
    }
  })
})

describe('VIEWS', () => {
  it('tiene ids y atajos únicos', () => {
    expect(new Set(VIEWS.map((v) => v.id)).size).toBe(VIEWS.length)
    expect(new Set(VIEWS.map((v) => v.accelerator)).size).toBe(VIEWS.length)
  })
})

import { deserializeSettings, effectiveFilters, serializeSettings } from '@renderer/store/network'
import { TIE_TYPES } from '@shared/schema'
import { describe, expect, it } from 'vitest'
import { circle } from '../fixtures'

describe('preferencias de la vista Red', () => {
  it('ida y vuelta sin perder nada', () => {
    const s = deserializeSettings({
      hiddenCircleIds: ['a'],
      hiddenPersonIds: ['p'],
      collapsedCircleIds: ['c'],
      tieTypes: ['amistad'],
      minCloseness: 1.5,
      sizeMode: 'fixed',
      showLabels: false,
      showHulls: false,
      showFamilyLinks: true,
    })
    expect(deserializeSettings(serializeSettings(s))).toEqual(s)
    expect(s.hiddenCircleIds.has('a')).toBe(true)
  })

  it('lo que falte o esté corrupto vuelve a su valor por defecto', () => {
    const s = deserializeSettings({ minCloseness: 99, tieTypes: ['nope'], sizeMode: 'x' })
    expect(s.minCloseness).toBe(-5)
    expect(s.tieTypes.size).toBe(TIE_TYPES.length)
    expect(s.sizeMode).toBe('degree')
    expect(deserializeSettings(null).showLabels).toBe(true)
  })

  it('ocultar un círculo oculta también sus subcírculos', () => {
    const s = deserializeSettings({ hiddenCircleIds: ['fam'] })
    const f = effectiveFilters(s, [circle('fam'), circle('mat', { parentId: 'fam' }), circle('uni')])
    expect(f.hiddenCircleIds).toEqual(new Set(['fam', 'mat']))
  })
})

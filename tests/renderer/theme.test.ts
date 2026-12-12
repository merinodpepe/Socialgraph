import { resolveTheme } from '@renderer/store/theme'
import { describe, expect, it } from 'vitest'

describe('resolveTheme', () => {
  it('sigue al sistema, respeta la elección y el modo presentación manda', () => {
    expect(resolveTheme('system', true, null)).toBe('dark')
    expect(resolveTheme('system', false, null)).toBe('light')
    expect(resolveTheme('dark', false, null)).toBe('dark')
    expect(resolveTheme('dark', true, 'light')).toBe('light')
  })
})

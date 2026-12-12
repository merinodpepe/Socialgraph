import { z } from 'zod'
import { create } from 'zustand'

export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]
export type ResolvedTheme = 'light' | 'dark'

interface ThemeState {
  preference: ThemePreference
  /** Tema efectivo. El modo presentación puede forzar el claro sin cambiar la preferencia. */
  resolved: ResolvedTheme
  forced: ResolvedTheme | null
  setPreference: (p: ThemePreference) => void
  force: (theme: ResolvedTheme | null) => void
}

const media = () => window.matchMedia('(prefers-color-scheme: dark)')

export function resolveTheme(
  preference: ThemePreference,
  systemDark: boolean,
  forced: ResolvedTheme | null,
): ResolvedTheme {
  if (forced) return forced
  if (preference === 'system') return systemDark ? 'dark' : 'light'
  return preference
}

export const useTheme = create<ThemeState>()((set, get) => ({
  preference: 'system',
  resolved: 'dark',
  forced: null,
  setPreference: (preference) =>
    set({ preference, resolved: resolveTheme(preference, media().matches, get().forced) }),
  force: (forced) => set({ forced, resolved: resolveTheme(get().preference, media().matches, forced) }),
}))

const THEME_KEY = 'theme'
let started = false

/** Aplica el tema al documento, sigue al sistema si toca y recuerda la preferencia. */
export async function initTheme(): Promise<void> {
  if (started) return
  started = true
  const stored = z.enum(THEME_PREFERENCES).safeParse(await window.api.getViewState(THEME_KEY))
  const apply = () => {
    document.documentElement.dataset.theme = useTheme.getState().resolved
  }
  useTheme.getState().setPreference(stored.success ? stored.data : 'system')
  apply()
  media().addEventListener('change', () => useTheme.getState().setPreference(useTheme.getState().preference))
  useTheme.subscribe((state, prev) => {
    apply()
    if (state.preference !== prev.preference) void window.api.setViewState(THEME_KEY, state.preference)
  })
}

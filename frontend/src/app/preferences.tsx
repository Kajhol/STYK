import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Theme = 'light' | 'dark' | 'contrast'
export type FontSize = 'md' | 'lg' | 'xl'

const THEME_KEY = 'styk-theme'
const FONT_KEY = 'styk-font-size'

const VALID_THEMES = new Set<Theme>(['light', 'dark', 'contrast'])
const VALID_FONTS = new Set<FontSize>(['md', 'lg', 'xl'])

function safeRead(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null
  } catch {
    return null
  }
}

function safeWrite(key: string, value: string | null) {
  try {
    if (typeof window === 'undefined') return
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // tryb prywatny bez storage — działamy w pamięci
  }
}

/** Domyślny motyw wg preferencji systemu (prefers-contrast / prefers-color-scheme). */
function detectSystemTheme(): Theme {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'light'
  if (window.matchMedia('(prefers-contrast: more)').matches) return 'contrast'
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark'
  return 'light'
}

function initialTheme(): Theme {
  const saved = safeRead(THEME_KEY) as Theme | null
  return saved && VALID_THEMES.has(saved) ? saved : detectSystemTheme()
}

function initialFontSize(): FontSize {
  const saved = safeRead(FONT_KEY) as FontSize | null
  return saved && VALID_FONTS.has(saved) ? saved : 'md'
}

type Preferences = {
  theme: Theme
  fontSize: FontSize
  setTheme: (theme: Theme) => void
  setFontSize: (size: FontSize) => void
  resetPreferences: () => void
}

const PreferencesContext = createContext<Preferences | null>(null)

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(initialTheme)
  const [fontSize, setFontSizeState] = useState<FontSize>(initialFontSize)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize
  }, [fontSize])

  // Jeśli użytkownik nie wybrał motywu ręcznie, reaguj na zmianę preferencji systemu.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (!safeRead(THEME_KEY)) setThemeState(detectSystemTheme())
    }
    media.addEventListener?.('change', onChange)
    return () => media.removeEventListener?.('change', onChange)
  }, [])

  function setTheme(next: Theme) {
    setThemeState(next)
    safeWrite(THEME_KEY, next)
  }

  function setFontSize(next: FontSize) {
    setFontSizeState(next)
    safeWrite(FONT_KEY, next)
  }

  function resetPreferences() {
    safeWrite(THEME_KEY, null)
    safeWrite(FONT_KEY, null)
    setThemeState(detectSystemTheme())
    setFontSizeState('md')
  }

  return (
    <PreferencesContext.Provider value={{ theme, fontSize, setTheme, setFontSize, resetPreferences }}>
      {children}
    </PreferencesContext.Provider>
  )
}

// eslint-disable-next-line react/only-export-components
export function usePreferences(): Preferences {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences() poza <PreferencesProvider>')
  return ctx
}

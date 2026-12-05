import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type FontSize = 'md' | 'lg' | 'xl'

const FONT_KEY = 'styk-font-size'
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

function initialFontSize(): FontSize {
  const saved = safeRead(FONT_KEY) as FontSize | null
  return saved && VALID_FONTS.has(saved) ? saved : 'md'
}

type Preferences = {
  fontSize: FontSize
  setFontSize: (size: FontSize) => void
  resetPreferences: () => void
}

const PreferencesContext = createContext<Preferences | null>(null)

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [fontSize, setFontSizeState] = useState<FontSize>(initialFontSize)

  useEffect(() => {
    delete document.documentElement.dataset.theme
    safeWrite('styk-theme', null)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize
  }, [fontSize])

  function setFontSize(next: FontSize) {
    setFontSizeState(next)
    safeWrite(FONT_KEY, next)
  }

  function resetPreferences() {
    safeWrite(FONT_KEY, null)
    setFontSizeState('md')
  }

  return (
    <PreferencesContext.Provider value={{ fontSize, setFontSize, resetPreferences }}>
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

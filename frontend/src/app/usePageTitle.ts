import { useEffect } from 'react'

/** Tytuł karty przeglądarki (czytany przez czytnik ekranu po zmianie trasy). */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · STYK`
  }, [title])
}

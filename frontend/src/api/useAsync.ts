import { useCallback, useEffect, useState } from 'react'

export type AsyncState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: Error }
  | { status: 'success'; data: T }

/** Wczytanie danych z obsługą błędu i ponowienia. Zmiana `key` wczytuje ponownie. */
export function useAsync<T>(load: () => Promise<T>, key: string = ''): AsyncState<T> & { reload: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    load().then(
      (data) => active && setState({ status: 'success', data }),
      (error: Error) => active && setState({ status: 'error', error }),
    )
    return () => {
      active = false
    }
    // load jest świadomie pominięte: wczytujemy ponownie po zmianie key lub reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  const reload = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return { ...state, reload }
}

import { useState } from 'react'
import { useApi } from '../api/ApiContext.tsx'
import type { Preferences } from '../api/types.ts'
import { useAsync } from '../api/useAsync.ts'
import { usePageTitle } from '../app/usePageTitle.ts'
import { MatcherComparison } from '../components/wow/MatcherComparison.tsx'
import { PotentialSlider } from '../components/wow/PotentialSlider.tsx'
import { ErrorState, LoadingState, Notice } from '../components/ui/index.ts'
import './screens.css'

const MAX = 15
const STEP = 5

export function Potential() {
  usePageTitle('Potencjał')
  const api = useApi()
  const me = useAsync(() => api.getMe(), 'me')
  const comparison = useAsync(() => api.getComparison(), 'cmp')
  const [saved, setSaved] = useState<Preferences>()
  const [value, setValue] = useState<number>()
  const [applying, setApplying] = useState(false)
  const [applied, setApplied] = useState<string>()

  const prefs = saved ?? (me.status === 'success' ? me.data.preferences : undefined)
  const current = value ?? prefs?.maxExtraMinutes ?? 0
  const sim = useAsync(() => api.simulate({ extraMinutes: current }), `sim-${current}`)
  const result = sim.status === 'success' ? sim.data : null
  const pending = !result || result.patch.extraMinutes !== current

  async function apply() {
    setApplying(true)
    setApplied(undefined)
    try {
      const next = await api.updatePreferences({ maxExtraMinutes: current })
      setSaved(next)
      setApplied(`Zapisano: dodatkowo do ${next.maxExtraMinutes} min. Propozycje przeliczymy na aktualnych danych i każda poprosi o Twoją zgodę.`)
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Potencjał</h1>
        <p className="page-head__lead">Sprawdź, co zmieni kilka minut więcej. To nie jest miara Twojej wartości ani obowiązek.</p>
      </header>

      <div className="potential">
        <div className="stack">
          {me.status === 'loading' ? <LoadingState label="Wczytuję Twoje granice…" /> : null}
          {me.status === 'error' ? <ErrorState onRetry={me.reload}>{me.error.message}</ErrorState> : null}
          {prefs ? (
            <PotentialSlider
              savedMinutes={prefs.maxExtraMinutes}
              value={current}
              max={MAX}
              step={STEP}
              onChange={(v) => {
                setValue(v)
                setApplied(undefined)
              }}
              result={result}
              pending={pending}
              onApply={() => void apply()}
              applying={applying}
            />
          ) : null}
          {sim.status === 'error' ? <ErrorState title="Symulacja się nie udała" onRetry={sim.reload} /> : null}
          {applied ? <Notice tone="success">{applied}</Notice> : null}
        </div>

        {comparison.status === 'loading' ? <LoadingState label="Wczytuję porównanie…" /> : null}
        {comparison.status === 'error' ? <ErrorState onRetry={comparison.reload} /> : null}
        {comparison.status === 'success' ? <MatcherComparison {...comparison.data} /> : null}
      </div>
    </div>
  )
}

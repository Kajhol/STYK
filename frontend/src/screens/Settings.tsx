import { useState } from 'react'
import { useApi } from '../api/ApiContext.tsx'
import { dayTime } from '../api/format.ts'
import { usePreferences, type FontSize } from '../app/preferences.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { UniversityAccount } from '../components/domain/UniversityAccount.tsx'
import { Button, Card, CheckboxField, Icon, Notice, Tag } from '../components/ui/index.ts'
import './screens.css'

const FONT_SIZES: { id: FontSize; label: string; hint: string }[] = [
  { id: 'md', label: 'Standardowy', hint: '100% (16 px)' },
  { id: 'lg', label: 'Większy', hint: '112,5% (18 px)' },
  { id: 'xl', label: 'Duży', hint: '125% (20 px)' },
]

/** Ustawienia dostępności (3.7 / T14): rozmiar tekstu w rem, obsługa klawiaturą, reset demo. */
export function Settings() {
  usePageTitle('Ustawienia')
  const api = useApi()
  const { fontSize, setFontSize, aiAssist, setAiAssist, resetPreferences } = usePreferences()
  const [resetting, setResetting] = useState(false)
  const [resetMsg, setResetMsg] = useState<{ tone: 'success' | 'error'; text: string }>()

  async function handleShiftClock(deltaMinutes: number, reset = false) {
    if (!api.shiftDemoClock) return
    setResetting(true)
    setResetMsg(undefined)
    try {
      const res = await api.shiftDemoClock(deltaMinutes, reset)
      setResetMsg({
        tone: 'success',
        text: reset
          ? `Przywrócono bazowy zegar demo (${dayTime(res.now)}).`
          : `Zegar demo przesunięto na ${dayTime(res.now)} (łącznie ${res.offsetMinutes >= 0 ? `+${res.offsetMinutes}` : res.offsetMinutes} min). Otwarte plany po TTL wygasły.`,
      })
    } catch (err) {
      setResetMsg({ tone: 'error', text: (err as Error).message })
    } finally {
      setResetting(false)
    }
  }

  async function handleResetDemo() {
    if (!api.resetDemo) return
    setResetting(true)
    setResetMsg(undefined)
    try {
      await api.resetDemo()
      setResetMsg({ tone: 'success', text: 'Przywrócono początkowe dane demo (scenariusze A i B).' })
    } catch (err) {
      setResetMsg({ tone: 'error', text: (err as Error).message })
    } finally {
      setResetting(false)
    }
  }

  async function handleShowcaseDemo() {
    if (!api.loadShowcaseDemo) return
    setResetting(true)
    setResetMsg(undefined)
    try {
      await api.loadShowcaseDemo()
      setResetMsg({ tone: 'success', text: 'Wczytano bogaty kampus demo (Moje sprawy, Okazje, Jeszcze raz i Projekty).' })
    } catch (err) {
      setResetMsg({ tone: 'error', text: (err as Error).message })
    } finally {
      setResetting(false)
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Ustawienia i dostępność</h1>
        <p className="page-head__lead">
          Dopasuj rozmiar tekstu i sprawdź skróty klawiaturowe. Zmiany działają natychmiast i zapisują się lokalnie w przeglądarce.
        </p>
      </header>

      <div className="settings-grid">
        <Card className="stack">
          <fieldset className="choice-group">
            <legend className="field__label">Rozmiar tekstu</legend>
            <p className="field__hint">Skalowanie w jednostkach rem — układ zachowuje czytelność bez ucinania tekstu.</p>
            <div className="choice-group__list">
              {FONT_SIZES.map((opt) => (
                <label key={opt.id} className="choice-card" data-checked={fontSize === opt.id ? '' : undefined}>
                  <input
                    type="radio"
                    name="fontSize"
                    value={opt.id}
                    checked={fontSize === opt.id}
                    onChange={() => setFontSize(opt.id)}
                    className="choice-card__input"
                  />
                  <span className="choice-card__body">
                    <span className="choice-card__title">{opt.label}</span>
                    <span className="choice-card__hint">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="actions">
            <Button variant="secondary" className="btn--glass-pill" onClick={resetPreferences}>
              Przywróć domyślny rozmiar
            </Button>
          </div>
        </Card>

        <Card className="stack">
          <h2>Podgląd czytelności</h2>
          <div className="cluster">
            <Tag tone="green">
              <Icon name="check" size={14} /> Potwierdzona
            </Tag>
            <Tag tone="amber">
              <Icon name="hourglass" size={14} /> Czeka na drugą zgodę
            </Tag>
            <Tag tone="blue">
              <Icon name="checkDouble" size={14} /> Wykonana
            </Tag>
            <Tag tone="error">
              <Icon name="alert" size={14} /> Wygasła
            </Tag>
          </div>
          <p>
            Idę na ksero o 10:15 i mogę po drodze odebrać wydruk oraz baterię. Dodatkowy czas: <strong>+6 min (szacunek)</strong>.
          </p>
          <p className="muted">
            Statusy zawsze zawierają ikonę i tekst (nigdy sam kolor). Animacje respektują ustawienie systemu prefers-reduced-motion.
          </p>
        </Card>
      </div>

      <Card className="stack">
        <h2>Obsługa klawiaturą i czytnikiem (T14)</h2>
        <ul className="bullets">
          <li>
            <strong>Skip link:</strong> pierwsze naciśnięcie <kbd>Tab</kbd> przenosi do „Przejdź do treści”.
          </li>
          <li>
            <strong>Nawigacja:</strong> <kbd>Tab</kbd> / <kbd>Shift+Tab</kbd> przechodzi przez wszystkie pola, przyciski i kroki trasy z widocznym pierścieniem focus.
          </li>
          <li>
            <strong>Zakładki i przełączniki:</strong> strzałki <kbd>←</kbd> / <kbd>→</kbd> przełączają zakładki i opcje w grupach.
          </li>
          <li>
            <strong>Alternatywa dla mapy:</strong> każdy schemat kampusu (Along) i oś czasu (Together) ma pełną listę kroków dostępną z klawiatury.
          </li>
          <li>
            <strong>Licznik TTL:</strong> odświeża się wizualnie bez ciągłego przerywania czytnika ekranu.
          </li>
        </ul>
      </Card>

      <Card className="stack">
        <h2>Asystent AI</h2>
        <p className="muted">
          Asystent tylko podpowiada: proponuje pola z opisu, dodatkowe zasoby planu i krótkie wyjaśnienia. Nic nie wysyła sam i nie zmienia
          dopasowań, które liczy silnik. Możesz go całkiem wyłączyć i wypełniać wszystko po swojemu.
        </p>
        <CheckboxField
          label="Pokazuj podpowiedzi asystenta AI"
          hint={aiAssist ? 'Włączone: przyciski asystenta są widoczne.' : 'Wyłączone: aplikacja nie wysyła nic do asystenta.'}
          checked={aiAssist}
          onChange={(e) => setAiAssist(e.target.checked)}
        />
      </Card>

      <UniversityAccount />

      <Card className="stack">
        <h2>Źródło danych i reset demo</h2>
        <p className="muted">
          Aktywny tryb: <strong>{api.demo ? 'Fixtures (dane przykładowe w pamięci)' : 'HTTP API (prawdziwy silnik STYK)'}</strong>.
          Domyślnie prawdziwe API (backend). Atrapa bez backendu tylko po ustawieniu <code>VITE_API_MODE=fixture</code>.
        </p>
        <div aria-live="polite">{resetMsg ? <Notice tone={resetMsg.tone}>{resetMsg.text}</Notice> : null}</div>
        {api.resetDemo || api.loadShowcaseDemo || api.shiftDemoClock ? (
          <div className="actions">
            {api.loadShowcaseDemo ? (
              <Button variant="primary" disabled={resetting} onClick={() => void handleShowcaseDemo()}>
                {resetting ? 'Wczytuję…' : 'Wczytaj bogaty kampus demo'}
              </Button>
            ) : null}
            {api.resetDemo ? (
              <Button variant="secondary" className="btn--glass-pill" disabled={resetting} onClick={() => void handleResetDemo()}>
                {resetting ? 'Resetuję…' : 'Resetuj dane demo'}
              </Button>
            ) : null}
            {api.shiftDemoClock ? (
              <>
                <Button variant="secondary" className="btn--glass-pill" disabled={resetting} onClick={() => void handleShiftClock(16)}>
                  Przesuń zegar o +16 min (TTL)
                </Button>
                <Button variant="ghost" className="btn--danger-soft" disabled={resetting} onClick={() => void handleShiftClock(0, true)}>
                  Cofnij przesunięcie zegara
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  )
}

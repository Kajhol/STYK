import { useState } from 'react'
import { useApi } from '../api/ApiContext.tsx'
import { usePreferences, type FontSize, type Theme } from '../app/preferences.tsx'
import { usePageTitle } from '../app/usePageTitle.ts'
import { Button, Card, Icon, Notice, Tag } from '../components/ui/index.ts'
import './screens.css'

const THEMES: { id: Theme; label: string; hint: string }[] = [
  { id: 'light', label: 'Jasny', hint: 'Ciepłe tło, spokojna zieleń (WCAG AA/AAA)' },
  { id: 'dark', label: 'Ciemny', hint: 'Ciemne tło, obniżona jasność (WCAG AAA)' },
  { id: 'contrast', label: 'Wysoki kontrast', hint: 'Czarne tło, biały tekst, mocne ramki i focus' },
]

const FONT_SIZES: { id: FontSize; label: string; hint: string }[] = [
  { id: 'md', label: 'Standardowy', hint: '100% (16 px)' },
  { id: 'lg', label: 'Większy', hint: '112,5% (18 px)' },
  { id: 'xl', label: 'Duży', hint: '125% (20 px)' },
]

/** Ustawienia dostępności (3.7 / T14): motyw, rozmiar tekstu w rem, skróty klawiaturowe. */
export function Settings() {
  usePageTitle('Ustawienia')
  const api = useApi()
  const { theme, fontSize, setTheme, setFontSize, resetPreferences } = usePreferences()
  const [resetting, setResetting] = useState(false)
  const [resetMsg, setResetMsg] = useState<{ tone: 'success' | 'error'; text: string }>()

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

  return (
    <div className="page">
      <header className="page-head">
        <h1>Ustawienia i dostępność</h1>
        <p className="page-head__lead">
          Wybierz motyw i rozmiar tekstu. Zmiany działają natychmiast i zapisują się lokalnie w przeglądarce.
        </p>
      </header>

      <div className="settings-grid">
        <Card className="stack">
          <fieldset className="choice-group">
            <legend className="field__label">Motyw kolorystyczny</legend>
            <p className="field__hint">Domyślnie STYK dopasowuje się do ustawień systemu (prefers-color-scheme).</p>
            <div className="choice-group__list">
              {THEMES.map((opt) => (
                <label key={opt.id} className="choice-card" data-checked={theme === opt.id ? '' : undefined}>
                  <input
                    type="radio"
                    name="theme"
                    value={opt.id}
                    checked={theme === opt.id}
                    onChange={() => setTheme(opt.id)}
                    className="choice-card__input"
                  />
                  <span className="choice-card__swatch" data-swatch={opt.id} aria-hidden="true" />
                  <span className="choice-card__body">
                    <span className="choice-card__title">{opt.label}</span>
                    <span className="choice-card__hint">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </Card>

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
            <Button variant="secondary" onClick={resetPreferences}>
              Przywróć domyślne (systemowe)
            </Button>
          </div>
        </Card>
      </div>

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
        <h2>Źródło danych i reset demo</h2>
        <p className="muted">
          Aktywny tryb: <strong>{api.demo ? 'Fixtures (dane przykładowe w pamięci)' : 'HTTP API (prawdziwy silnik STYK)'}</strong>.
          Przełącznik: zmienna <code>VITE_API_MODE=http</code> lub <code>fixture</code>.
        </p>
        <div aria-live="polite">{resetMsg ? <Notice tone={resetMsg.tone}>{resetMsg.text}</Notice> : null}</div>
        {api.resetDemo ? (
          <div className="actions">
            <Button variant="secondary" disabled={resetting} onClick={() => void handleResetDemo()}>
              {resetting ? 'Resetuję…' : 'Resetuj dane demo'}
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  )
}

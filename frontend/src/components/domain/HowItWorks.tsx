import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Icon, type IconName } from '../ui/index.ts'
import './HowItWorks.css'

const KEY = 'styk-how-it-works'

function read(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(KEY) === 'hidden'
  } catch {
    return false
  }
}
function write(hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(KEY, 'hidden')
    else window.localStorage.removeItem(KEY)
  } catch {
    // tryb prywatny bez storage: działa do odświeżenia strony
  }
}

const STEPS: { title: string; text: string; tone: 'along' | 'together' | 'ink' }[] = [
  { title: 'Dodaj to, co i tak robisz', text: 'Idziesz na ksero albo szyjesz wieczorem? Ustaw, ile dodatkowych minut możesz poświęcić.', tone: 'along' },
  { title: 'Silnik łączy potrzeby', text: 'Dopasuje drobne potrzeby innych po drodze albo przy Twojej czynności i pokaże, ile minut to doda.', tone: 'together' },
  { title: 'Obie strony się zgadzają', text: 'Nic nie dzieje się samo. Odmowa nic nie kosztuje, nie ma długu przysług.', tone: 'ink' },
]

const TABS: { to: string; label: string; icon: IconName; text: string }[] = [
  { to: '/radar', label: 'Radar', icon: 'radar', text: 'co pasuje do Twoich planów i potrzeb' },
  { to: '/fuzje', label: 'Fuzje', icon: 'match', text: 'propozycje do decyzji i potwierdzone spotkania' },
  { to: '/powtorka', label: 'Powtórka', icon: 'swap', text: 'prywatna zgoda na kolejne spotkanie po wykonanej pomocy' },
  { to: '/projekty', label: 'Projekty', icon: 'project', text: 'ludzie do projektów technicznych' },
]

/**
 * Jednorazowa podpowiedź „Jak działa STYK” na Starcie: trzy kroki i co jest w zakładkach.
 * Po „Rozumiem” zostaje mała pigułka, która otwiera ją ponownie. Wybór zapamiętuje przeglądarka.
 */
export function HowItWorks() {
  const [hidden, setHidden] = useState(read)
  const toggle = (next: boolean) => {
    write(next)
    setHidden(next)
  }
  if (hidden) {
    return (
      <div className="howto-reopen">
        <button type="button" className="howto-reopen__btn" onClick={() => toggle(false)}>
          <Icon name="potential" size={15} /> Jak działa STYK?
        </button>
      </div>
    )
  }
  return (
    <section className="howto" aria-labelledby="howto-title">
      <div className="howto__head">
        <h2 id="howto-title">Jak działa STYK</h2>
        <Button variant="secondary" className="btn--glass-pill" onClick={() => toggle(true)}>
          Rozumiem
        </Button>
      </div>
      <ol className="howto__steps">
        {STEPS.map((s, i) => (
          <li key={s.title} className={`howto__step howto__step--${s.tone}`}>
            <span className="howto__num" aria-hidden="true">
              {i + 1}
            </span>
            <span className="howto__text">
              <strong>{s.title}</strong>
              <span>{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <ul role="list" className="howto__tabs" aria-label="Gdzie co jest">
        {TABS.map((t) => (
          <li key={t.to}>
            <Link to={t.to} className="howto__tab">
              <Icon name={t.icon} size={16} />
              <span>
                <strong>{t.label}</strong>: {t.text}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

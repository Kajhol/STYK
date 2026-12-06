import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Button, Icon, LogoMark, type IconName } from '../ui/index.ts'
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

/** Trzy przystanki jak na mapie kampusu: przedmiot z półki, numer przystanku, jedno zdanie. */
const STOPS: { title: string; text: string; art: 'plan' | 'meet' | 'styk' }[] = [
  { title: 'Idziesz i tak', text: 'Dodajesz plan, np. ksero przed zajęciami, i ile minut możesz dołożyć.', art: 'plan' },
  { title: 'Zabierasz coś po drodze', text: 'Silnik dokłada drobne potrzeby innych na Twojej trasie albo przy Twojej czynności.', art: 'meet' },
  { title: 'Styk', text: 'Obie strony mówią „tak”. Odmowa nic nie kosztuje, nie ma długu przysług.', art: 'styk' },
]

/**
 * Trzy etapy znaku STYK w tym samym układzie co logo (viewBox 36×24): Twoje zielone koło (plan),
 * niebieskie koło czyjejś potrzeby, które się zbliża, i styk z ptaszkiem we wspólnym polu.
 */
function StykStage({ stage }: { stage: 'plan' | 'meet' }) {
  return (
    <svg className={`logo-mark howto__mark howto__mark--${stage}`} width={112} height={75} viewBox="0 0 36 24" aria-hidden="true" focusable="false">
      {stage === 'plan' ? (
        <>
          <circle cx="18" cy="12" r="9.6" className="logo-mark__ring logo-mark__ring--a" />
          <circle cx="18" cy="12" r="2.6" className="howto__you" />
        </>
      ) : (
        <>
          <circle cx="10.4" cy="12" r="9.6" className="logo-mark__ring logo-mark__ring--a" />
          <g className="howto__incoming">
            <circle cx="29.6" cy="12" r="5.4" className="logo-mark__ring logo-mark__ring--b" />
          </g>
        </>
      )}
    </svg>
  )
}

const TABS: { to: string; label: string; icon: IconName; text: string }[] = [
  { to: '/radar', label: 'Radar', icon: 'radar', text: 'co pasuje' },
  { to: '/fuzje', label: 'Fuzje', icon: 'match', text: 'zgody i spotkania' },
  { to: '/powtorka', label: 'Powtórka', icon: 'swap', text: 'chcę jeszcze raz' },
  { to: '/projekty', label: 'Projekty', icon: 'project', text: 'ludzie do projektów' },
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
        <h2 id="howto-title">
          Idziesz i tak. <span className="howto__accent">Zabierz coś po drodze.</span>
        </h2>
        <Button variant="secondary" className="btn--glass-dark" onClick={() => toggle(true)}>
          Rozumiem
        </Button>
      </div>
      <div className="howto__route">
        <svg className="howto__line" viewBox="0 0 1000 48" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path className="howto__line-go" d="M0 34 C 90 34, 110 24, 166 24 S 330 6, 500 24 S 760 42, 833 24 S 950 14, 1000 14" />
        </svg>
        <ol className="howto__stops">
          {STOPS.map((s, i) => (
            <li key={s.title} className={`howto__stop howto__stop--${s.art}`} style={{ '--i': i } as CSSProperties}>
              <span className="howto__art" aria-hidden="true">
                {s.art === 'styk' ? <LogoMark size={112} className="howto__mark" /> : <StykStage stage={s.art} />}
              </span>
              <span className="howto__pin" aria-hidden="true">
                {i + 1}
              </span>
              <span className="howto__copy">
                <strong>{s.title}</strong>
                <span>{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <ul role="list" className="howto__tabs" aria-label="Gdzie co jest">
        {TABS.map((t) => (
          <li key={t.to}>
            <Link to={t.to} className="howto__tab">
              <Icon name={t.icon} size={16} />
              <strong>{t.label}</strong>
              <span>{t.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

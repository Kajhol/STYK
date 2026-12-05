import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useApi } from '../api/ApiContext.tsx'
import { MODE_LABEL } from '../api/format.ts'
import type { IntentKind, ParsedIntent } from '../api/types.ts'
import { zones } from '../fixtures/demo.ts'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ConfirmMinutes } from '../components/wow/ConfirmMinutes.tsx'
import { Button, Card, Icon, Notice, SelectField, Tag, TextAreaField, TextField } from '../components/ui/index.ts'
import './screens.css'

const KINDS: Record<string, { kind: IntentKind; title: string; label: string; placeholder: string }> = {
  plan: { kind: 'plan', title: 'Co robisz?', label: 'Opisz swój plan', placeholder: 'Będę w bibliotece 9–10 i uczę się C++' },
  potrzeba: { kind: 'need', title: 'Czego potrzebujesz?', label: 'Opisz, czego potrzebujesz', placeholder: 'Potrzebuję ładowarki USB-C na 2 godziny' },
  oferta: { kind: 'offer', title: 'Czym możesz się podzielić?', label: 'Opisz, czym możesz się podzielić', placeholder: 'Mam zapasową ładowarkę USB-C' },
}

type Step = { name: 'form' } | { name: 'review'; parsed: ParsedIntent } | { name: 'confirm'; parsed: ParsedIntent } | { name: 'declined' }

export function AddIntent() {
  const { kind = 'plan' } = useParams()
  const cfg = KINDS[kind] ?? KINDS.plan
  usePageTitle(cfg.title)
  const api = useApi()
  const navigate = useNavigate()

  const [text, setText] = useState('')
  const [zoneId, setZoneId] = useState(zones[0].id)
  const [from, setFrom] = useState('09:00')
  const [to, setTo] = useState('10:00')
  const [textError, setTextError] = useState<string>()
  const [timeError, setTimeError] = useState<string>()
  const [step, setStep] = useState<Step>({ name: 'form' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function submit(e: FormEvent) {
    e.preventDefault()
    const noText = !text.trim()
    const badTime = from >= to
    setTextError(noText ? 'Wpisz choć kilka słów.' : undefined)
    setTimeError(badTime ? 'Koniec musi być po początku.' : undefined)
    if (noText || badTime) return
    setBusy(true)
    setError(undefined)
    try {
      const parsed = await api.parseIntent({
        kind: cfg.kind,
        text,
        zoneId,
        startAt: `2026-12-06T${from}:00+01:00`,
        endAt: `2026-12-06T${to}:00+01:00`,
      })
      setStep({ name: 'review', parsed })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function answer(parsed: ParsedIntent, yes: boolean) {
    const resource = parsed.potentialResources[0]
    setBusy(true)
    setError(undefined)
    try {
      const res = await api.answerResource(resource.id, yes ? 'YES' : 'NO')
      if (yes && res.opportunityId) {
        navigate(`/mozliwosci/${res.opportunityId}`, { state: { fromConfirm: true } })
      } else if (yes) {
        navigate('/mozliwosci')
      } else {
        setStep({ name: 'declined' })
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <Link to="/" className="back-link">
        <Icon name="back" size={18} /> Dzisiaj
      </Link>
      <header className="page-head">
        <h1>{cfg.title}</h1>
        {step.name === 'form' ? (
          <p className="page-head__lead">Napisz po swojemu. Pokażemy, jak to rozumiemy, zanim cokolwiek zapiszemy.</p>
        ) : null}
      </header>

      {error ? <Notice tone="error" title="Coś poszło nie tak">{error}</Notice> : null}

      {step.name === 'form' ? (
        <form className="add-form stack" onSubmit={submit} noValidate>
          <TextAreaField
            label={cfg.label}
            placeholder={cfg.placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
            error={textError}
            required
          />
          <div className="add-form__row">
            <SelectField label="Miejsce" value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name}
                </option>
              ))}
            </SelectField>
            <TextField label="Od" type="time" value={from} onChange={(e) => setFrom(e.target.value)} error={timeError} />
            <TextField label="Do" type="time" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="actions">
            <Button type="submit" disabled={busy}>
              {busy ? 'Czytam…' : 'Pokaż interpretację'}
            </Button>
          </div>
        </form>
      ) : null}

      {step.name === 'review' ? (
        <Card className="interpretation" aria-live="polite">
          <h2>Tak to rozumiemy</h2>
          {step.parsed.fallback ? (
            <Notice tone="info">Interpretacja z prostych reguł (AI niedostępne). Popraw ją, jeśli trzeba.</Notice>
          ) : null}
          <dl>
            <div>
              <dt>Twój opis</dt>
              <dd>„{step.parsed.draft.text}”</dd>
            </div>
            <div>
              <dt>Tematy</dt>
              <dd className="cluster">
                {step.parsed.normalizedTags.map((t) => (
                  <Tag key={t}>{t}</Tag>
                ))}
              </dd>
            </div>
            <div>
              <dt>Kiedy i gdzie</dt>
              <dd>
                {from}–{to}, {zones.find((z) => z.id === zoneId)?.name}
              </dd>
            </div>
            <div>
              <dt>Pasujące formy kontaktu</dt>
              <dd className="cluster">
                {step.parsed.suggestedModes.map((m) => (
                  <Tag key={m} tone="green">
                    {MODE_LABEL[m]}
                  </Tag>
                ))}
              </dd>
            </div>
            {step.parsed.unknowns.length ? (
              <div>
                <dt>Jeszcze nie wiemy</dt>
                <dd>{step.parsed.unknowns.join(' ')}</dd>
              </div>
            ) : null}
          </dl>
          <div className="actions">
            <Button
              onClick={() =>
                step.parsed.potentialResources.length
                  ? setStep({ name: 'confirm', parsed: step.parsed })
                  : navigate('/mozliwosci')
              }
            >
              Zgadza się, dalej
            </Button>
            <Button variant="secondary" onClick={() => setStep({ name: 'form' })}>
              Popraw opis
            </Button>
          </div>
        </Card>
      ) : null}

      {step.name === 'confirm' ? (
        <ConfirmMinutes
          question={step.parsed.potentialResources[0].confirmationQuestion}
          reason={step.parsed.potentialResources[0].reason}
          minutes={step.parsed.potentialResources[0].extraMinutes}
          busy={busy}
          onYes={() => void answer(step.parsed, true)}
          onNo={() => void answer(step.parsed, false)}
          onEdit={() => setStep({ name: 'form' })}
        />
      ) : null}

      {step.name === 'declined' ? (
        <Notice
          tone="success"
          title="W porządku, nie zapisaliśmy tej sugestii"
          action={<Link to="/">Wróć do ekranu Dzisiaj</Link>}
        >
          Twój plan zostaje. Nikt nie wie, że odmówiłaś lub odmówiłeś.
        </Notice>
      ) : null}
    </div>
  )
}

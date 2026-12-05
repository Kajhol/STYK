import { useState } from 'react'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ModePicker } from '../components/domain/ModePicker.tsx'
import { TtlCountdown } from '../components/domain/TtlCountdown.tsx'
import type { Mode, ScheduleItem } from '../api/types.ts'
import { RouteView } from '../components/domain/RouteView.tsx'
import { TimelineView } from '../components/domain/TimelineView.tsx'
import { place, places } from '../fixtures/demo.ts'
import { CampusMap, MapLegend } from '../components/domain/CampusMap.tsx'
import {
  Button,
  Card,
  CheckboxField,
  EmptyState,
  ErrorState,
  LoadingState,
  Notice,
  SelectField,
  Tag,
  TextAreaField,
  TextField,
  ToggleChip,
} from '../components/ui/index.ts'
import './screens.css'

// Przykładowe terminy TTL do podglądu (liczone raz przy wczytaniu modułu).
const LOADED_AT = Date.now()
const SAMPLE_OPEN = new Date(LOADED_AT + 14 * 60_000).toISOString()
const SAMPLE_CLOSED = new Date(LOADED_AT - 60_000).toISOString()
const iso = (min: number) => new Date(LOADED_AT + min * 60_000).toISOString()
const SAMPLE_ROUTE: ScheduleItem[] = [
  { kind: 'EXTRA', startAt: iso(15), endAt: iso(17), place: place('akademik'), label: 'Odbiór dla: Michał' },
  { kind: 'EXTRA', startAt: iso(22), endAt: iso(24), place: place('ksero'), label: 'Odbiór dla: Julia' },
  { kind: 'BASE', startAt: iso(30), endAt: iso(30), place: place('sklep'), label: 'Przejście' },
  { kind: 'BASE', startAt: iso(37), endAt: iso(37), place: place('wydzial'), label: 'Przekazanie: Michał, Julia' },
]
const SAMPLE_TIMELINE: ScheduleItem[] = [
  { kind: 'BASE', startAt: iso(0), endAt: iso(45), place: place('pracownia'), label: 'Ola: przerabiam ubrania' },
  { kind: 'EXTRA', startAt: iso(45), endAt: iso(55), place: place('pracownia'), label: 'Julia: naprawa spodni' },
]

/** Przegląd komponentów we wszystkich stanach. Hover i focus: najedź myszą albo przejdź klawiszem Tab. */
export function UiKit() {
  usePageTitle('Kit UI')
  const [pressed, setPressed] = useState(true)
  const [mode, setMode] = useState<Mode>('ALONG')
  return (
    <div className="page kit">
      <header className="page-head">
        <h1>Kit UI</h1>
        <p className="page-head__lead">Stany: domyślny, hover (najedź), focus (Tab), disabled, error.</p>
      </header>

      <section className="section" aria-labelledby="k-buttons">
        <h2 id="k-buttons">Przyciski</h2>
        <div className="cluster">
          <Button>Akceptuję</Button>
          <Button variant="secondary">Nie teraz</Button>
          <Button variant="ghost">Pokaż szczegóły</Button>
          <Button disabled>Zapisz (disabled)</Button>
          <Button invalid aria-describedby="btn-err">
            Spróbuj ponownie
          </Button>
        </div>
        <p id="btn-err" className="field__error">
          Przycisk w stanie błędu: zapis się nie udał.
        </p>
      </section>

      <section className="section" aria-labelledby="k-fields">
        <h2 id="k-fields">Pola</h2>
        <div className="kit__grid">
          <TextField label="Pole (domyślne)" placeholder="np. ksero" />
          <TextField label="Pole z podpowiedzią" hint="Limit dodatkowego czasu, w minutach." defaultValue="15" />
          <TextField label="Pole (disabled)" disabled defaultValue="Nie do edycji" />
          <TextField label="Pole (błąd)" error="Limit od 0 do 60 minut." defaultValue="-5" />
          <TextAreaField label="Opis" placeholder="Chcę naprawić spodnie" />
          <SelectField label="Miejsce">
            <option>Akademik, pracownia wspólna</option>
            <option>Ksero przy bibliotece</option>
          </SelectField>
          <CheckboxField label="Pole wyboru" defaultChecked />
          <CheckboxField label="Pole wyboru (błąd)" error="To pole jest wymagane." />
        </div>
      </section>

      <section className="section" aria-labelledby="k-chips">
        <h2 id="k-chips">Chipy</h2>
        <div className="cluster">
          <ToggleChip pressed={pressed} onClick={() => setPressed(!pressed)}>
            Po drodze
          </ToggleChip>
          <ToggleChip pressed={false}>Razem</ToggleChip>
          <ToggleChip pressed={false} disabled>
            Oba (disabled)
          </ToggleChip>
          <ToggleChip pressed={false} invalid>
            Błąd
          </ToggleChip>
        </div>
        <div className="cluster">
          <Tag>Neutralny</Tag>
          <Tag tone="green">Potwierdzona</Tag>
          <Tag tone="blue">Wykonana</Tag>
          <Tag tone="amber">Czeka na drugą zgodę</Tag>
          <Tag tone="error">Konflikt</Tag>
        </div>
      </section>

      <section className="section" aria-labelledby="k-cards">
        <h2 id="k-cards">Karty</h2>
        <div className="kit__grid">
          <Card>Karta domyślna</Card>
          <Card tone="green">Karta zielona</Card>
          <Card disabled>Karta nieaktywna (wygasła)</Card>
          <Card invalid>Karta w stanie błędu: ten wybór przekracza limit.</Card>
        </div>
      </section>

      <section className="section" aria-labelledby="k-notices">
        <h2 id="k-notices">Komunikaty</h2>
        <div className="kit__grid">
          <Notice tone="info" title="Informacja">Szacowane minuty to szacunek, nie pomiar.</Notice>
          <Notice tone="success" title="Gotowe">Fuzja potwierdzona.</Notice>
          <Notice tone="warning" title="Uwaga">Dołączanie zamyka się za 3 min.</Notice>
          <Notice tone="error" title="Błąd">Czas na dołączenie minął.</Notice>
        </div>
      </section>

      <section className="section" aria-labelledby="k-domain">
        <h2 id="k-domain">Elementy domenowe</h2>
        <ModePicker value={mode} onChange={setMode} />
        <div className="cluster">
          <TtlCountdown acceptUntil={SAMPLE_OPEN} />
          <TtlCountdown acceptUntil={SAMPLE_CLOSED} />
        </div>
        <div>
          <CampusMap
            places={places}
            lines={[
              { mode: 'ALONG', stops: SAMPLE_ROUTE.filter((s) => s.kind === 'BASE').map((s) => s.place), variant: 'base' },
              { mode: 'ALONG', stops: SAMPLE_ROUTE.map((s) => s.place) },
            ]}
            markers={[
              ...SAMPLE_ROUTE.map((s) => ({ place: s.place, kind: s.kind === 'EXTRA' ? ('extra' as const) : ('stop' as const) })),
              { place: place('paczkomat'), kind: 'outside' as const },
            ]}
            summary="Przykładowy schemat trasy z dodatkowymi przystankami."
          />
          <MapLegend
            items={[
              { kind: 'along', label: 'Trasa z fuzją' },
              { kind: 'base', label: 'Trasa bez fuzji' },
              { kind: 'extra', label: 'Dodatkowy przystanek' },
              { kind: 'outside', label: 'Poza trasą' },
            ]}
          />
        </div>
        <div className="kit__grid">
          <RouteView schedule={SAMPLE_ROUTE} outside={[place('paczkomat')]} />
          <TimelineView schedule={SAMPLE_TIMELINE} windowEnd={iso(60)} />
        </div>
      </section>

      <section className="section" aria-labelledby="k-states">
        <h2 id="k-states">Stany</h2>
        <div className="kit__grid">
          <EmptyState title="Czekamy na pasujący plan" action={<Button variant="secondary">Dodaj plan</Button>}>
            Nie pokazujemy sztucznych dopasowań.
          </EmptyState>
          <ErrorState onRetry={() => undefined}>Serwer nie odpowiada.</ErrorState>
          <LoadingState label="Wczytuję propozycje…" />
        </div>
      </section>
    </div>
  )
}

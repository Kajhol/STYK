import { useState } from 'react'
import { usePageTitle } from '../app/usePageTitle.ts'
import { ConfirmMinutes } from '../components/wow/ConfirmMinutes.tsx'
import { MatcherComparison } from '../components/wow/MatcherComparison.tsx'
import { PotentialSlider } from '../components/wow/PotentialSlider.tsx'
import { comparison, parsedLenaPlan, simulationByMinutes } from '../fixtures/demo.ts'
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

/** Przegląd komponentów we wszystkich stanach. Hover i focus: najedź myszą albo przejdź klawiszem Tab. */
export function UiKit() {
  usePageTitle('Kit UI')
  const [pressed, setPressed] = useState(true)
  const [minutesValue, setMinutesValue] = useState(10)
  const resource = parsedLenaPlan.potentialResources[0]
  return (
    <div className="page kit">
      <header className="page-head">
        <h1>Kit UI</h1>
        <p className="page-head__lead">Stany: domyślny, hover (najedź), focus (Tab), disabled, error.</p>
      </header>

      <section className="section" aria-labelledby="k-buttons">
        <h2 id="k-buttons">Przyciski</h2>
        <div className="cluster">
          <Button>Akceptuję propozycję</Button>
          <Button variant="secondary">Nie teraz</Button>
          <Button variant="ghost">Zmień zakres</Button>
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
          <TextField label="Pole (domyślne)" placeholder="np. biblioteka" />
          <TextField label="Pole z podpowiedzią" hint="Podpowiedź pod etykietą." defaultValue="9:00" />
          <TextField label="Pole (disabled)" disabled defaultValue="Nie do edycji" />
          <TextField label="Pole (błąd)" error="Podaj liczbę minut od 0 do 120." defaultValue="-5" />
          <TextAreaField label="Opis" placeholder="Będę w bibliotece 9–10 i uczę się C++" />
          <SelectField label="Miejsce">
            <option>Biblioteka główna</option>
            <option>Akademik A</option>
          </SelectField>
          <CheckboxField label="Pole wyboru" defaultChecked />
          <CheckboxField label="Pole wyboru (błąd)" error="To pole jest wymagane." />
        </div>
      </section>

      <section className="section" aria-labelledby="k-chips">
        <h2 id="k-chips">Chipy</h2>
        <div className="cluster">
          <ToggleChip pressed={pressed} onClick={() => setPressed(!pressed)}>
            Tekstem
          </ToggleChip>
          <ToggleChip pressed={false}>Krótka rozmowa</ToggleChip>
          <ToggleChip pressed={false} disabled>
            W grupie (disabled)
          </ToggleChip>
          <ToggleChip pressed={false} invalid>
            Błąd
          </ToggleChip>
        </div>
        <div className="cluster">
          <Tag>Neutralny</Tag>
          <Tag tone="green">Przyjęta</Tag>
          <Tag tone="blue">Zakończona</Tag>
          <Tag tone="amber">Czeka na zgody</Tag>
          <Tag tone="error">Konflikt</Tag>
        </div>
      </section>

      <section className="section" aria-labelledby="k-cards">
        <h2 id="k-cards">Karty</h2>
        <div className="kit__grid">
          <Card>Karta domyślna</Card>
          <Card tone="green">Karta zielona</Card>
          <Card disabled>Karta nieaktywna (wygasła)</Card>
          <Card invalid>Karta w stanie błędu: propozycja się zmieniła.</Card>
        </div>
      </section>

      <section className="section" aria-labelledby="k-notices">
        <h2 id="k-notices">Komunikaty</h2>
        <div className="kit__grid">
          <Notice tone="info" title="Informacja">Interpretacja z prostych reguł.</Notice>
          <Notice tone="success" title="Gotowe">Granice zapisane.</Notice>
          <Notice tone="warning" title="Uwaga">1 propozycja czeka na decyzję.</Notice>
          <Notice tone="error" title="Błąd">Nie udało się zapisać decyzji.</Notice>
        </div>
      </section>

      <section className="section" aria-labelledby="k-wow">
        <h2 id="k-wow">Momenty WOW (props z fixtures)</h2>
        <ConfirmMinutes
          question={resource.confirmationQuestion}
          reason={resource.reason}
          minutes={resource.extraMinutes}
          onYes={() => undefined}
          onNo={() => undefined}
          onEdit={() => undefined}
        />
        <div className="kit__grid">
          <PotentialSlider
            savedMinutes={0}
            value={minutesValue}
            max={15}
            step={5}
            onChange={setMinutesValue}
            result={simulationByMinutes[minutesValue] ?? null}
            onApply={() => undefined}
          />
          <MatcherComparison {...comparison} />
        </div>
      </section>

      <section className="section" aria-labelledby="k-states">
        <h2 id="k-states">Stany</h2>
        <div className="kit__grid">
          <EmptyState title="Na razie brak propozycji" action={<Button variant="secondary">Dodaj plan na dziś</Button>}>
            Dodaj plan, a silnik poszuka dopasowań.
          </EmptyState>
          <ErrorState onRetry={() => undefined}>Serwer nie odpowiada.</ErrorState>
          <LoadingState label="Wczytuję propozycje…" />
        </div>
      </section>
    </div>
  )
}

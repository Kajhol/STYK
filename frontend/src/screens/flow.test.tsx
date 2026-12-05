import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/renderApp.tsx'

describe('Główne flow na fixtures', () => {
  it('Dzisiaj → plan → interpretacja → „masz 5 minut?” → propozycja → akceptacja', async () => {
    renderApp('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Cześć, Lena' })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('Tryb demo')

    fireEvent.click(screen.getByRole('link', { name: /Co robisz\?/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Pokaż interpretację' }))
    expect(await screen.findByText('Wpisz choć kilka słów.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Opisz swój plan/), { target: { value: 'Biblioteka 9–10, C++' } })
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż interpretację' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Zgadza się, dalej' }))

    expect(screen.getByRole('heading', { name: 'Masz 5 minut na przejrzenie prostego kodu C++?' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tak, mam 5 minut' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Pomoc z błędem C++' })).toBeInTheDocument()
    expect(screen.getByText('Potwierdzenie zapisane')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Akceptuję propozycję' }))
    expect(await screen.findByText('Wszyscy się zgodzili. Propozycja jest przyjęta.')).toBeInTheDocument()
  })

  it('NIE na „masz 5 minut?” nie tworzy propozycji', async () => {
    renderApp('/dodaj/plan')
    fireEvent.change(await screen.findByLabelText(/Opisz swój plan/), { target: { value: 'Biblioteka' } })
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż interpretację' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Zgadza się, dalej' }))
    fireEvent.click(screen.getByRole('button', { name: 'Nie tym razem' }))
    expect(await screen.findByText('W porządku, nie zapisaliśmy tej sugestii')).toBeInTheDocument()
  })

  it('Potencjał: suwak przelicza wynik z symulatora, bez zapisu', async () => {
    renderApp('/potencjal')
    const slider = await screen.findByRole('slider', { name: 'Dodatkowe minuty' })
    fireEvent.change(slider, { target: { value: '5' } })
    expect(await screen.findByText('+5 min odblokuje 1 nową osobę w 1 nowej możliwości.')).toBeInTheDocument()
    expect(screen.getByText('Teraz zapisane: 0 min')).toBeInTheDocument()
    expect(await screen.findByText('Zwykły matcher')).toBeInTheDocument()
  })

  it('Moje: zakładki grupują po statusie', async () => {
    renderApp('/moje')
    const tabs = await screen.findByRole('tablist', { name: 'Status aktywności' })
    fireEvent.click(within(tabs).getByRole('tab', { name: /Zakończone/ }))
    expect(await screen.findByRole('link', { name: /Pożyczenie ładowarki USB-C/ })).toBeInTheDocument()
  })

  it('Ustawienia: brak form kontaktu bez trybu OFF to błąd przy polu', async () => {
    renderApp('/ustawienia')
    for (const name of [/Tekstem/, /Cicho, obok siebie/]) {
      fireEvent.click(await screen.findByRole('button', { name }))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz granice' }))
    expect(await screen.findByText('Wybierz co najmniej jedną formę albo włącz tryb OFF.')).toBeInTheDocument()
  })

  it('nieznany adres pokazuje stronę 404', async () => {
    renderApp('/nie-ma')
    expect(await screen.findByRole('heading', { level: 1, name: 'Nie ma takiej strony' })).toBeInTheDocument()
  })
})

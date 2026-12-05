/*
 * DANE SYNTETYCZNE do szkieletu UI (STYK_FINAL §16). Fikcyjne osoby, nie dane z prawdziwej uczelni.
 * Te wartości NIE są wynikiem silnika. Po tasku 1.4 zastąpią je fixtures z contract/,
 * a potem odpowiedzi prawdziwego API. Zalogowana osoba w demo: Lena.
 */
import type { MatcherComparison, Me, Opportunity, ParsedIntent, SimulationResult, Zone } from '../api/types.ts'

export const zones: Zone[] = [
  { id: 'lib', name: 'Biblioteka główna, sala cicha' },
  { id: 'lib-cafe', name: 'Biblioteka, kawiarnia na parterze' },
  { id: 'dorm-a', name: 'Akademik A, świetlica' },
]
const zone = (id: string) => zones.find((z) => z.id === id)!

export const me: Me = {
  user: { id: 'u-lena', displayName: 'Lena' },
  communityName: 'Kampus (pilot)',
  preferences: {
    allowedModes: ['TEXT_ASYNC', 'QUIET'],
    contactOff: false,
    maxExtraMinutes: 0,
    maxSessionMinutes: 60,
    maxGroupSize: 3,
    allowedZones: ['lib', 'lib-cafe'],
    allowNewPeople: true,
  },
}

/** Przykładowa odpowiedź parsera dla planu Leny (§5.1, §10). */
export const parsedLenaPlan: ParsedIntent = {
  draft: {
    kind: 'plan',
    text: 'Będę w bibliotece 9–10 i uczę się C++',
    zoneId: 'lib',
    startAt: '2026-12-06T09:00:00+01:00',
    endAt: '2026-12-06T10:00:00+01:00',
  },
  normalizedTags: ['cpp', 'nauka', 'biblioteka'],
  potentialResources: [
    {
      id: 'r-lena-cpp',
      type: 'micro_help',
      tags: ['cpp', 'code_review'],
      reason: 'Uczysz się C++ w bibliotece w tym samym oknie co osoba, która utknęła na prostym błędzie.',
      confirmationQuestion: 'Masz 5 minut na przejrzenie prostego kodu C++?',
      extraMinutes: 5,
      requiresConfirmation: true,
    },
  ],
  unknowns: ['Czy chcesz pomagać tylko tekstem, czy też krótką rozmową?'],
  suggestedModes: ['TEXT_ASYNC', 'QUIET'],
  fallback: false,
}

export const opportunities: Opportunity[] = [
  {
    id: 'o-olek-cpp',
    templateId: 'T02',
    title: 'Pomoc z błędem C++',
    goal: 'Olek dostaje wyjaśnienie prostego błędu kompilacji.',
    status: 'PROPOSED',
    startAt: '2026-12-06T09:00:00+01:00',
    endAt: '2026-12-06T10:00:00+01:00',
    zone: zone('lib'),
    version: 1,
    roles: [
      {
        userId: 'u-lena',
        displayName: 'Lena',
        isMe: true,
        contribution: 'Przeglądasz fragment kodu i odpisujesz, co poprawić.',
        benefit: 'Utrwalasz to, czego się uczysz.',
        mode: 'TEXT_ASYNC',
        extraMinutes: 5,
        consent: 'PENDING',
      },
      {
        userId: 'u-olek',
        displayName: 'Olek',
        isMe: false,
        contribution: 'Udostępnia fragment kodu i komunikat błędu.',
        benefit: 'Rozumie błąd i może iść dalej.',
        mode: 'TEXT_ASYNC',
        extraMinutes: 0,
        consent: 'YES',
      },
    ],
    explanation: [
      'Oboje jesteście w bibliotece między 9:00 a 10:00.',
      'Oboje akceptujecie kontakt tekstowy.',
      'Twój dodatkowy nakład: 5 min, zgodnie z tym, co potwierdzisz.',
    ],
    conditions: ['Tylko wiadomości tekstowe, bez rozmowy.', 'Możesz zrezygnować w każdej chwili.'],
  },
  {
    id: 'o-maja-quiet',
    templateId: 'T03',
    title: 'Cicha sesja nauki',
    goal: 'Wspólna obecność przy nauce, bez obowiązku rozmowy.',
    status: 'ACCEPTED',
    startAt: '2026-12-06T09:00:00+01:00',
    endAt: '2026-12-06T10:00:00+01:00',
    zone: zone('lib'),
    version: 2,
    roles: [
      {
        userId: 'u-lena',
        displayName: 'Lena',
        isMe: true,
        contribution: 'Uczysz się przy wspólnym stoliku.',
        benefit: 'Łatwiej utrzymać skupienie.',
        mode: 'QUIET',
        extraMinutes: 0,
        consent: 'YES',
      },
      {
        userId: 'u-maja',
        displayName: 'Maja',
        isMe: false,
        contribution: 'Uczy się przy wspólnym stoliku.',
        benefit: 'Łatwiej utrzymać skupienie.',
        mode: 'QUIET',
        extraMinutes: 0,
        consent: 'YES',
      },
    ],
    explanation: ['I tak będziecie w bibliotece w tym samym czasie.', 'Obie wybrałyście tryb „cicho”.'],
    conditions: ['Bez obowiązku rozmowy.', 'Miejsce publiczne.'],
  },
  {
    id: 'o-jan-charger',
    templateId: 'T01',
    title: 'Pożyczenie ładowarki USB-C',
    goal: 'Ładowarka na 2 godziny, zwrot w tym samym miejscu.',
    status: 'COMPLETED',
    startAt: '2026-12-05T13:00:00+01:00',
    endAt: '2026-12-05T15:00:00+01:00',
    zone: zone('lib-cafe'),
    version: 1,
    roles: [
      {
        userId: 'u-lena',
        displayName: 'Lena',
        isMe: true,
        contribution: 'Oddajesz ładowarkę o 15:00.',
        benefit: 'Ładujesz laptopa.',
        mode: 'NO_CONTACT_HANDOFF',
        extraMinutes: 0,
        consent: 'YES',
      },
      {
        userId: 'u-jan',
        displayName: 'Jan',
        isMe: false,
        contribution: 'Pożycza ładowarkę (1 szt., potwierdzone).',
        benefit: 'Bez wzajemności — po prostu pomaga.',
        mode: 'NO_CONTACT_HANDOFF',
        extraMinutes: 0,
        consent: 'YES',
      },
    ],
    explanation: ['Jawna oferta Jana pasuje do Twojej potrzeby.', 'Przekazanie w miejscu publicznym.'],
    conditions: ['Zwrot do 15:00 w tym samym miejscu.'],
  },
  {
    id: 'o-sara-test',
    templateId: 'T05',
    title: 'Test aplikacji Piotra',
    goal: 'Piotr dostaje feedback, Sara i Ty ćwiczycie testowanie.',
    status: 'DECLINED',
    startAt: '2026-12-05T18:00:00+01:00',
    endAt: '2026-12-05T18:30:00+01:00',
    zone: zone('dorm-a'),
    version: 1,
    roles: [
      {
        userId: 'u-lena',
        displayName: 'Lena',
        isMe: true,
        contribution: 'Testujesz aplikację i piszesz uwagi.',
        benefit: 'Praktyka testowania.',
        mode: 'TEXT_ASYNC',
        extraMinutes: 30,
        consent: 'NO',
      },
    ],
    explanation: ['Zaproponowane na podstawie Twojego wcześniejszego planu.'],
    conditions: ['Asynchronicznie, do 18:30.'],
  },
]

/** Przykładowe odpowiedzi symulatora dla Leny (AT06: 0 → 5 min odblokowuje pomoc Olkowi). */
export const simulationByMinutes: Record<number, SimulationResult> = {
  0: {
    patch: { extraMinutes: 0 },
    baselineCount: 1,
    hypotheticalCount: 1,
    added: [],
    removed: [],
    uniqueOtherPeopleCount: 0,
    alternativeNotCumulative: true,
  },
  5: {
    patch: { extraMinutes: 5 },
    baselineCount: 1,
    hypotheticalCount: 2,
    added: [
      {
        key: 'T02|n-olek-cpp|u-lena,u-olek|r-lena-cpp',
        title: 'Pomoc Olkowi z błędem C++',
        requiredExtraMinutes: 5,
        participantCount: 2,
        explanation: 'Olek potrzebuje 5 minut pomocy tekstem w tym samym oknie.',
      },
    ],
    removed: [],
    uniqueOtherPeopleCount: 1,
    alternativeNotCumulative: true,
  },
  10: {
    patch: { extraMinutes: 10 },
    baselineCount: 1,
    hypotheticalCount: 3,
    added: [
      {
        key: 'T02|n-olek-cpp|u-lena,u-olek|r-lena-cpp',
        title: 'Pomoc Olkowi z błędem C++',
        requiredExtraMinutes: 5,
        participantCount: 2,
        explanation: 'Olek potrzebuje 5 minut pomocy tekstem w tym samym oknie.',
      },
      {
        key: 'T05|n-piotr-test|u-lena,u-piotr|r-lena-test',
        title: 'Krótki test aplikacji Piotra',
        requiredExtraMinutes: 10,
        participantCount: 2,
        explanation: 'Piotr szuka osoby do 10-minutowego testu, asynchronicznie.',
      },
    ],
    removed: [],
    uniqueOtherPeopleCount: 2,
    alternativeNotCumulative: true,
  },
  15: {
    patch: { extraMinutes: 15 },
    baselineCount: 1,
    hypotheticalCount: 3,
    added: [
      {
        key: 'T02|n-olek-cpp|u-lena,u-olek|r-lena-cpp',
        title: 'Pomoc Olkowi z błędem C++',
        requiredExtraMinutes: 5,
        participantCount: 2,
        explanation: 'Olek potrzebuje 5 minut pomocy tekstem w tym samym oknie.',
      },
      {
        key: 'T05|n-piotr-test|u-lena,u-piotr|r-lena-test',
        title: 'Krótki test aplikacji Piotra',
        requiredExtraMinutes: 10,
        participantCount: 2,
        explanation: 'Piotr szuka osoby do 10-minutowego testu, asynchronicznie.',
      },
    ],
    removed: [],
    uniqueOtherPeopleCount: 2,
    alternativeNotCumulative: true,
  },
}

/** Przykład do WOW 3. Liczby z opisu zadania, nie z silnika; podmieni je endpoint porównania. */
export const comparison: MatcherComparison = {
  totalNeeds: 12,
  baseline: {
    covered: 2,
    label: 'Zwykły matcher',
    description: 'Łączy tylko ręcznie wystawione oferty z potrzebami.',
  },
  styk: {
    covered: 7,
    label: 'STYK',
    description: 'Ten sam zbiór deklaracji, plus potwierdzone ukryte zasoby i scenariusze Fusion.',
  },
  synthetic: true,
}

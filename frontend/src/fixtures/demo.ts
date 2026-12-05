/*
 * DANE FIKCYJNE do szkieletu UI (docs/FUSION_Concept.md §9: scenariusze demo A i B).
 * To NIE jest wynik silnika: tabele „co jest wykonalne przy jakim budżecie” są przepisane ze scenariuszy,
 * żeby UI dało się przeklikać. Po tasku 1.4 zastąpią je odpowiedzi prawdziwego API (GET /plans/{id}/matches).
 *
 * Czas: scenariusz A liczy się względem T = chwila wczytania aplikacji (żeby demo nie wygasało, §9).
 * Scenariusz B: najbliższe 18:00, w którym da się jeszcze dołączyć.
 */
import type { Capability, DemoUser, JoinRequest, Need, Place, Plan, Preset, Project } from '../api/types.ts'

export const users: DemoUser[] = [
  { id: 'u-tomek', displayName: 'Tomek' },
  { id: 'u-julia', displayName: 'Julia' },
  { id: 'u-adam', displayName: 'Adam' },
  { id: 'u-michal', displayName: 'Michał' },
  { id: 'u-kasia', displayName: 'Kasia' },
  { id: 'u-ola', displayName: 'Ola' },
]
const name = (id: string) => users.find((u) => u.id === id)!.displayName

/** Schemat kampusu (fikcyjny): x/y to pozycje na rysunku, nie współrzędne GPS. */
export const places: Place[] = [
  { id: 'akademik', label: 'Akademik, wejście główne', x: 10, y: 72 },
  { id: 'ksero', label: 'Ksero przy bibliotece', x: 36, y: 38 },
  { id: 'sklep', label: 'Sklep elektroniczny', x: 62, y: 60 },
  { id: 'wydzial', label: 'Wydział, hol', x: 90, y: 24 },
  { id: 'paczkomat', label: 'Punkt odbioru paczek', x: 70, y: 90 },
  { id: 'pracownia', label: 'Akademik, pracownia wspólna', x: 18, y: 50 },
  { id: 'kuchnia', label: 'Akademik, kuchnia wspólna', x: 24, y: 86 },
]
export const place = (id: string) => places.find((p) => p.id === id)!

/** Czasy przejść na schemacie (min). Fikcyjne, do opisu trasy; nie są pomiarem. */
export const edges: { from: string; to: string; minutes: number }[] = [
  { from: 'akademik', to: 'ksero', minutes: 5 },
  { from: 'ksero', to: 'sklep', minutes: 6 },
  { from: 'sklep', to: 'wydzial', minutes: 7 },
]

const sewing: Capability[] = [
  { tag: 'maszyna_do_szycia', type: 'ITEM', label: 'Maszyna do szycia', conditions: 'Obsługa w obecności właściciela' },
  { tag: 'szycie_podstawy', type: 'SKILL', label: 'Podstawy szycia' },
]

export const presets: Preset[] = [
  {
    id: 'ksero',
    label: 'Ksero',
    mode: 'ALONG',
    title: 'Idę na ksero, potem na wydział',
    tags: ['odbior', 'wydruk', 'przekazanie'],
    placeIds: ['akademik', 'ksero', 'sklep', 'wydzial'],
    capabilities: [{ tag: 'odbior', type: 'TASK', label: 'Odbiór i przekazanie drobnej rzeczy' }],
  },
  {
    id: 'zakupy',
    label: 'Zakupy',
    mode: 'ALONG',
    title: 'Idę do sklepu',
    tags: ['zakupy', 'odbior'],
    placeIds: ['akademik', 'sklep'],
    capabilities: [{ tag: 'zakup', type: 'TASK', label: 'Drobny zakup w zaakceptowanym sklepie' }],
  },
  {
    id: 'wydzial',
    label: 'Do wydziału',
    mode: 'ALONG',
    title: 'Idę na wydział',
    tags: ['przekazanie'],
    placeIds: ['akademik', 'wydzial'],
    capabilities: [{ tag: 'przekazanie', type: 'TASK', label: 'Przekazanie w publicznym punkcie' }],
  },
  {
    id: 'szycie',
    label: 'Szycie',
    mode: 'TOGETHER',
    title: 'Przerabiam ubrania',
    tags: ['szycie', 'naprawa_odziezy'],
    placeIds: ['pracownia'],
    capabilities: sewing,
  },
  {
    id: 'gotowanie',
    label: 'Gotowanie',
    mode: 'TOGETHER',
    title: 'Gotuję obiad',
    tags: ['gotowanie', 'nauka_gotowania'],
    placeIds: ['kuchnia'],
    capabilities: [{ tag: 'gotowanie', type: 'SKILL', label: 'Podstawy gotowania' }],
  },
  {
    id: 'nauka',
    label: 'Nauka',
    mode: 'TOGETHER',
    title: 'Uczę się w pracowni',
    tags: ['nauka'],
    placeIds: ['pracownia'],
    capabilities: [{ tag: 'nauka_razem', type: 'SKILL', label: 'Wspólna nauka' }],
  },
]

// ---------- czas ----------

const MIN = 60_000
export const T0 = new Date(Math.floor(Date.now() / MIN) * MIN)
export const at = (base: Date, minutes: number) => new Date(base.getTime() + minutes * MIN).toISOString()

/** Najbliższe 18:00 (czas lokalny), do którego zostało co najmniej 30 min. */
function nextEvening(): Date {
  const d = new Date(T0)
  d.setHours(18, 0, 0, 0)
  if (d.getTime() - T0.getTime() < 30 * MIN) d.setDate(d.getDate() + 1)
  return d
}
export const B0 = nextEvening()

// ---------- scenariusz A: Along, jedna trasa, trzy potrzeby ----------

const needA = (
  id: string,
  requesterId: string,
  title: string,
  servicePlaceId: string,
  tags: string[],
): Need => ({
  id,
  requesterId,
  requesterName: name(requesterId),
  title,
  requiredTags: tags,
  allowedModes: ['ALONG'],
  servicePlace: place(servicePlaceId),
  handoverPlace: place('wydzial'),
  earliestAt: at(T0, 0),
  deadlineAt: at(T0, 45),
  serviceMinutes: 2,
  estimatedCostGrosz: 0,
  status: 'OPEN',
  version: 1,
})

export const needsA: Need[] = [
  needA('battery_01', 'u-adam', 'Odebrać opłaconą baterię 9V ze sklepu', 'sklep', ['odbior']),
  needA('handover_01', 'u-michal', 'Przekazać kopertę z Akademika na Wydział', 'akademik', ['przekazanie']),
  needA('print_01', 'u-julia', 'Odebrać mój gotowy, niepoufny wydruk z ksera', 'ksero', ['odbior', 'wydruk']),
  needA('parcel_01', 'u-kasia', 'Odebrać paczkę z punktu odbioru', 'paczkomat', ['odbior']),
]

/**
 * Przepisane ze scenariusza A: przy budżecie b wykonalna paczka to pierwsze floor(b/2) potrzeby
 * w kolejności rankingu (remis → stabilne ID). parcel_01 zawsze odrzucona: punkt spoza planu.
 */
export const scenarioA = {
  routePlaceIds: ['akademik', 'ksero', 'sklep', 'wydzial'],
  baselineMinutes: 18,
  rankedNeedIds: ['battery_01', 'handover_01', 'print_01'],
  rejected: [{ needId: 'parcel_01', code: 'PLACE_NOT_ALLOWED' as const, reason: 'Punkt poza Twoją trasą: odbiór paczek nie jest dopuszczony jako dodatkowy przystanek.' }],
}

// ---------- scenariusz B: Together, rzecz + umiejętność ----------

export const planB: Plan = {
  id: 'together_01',
  hostId: 'u-ola',
  hostName: 'Ola',
  mode: 'TOGETHER',
  actionTag: 'szycie',
  title: 'Przerabiam ubrania',
  createdAt: at(T0, -60),
  startAt: at(B0, 0),
  baseEndAt: at(B0, 45),
  acceptUntil: at(B0, -15),
  extraBudgetMinutes: 15,
  maxRequests: 2,
  maxCostGrosz: 0,
  places: [place('pracownia')],
  capabilities: sewing,
  conditions: ['Maszyna zostaje pod kontrolą właściciela', 'Materiały i nici przynosisz sam(a)', 'Miejsce publiczne'],
  status: 'OPEN',
  version: 1,
}

const needB = (id: string, requesterId: string, title: string, minutes: number, fromMin: number): Need => ({
  id,
  requesterId,
  requesterName: name(requesterId),
  title,
  requiredTags: ['naprawa_odziezy'],
  allowedModes: ['TOGETHER'],
  servicePlace: place('pracownia'),
  handoverPlace: null,
  earliestAt: at(B0, fromMin),
  deadlineAt: at(B0, 60),
  serviceMinutes: minutes,
  estimatedCostGrosz: 0,
  status: 'OPEN',
  version: 1,
})

export const needsB: Need[] = [
  needB('pants_01', 'u-julia', 'Chcę naprawić spodnie', 10, 45),
  needB('pocket_01', 'u-adam', 'Chcę zaszyć kieszeń', 5, 55),
]

/** Przepisane ze scenariusza B: okna sekwencyjne po bazowej czynności (Julia 10 min, potem Adam 5 min). */
export const scenarioB = {
  windows: [
    { needId: 'pants_01', startMin: 45, endMin: 55 },
    { needId: 'pocket_01', startMin: 55, endMin: 60 },
  ],
}

// ---------- Role Switch: kolejna okazja z odwróconymi rolami ----------

const C0 = new Date(B0.getTime() + 19 * 60 * MIN) // następny dzień, 13:00

export const planCooking: Plan = {
  id: 'together_cook_01',
  hostId: 'u-julia',
  hostName: 'Julia',
  mode: 'TOGETHER',
  actionTag: 'gotowanie',
  title: 'Gotuję tani obiad',
  createdAt: at(T0, -30),
  startAt: at(C0, 0),
  baseEndAt: at(C0, 45),
  acceptUntil: at(C0, -30),
  extraBudgetMinutes: 20,
  maxRequests: 1,
  maxCostGrosz: 0,
  places: [place('kuchnia')],
  capabilities: [{ tag: 'nauka_gotowania', type: 'SKILL', label: 'Podstawy gotowania' }],
  conditions: ['Składniki na własną porcję przynosisz sam(a)', 'Kuchnia wspólna akademika'],
  status: 'OPEN',
  version: 1,
}

export const needCooking: Need = {
  id: 'cook_need_01',
  requesterId: 'u-ola',
  requesterName: 'Ola',
  title: 'Chcę nauczyć się taniego posiłku',
  requiredTags: ['nauka_gotowania'],
  allowedModes: ['TOGETHER'],
  servicePlace: place('kuchnia'),
  handoverPlace: null,
  earliestAt: at(C0, 0),
  deadlineAt: at(C0, 90),
  serviceMinutes: 20,
  estimatedCostGrosz: 0,
  status: 'OPEN',
  version: 1,
}

/* ===== Projekty (FIKCYJNE dane demo): ludzie szukają osób do projektów technicznych ===== */

export const projects: Project[] = [
  {
    id: 'proj_cad_01',
    ownerId: 'u-adam',
    ownerName: name('u-adam'),
    category: 'cad',
    title: 'Uchwyt na telefon do roweru, druk 3D',
    description: 'Mam pierwszy model w FreeCAD, ale mocowanie pęka na zakrętach. Szukam kogoś, kto pomoże poprawić konstrukcję i ustawienia druku.',
    lookingFor: ['FreeCAD lub Fusion 360', 'Druk 3D'],
    spots: 1,
    weeklyHours: 2,
    place: place('pracownia'),
    members: [],
    status: 'OPEN',
    createdAt: at(T0, -60 * 26),
  },
  {
    id: 'proj_prog_01',
    ownerId: 'u-kasia',
    ownerName: name('u-kasia'),
    category: 'programowanie',
    title: 'Grafik pralni w akademiku',
    description: 'Prosta strona, na której widać wolne pralki i można zapisać się na godzinę. Mam szkic ekranów, brakuje mi osoby od frontu i kogoś do testów.',
    lookingFor: ['React lub HTML/CSS', 'Testowanie'],
    spots: 2,
    weeklyHours: 3,
    place: place('kuchnia'),
    members: [],
    status: 'OPEN',
    createdAt: at(T0, -60 * 5),
  },
  {
    id: 'proj_elek_01',
    ownerId: 'u-michal',
    ownerName: name('u-michal'),
    category: 'elektronika',
    title: 'Czujnik wilgotności do kwiatów na Arduino',
    description: 'Płytka i czujnik już są. Chcę, żeby dioda świeciła, gdy ziemia jest sucha. Szukam kogoś, kto pokaże lutowanie i pomoże z kodem.',
    lookingFor: ['Lutowanie', 'Arduino / C++'],
    spots: 1,
    weeklyHours: 2,
    place: place('pracownia'),
    members: [],
    status: 'OPEN',
    createdAt: at(T0, -60 * 50),
  },
]

/** Zgłoszenie startowe: Julia zgłosiła się do projektu Kasi (żeby autor miał co rozpatrzyć). */
export const projectRequests: JoinRequest[] = [
  {
    id: 'req_01',
    projectId: 'proj_prog_01',
    userId: 'u-julia',
    userName: name('u-julia'),
    message: 'Robiłam strony na zajęciach, chętnie wezmę ekran zapisu.',
    skills: ['React lub HTML/CSS'],
    status: 'PENDING',
    createdAt: at(T0, -90),
  },
]

// Typy domenowe UI wg docs/FUSION_Concept.md §6 (model danych) i §7 (API).
// Po tasku 1.4 źródłem prawdy będzie contract/; te typy wtedy się do niego dopasuje.

/** ISO 8601 ze strefą, np. "2026-12-06T18:00:00+01:00". Wyświetlanie: Europe/Warsaw. */
export type IsoDateTime = string

export type Mode = 'ALONG' | 'TOGETHER'

export type AppMeta = {
  name: string
  version: string
  demoMode: boolean
  now: IsoDateTime
  timezone: string
  llmEnabled: boolean
}

export type DemoUser = { id: string; displayName: string }

/** Logowanie kontem Polsl (contract/api.md „Logowanie kontem Polsl”). Odznaka = konto uczelniane, nie USOS. */
export type Affiliation = 'student' | 'staff'
export type Verification = { provider: 'microsoft'; email: string; affiliation: Affiliation; verifiedAt: IsoDateTime }
/** GET /api/me: konto z sesji Polsl albo konto demo (`verification: null`). */
export type Me = { id: string; displayName: string; verification: Verification | null }
export type AuthProviders = { microsoft: boolean }

/** Publiczny punkt kampusu. x/y to współrzędne schematu (0–100), nie GPS. */
export type Place = { id: string; label: string; x: number; y: number }

export type PresetId = 'ksero' | 'zakupy' | 'wydzial' | 'szycie' | 'gotowanie' | 'nauka'

export type Preset = {
  id: PresetId
  label: string
  mode: Mode
  /** Podpowiadany tytuł planu. */
  title: string
  tags: string[]
  /** Along: trasa (kolejne punkty). Together: jeden punkt. */
  placeIds: string[]
  capabilities: Capability[]
}

export type CapabilityType = 'TASK' | 'ITEM' | 'SKILL'

export type Capability = { tag: string; type: CapabilityType; label: string; conditions?: string }

export type PlanStatus = 'OPEN' | 'CLOSED_TO_JOIN' | 'COMPLETED' | 'CANCELLED'

export type Plan = {
  id: string
  hostId: string
  hostName: string
  /** Konto Polsl gospodarza (tag „zweryfikowany”); null/brak = bez logowania uczelnianego. */
  hostAffiliation?: Affiliation | null
  mode: Mode
  actionTag: string
  title: string
  createdAt: IsoDateTime
  startAt: IsoDateTime
  baseEndAt: IsoDateTime
  /** Do kiedy można dołączyć (TTL). Sprawdza serwer; licznik w UI to wizualizacja. */
  acceptUntil: IsoDateTime
  extraBudgetMinutes: number
  maxRequests: number
  maxCostGrosz: number
  /** Along: punkty trasy w kolejności. Together: jeden punkt. */
  places: Place[]
  allowedDetourPlaces?: Place[]
  capabilities: Capability[]
  conditions: string[]
  status: PlanStatus
  version: number
}

export type PlanDraft = {
  mode: Mode
  presetId?: PresetId
  title: string
  startAt: IsoDateTime
  /** Together: do której gospodarz robi swoje (wymagane). Along: pomijane, koniec liczy serwer z grafu. */
  baseEndAt?: IsoDateTime
  placeIds: string[]
  allowedDetourPlaceIds?: string[]
  capabilityTags: string[]
  extraBudgetMinutes: number
  ttlMinutes: number
  maxRequests: number
  maxCostGrosz: number
  conditions: string[]
}

export type NeedStatus = 'OPEN' | 'RESERVED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED'

export type Need = {
  id: string
  requesterId: string
  requesterName: string
  /** Konto Polsl osoby potrzebującej (tag „zweryfikowany”). */
  requesterAffiliation?: Affiliation | null
  title: string
  requiredTags: string[]
  allowedModes: Mode[]
  servicePlace: Place | null
  handoverPlace: Place | null
  earliestAt: IsoDateTime
  deadlineAt: IsoDateTime
  serviceMinutes: number
  estimatedCostGrosz: number
  status: NeedStatus
  version: number
}

export type NeedDraft = {
  title: string
  requiredTags: string[]
  allowedModes: Mode[]
  placeId: string
  handoverPlaceId?: string | null
  earliestAt: IsoDateTime
  deadlineAt: IsoDateTime
  serviceMinutes: number
  estimatedCostGrosz?: number
  maxCostGrosz: number
}

/** Skąd pochodzi podpowiedź asystenta: LLM, reguły ze słów kluczowych (działają bez klucza) albo wartość domyślna. */
export type SuggestionSource = 'llm' | 'rules'
export type SuggestionField = 'title' | 'requiredTags' | 'allowedModes' | 'placeId' | 'earliestAt' | 'deadlineAt' | 'serviceMinutes' | 'maxCostGrosz'

/** POST /ai/need-draft — szkic potrzeby z opisu. Tylko podpowiedź: użytkownik sprawdza pola i sam wysyła. */
export type NeedSuggestion = {
  draft: Omit<NeedDraft, 'placeId'> & { placeId: string | null; handoverPlaceId?: string | null }
  /** Pola uzupełnione przez asystenta (LLM albo reguły); pozostałe to wartości domyślne. */
  suggested: SuggestionField[]
  source: SuggestionSource
}

/** POST /ai/plan-hints — zasób, który gospodarz może jeszcze zaoferować („ukryte zasoby”). */
export type OfferHint = Capability & { reason: string }
export type OfferHints = { hints: OfferHint[]; source: SuggestionSource }

/** GET /ai/plans/{id}/explanation — wynik silnika jednym zdaniem. `engine` = opis z danych silnika (bez LLM). */
export type PlanExplanation = { text: string; source: 'llm' | 'engine' }

/**
 * GET /ai/plans/{id}/near-misses — „prawie pasuje”: potrzeba różni się od planu tylko podobnym tagiem.
 * To nie jest dopasowanie (silnik ją odrzuca); gospodarz może najwyżej uzgodnić i rozszerzyć plan.
 */
/**
 * GET /ai/habits — powtarzalny wpis z ostatnich 7 dni („znowu wydruk?”). Tylko własna historia;
 * skrót wypełnia formularz jak ostatnio, nic nie wysyła i nie wpływa na dopasowania.
 */
export type Habit =
  | { kind: 'need'; count: number; need: Need }
  | { kind: 'plan'; count: number; plan: { title: string; actionTag: string; presetId: string | null } }

/**
 * Fuzja zainteresowań (GET /ai/interest-fusions): para z jawnej tabeli (np. fotografia + natura), którą silnik uznał
 * za wykonalną. Nic nie tworzy: propozycja i zgoda obu stron idą zwykłą fuzją Together.
 */
export type InterestFusion = {
  title: string
  reason: string
  interests: [string, string]
  /** host: Twój plan pasuje do czyjejś potrzeby; guest: Twoja potrzeba pasuje do czyjegoś planu. */
  role: 'host' | 'guest'
  plan: Plan
  need: Need
}

export type NearMiss = { need: Need; missingTags: string[]; similarTags: string[]; reasons: string[] }

/** Krok trasy (Along) albo okno na osi czasu (Together). */
export type ScheduleItem = {
  kind: 'BASE' | 'EXTRA'
  startAt: IsoDateTime
  endAt: IsoDateTime
  place: Place
  label: string
  needId?: string
}

/** Jedna wykonalna propozycja: zestaw potrzeb + harmonogram + koszt przyrostowy. */
export type MatchOption = {
  needs: Need[]
  deltaMinutes: number
  baselineMinutes: number
  proposedMinutes: number
  schedule: ScheduleItem[]
  explanation: string
  /** Minuty są szacunkiem modelu, nie pomiarem. */
  estimated: true
}

export type RejectionCode =
  | 'PLACE_NOT_ALLOWED'
  | 'OVER_BUDGET'
  | 'OVER_COST'
  | 'TIME_WINDOW'
  | 'MODE_MISMATCH'
  | 'TAG_MISMATCH'
  | 'CAPACITY'
  | 'PLAN_EXPIRED'
  | 'NEED_RESERVED'
  | 'BLOCKED'

export type RejectedNeed = { need: Need; code: RejectionCode; reason: string }

/** GET /plans/{id}/matches */
export type PlanMatches = {
  plan: Plan
  budgetMinutes: number
  best: MatchOption | null
  /** Zgodne opcje indywidualne (pojedyncze potrzeby), nie tylko najlepsza paczka (§4.3). */
  alternatives: MatchOption[]
  rejected: RejectedNeed[]
  /** Ile kandydatów i podzbiorów przeszukano: nie deklarujemy globalnego optimum (§4.3). */
  searchedCandidates: number
  searchedSubsets: number
}

/** GET /needs/{id}/matches */
export type NeedMatches = { need: Need; plans: { plan: Plan; option: MatchOption }[] }

export type Decision = 'PENDING' | 'ACCEPTED' | 'DECLINED'

export type AssignmentStatus =
  | 'PROPOSED'
  | 'PARTIALLY_ACCEPTED'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'EXPIRED'

export type Assignment = {
  id: string
  fusionId: string
  plan: Plan
  need: Need
  status: AssignmentStatus
  hostDecision: Decision
  requesterDecision: Decision
  proposedStartAt: IsoDateTime
  proposedEndAt: IsoDateTime
  extraMinutes: number
  estimatedCostGrosz: number
  hostConfirmedAt: IsoDateTime | null
  requesterConfirmedAt: IsoDateTime | null
  version: number
}

/* ===== Okienka: dołączanie do cudzych planów (contract: GET /api/windows, POST /api/plans/{id}/join) ===== */

/** Żywa ocena silnika: czy ta potrzeba zmieści się teraz w planie (na aktualnych rezerwacjach). */
export type WindowCheck = {
  fits: boolean
  code: RejectionCode | null
  reason: string | null
  startAt: IsoDateTime | null
  endAt: IsoDateTime | null
  /** Koszt krańcowy dla gospodarza po już potwierdzonych osobach (szacunek). */
  extraMinutes: number | null
  /** Przyjęcie przesunie okno: potrzebujący musi zgodzić się na nowy termin. */
  moved: boolean
}

/** Zajęte okno w planie: same godziny, bez nazwisk. */
export type TakenSlot = { startAt: IsoDateTime; endAt: IsoDateTime }

/** Okienko innej osoby: czynność, którą i tak robi, wolny limit i to, co silnik dopasował z Twoich potrzeb. */
export type FusionWindow = {
  plan: Plan
  freeMinutes: number
  spotsLeft: number
  taken: TakenSlot[]
  suggestions: { need: Need; option: MatchOption }[]
  /** Twoja aktywna prośba albo fuzja w tym planie. */
  myRequest: Assignment | null
}

/** Twoje okienko: prośby czekające na Twoją zgodę (z oceną silnika) i pozostałe aktywne fuzje. */
export type MyFusionWindow = {
  plan: Plan
  freeMinutes: number
  spotsLeft: number
  taken: TakenSlot[]
  requests: { assignment: Assignment; check: WindowCheck }[]
  assignments: Assignment[]
}

export type FusionWindows = { windows: FusionWindow[]; mine: MyFusionWindow[] }

/** Potrzeba wpisana wprost przy okienku; miejsce i czas domyślnie z planu. */
export type JoinDraft = {
  title: string
  capabilityTag: string
  serviceMinutes: number
  earliestAt?: IsoDateTime
  servicePlaceId?: string
  handoverPlaceId?: string
  estimatedCostGrosz?: number
  maxCostGrosz?: number
}

/** Z czym dołączasz: istniejąca potrzeba albo nowa, opisana przy okienku. */
export type JoinInput = { needId: string } | { need: JoinDraft }

export type JoinPreview = WindowCheck & { option: MatchOption | null }

/** Prywatna zgoda na kolejny kontakt. Widzisz tylko swoją decyzję (§5). */
export type FollowUpConsent = { assignment: Assignment; otherName: string; myOptIn: boolean }

/** Sugestia Role Switch: pojawia się wyłącznie przy obustronnym opt-in i realnym dopasowaniu. */
export type FollowUpSuggestion = {
  fromAssignmentId: string
  otherName: string
  plan: Plan
  need: Need
  option: MatchOption
  rolesSwapped: boolean
  explanation: string
}

export type Home = {
  myPlans: Plan[]
  myNeeds: Need[]
  assignmentsToDecide: Assignment[]
}

/* ===== Projekty: szukanie ludzi do projektów technicznych ===== */

export type ProjectCategory = 'cad' | 'programowanie' | 'elektronika'

export type ProjectStatus = 'OPEN' | 'FULL' | 'CLOSED'

export type Project = {
  id: string
  ownerId: string
  ownerName: string
  ownerAffiliation?: Affiliation | null
  category: ProjectCategory
  title: string
  description: string
  /** Umiejętności, których autor szuka. */
  lookingFor: string[]
  /** Ilu osób szuka łącznie. */
  spots: number
  /** Szacowany czas w tygodniu (godziny). Szacunek autora, nie pomiar. */
  weeklyHours: number
  /** Publiczny punkt spotkań (bez pokoi i adresów prywatnych). */
  place: Place
  members: { userId: string; name: string }[]
  status: ProjectStatus
  createdAt: IsoDateTime
}

export type ProjectDraft = Pick<Project, 'category' | 'title' | 'description' | 'lookingFor' | 'spots' | 'weeklyHours'> & { placeId: string }

export type JoinRequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN'

/** Zgłoszenie do projektu. Widzi je tylko autor i osoba zgłaszająca. Odmowa bez konsekwencji. */
export type JoinRequest = {
  id: string
  projectId: string
  userId: string
  userName: string
  userAffiliation?: Affiliation | null
  message: string
  skills: string[]
  status: JoinRequestStatus
  createdAt: IsoDateTime
}

export type ProjectView = {
  project: Project
  /** Zgłoszenie aktywnego konta (gdy nie jest autorem). */
  myRequest: JoinRequest | null
  /** Zgłoszenia do projektu: tylko dla autora, inaczej pusta lista. */
  requests: JoinRequest[]
}

/* ===== Mapa kampusu (GET /api/map): metry, (0,0) w lewym górnym rogu, oś y w dół ===== */
export type MapPoint = [number, number]
export type BuildingPart = { polygon: MapPoint[]; heightM: number }
export type CampusBuilding = {
  id: string
  name: string | null
  address: string | null
  polygon: MapPoint[]
  holes: MapPoint[][]
  heightM?: number | null
  maxHeightM?: number | null
  heightSource?: string | null
  parts?: BuildingPart[]
}
export type StreetLabel = { name: string; a: MapPoint; b: MapPoint }
export type CampusTerrain = {
  boundary: MapPoint[]
  parks: MapPoint[][]
  pitches: MapPoint[][]
  waterPolys: MapPoint[][]
  waterLines: MapPoint[][]
  roadsMajor: MapPoint[][]
  roadsMinor: MapPoint[][]
  streetLabels?: StreetLabel[]
}
export type CampusMapData = {
  width: number
  height: number
  /** Atrybucje źródeł (OSM, GUGiK itd.) do pokazania pod mapą. */
  attribution: string
  terrain?: CampusTerrain
  buildings: CampusBuilding[]
  places: { id: string; label: string; point: MapPoint; buildingId: string | null }[]
  routes: { from: string; to: string; minutes: number; path: MapPoint[] }[]
}

# Podaj Dalej – plan implementacji

> **Dla agentów wykonawczych:** WYMAGANY SUB-SKILL: użyj superpowers:subagent-driven-development (zalecane) albo superpowers:executing-plans, aby realizować plan zadanie po zadaniu. Kroki mają składnię checkboxów (`- [ ]`) do śledzenia postępu.

> **⚠️ Założenie:** spec jeszcze nie istnieje. Plan realizuje **roboczą koncepcję** z `docs/superpowers/specs/2026-12-05-podaj-dalej-concept.md` (niepotwierdzona przez zespół). Najłatwiej zmienialne decyzje są oznaczone **[ZAŁ]** razem z zadaniem, którego dotyczą.

**Goal:** Mobilna PWA „Podaj Dalej”, która łączy sąsiadów potrzebujących rzeczy, umiejętności lub czasu z tymi, którzy mogą je oddać, z dopasowaniem i opisem ze zdjęcia przez AI, czatem na żywo i licznikiem zaoszczędzonego CO₂.

**Architecture:** Jedna aplikacja Next.js (App Router) na Vercelu. Dane, logowanie, pliki i realtime w Supabase (Postgres + PostGIS, RLS na każdej tabeli). Wywołania Claude API wyłącznie po stronie serwera (route handlers), z heurystycznym fallbackiem, żeby demo działało bez sieci/AI. Czysta logika domenowa (walidacja, punkty, CO₂, scoring) w `src/lib/**` jako funkcje bez I/O, testowana Vitestem.

**Tech Stack:** Next.js 15 + React 19 + TypeScript, Tailwind CSS v4, shadcn/ui, lucide-react, Supabase (`@supabase/supabase-js`, `@supabase/ssr`), PostGIS, Leaflet + react-leaflet + OpenStreetMap **[ZAŁ: zamiast Mapboxa – bez klucza]**, `@anthropic-ai/sdk` + `zod`, Vitest + Testing Library, Playwright (smoke e2e), Vercel.

**Spec:** `docs/superpowers/specs/2026-12-05-podaj-dalej-concept.md`

## Global Constraints

- Cały tekst UI po polsku; identyfikatory w kodzie po angielsku.
- Mobile-first: projektujemy na 390×844, desktop to rozciągnięty widok mobilny (max-width `28rem` dla treści, mapa na całą szerokość).
- Model Claude: `claude-opus-5-5`, wyłącznie po stronie serwera; klucz w `ANTHROPIC_API_KEY` (nigdy z prefiksem `NEXT_PUBLIC_`). Structured outputs przez `client.messages.parse` + `zodOutputFormat`. Każde wywołanie AI ma timeout 20 s i fallback.
- Supabase: RLS włączone na każdej tabeli; klucz `service_role` tylko w skryptach seed, nigdy w kodzie aplikacji.
- Zdjęcia: JPEG/PNG/WebP, przed wysłaniem skalowane w przeglądarce do max 1600 px dłuższego boku i ≤ 1,5 MB.
- Domyślny promień wyszukiwania: 5 km; domyślna lokalizacja, gdy brak zgody na geolokalizację: centrum Krakowa `50.0614, 19.9366` **[ZAŁ]**.
- Wpływ CO₂ to szacunki z tabeli w `src/lib/impact/co2.ts`; w UI zawsze z dopiskiem „szacunek”.
- Kolejność pracy: działające demo end-to-end (feed + dodawanie + szczegóły) do ok. 8. godziny; AI do 14. h; czat i wpływ do 18. h; reszta czasu na UI/UX i scenariusz demo.
- Commity po każdym zadaniu; `main` zawsze deployowalny (Vercel preview na każdym PR).
- Skille do pracy nad UI: `frontend-design` (Anthropic) i `vercel-labs/agent-skills` (React/Next best practices) – używać przy zadaniach 1, 5, 6 i 11.

## Review Focus

1. **Brak zgody na lokalizację / geolokalizacja niedostępna** – aplikacja nie może się zawiesić ani pokazać pustego ekranu; używa domyślnego punktu i pokazuje baner „Ustaw okolicę”. Test w Zadaniu 5.
2. **Claude API niedostępne, wolne lub zwraca odmowę** – dopasowania pokazują wynik heurystyczny, opis ze zdjęcia zostawia pusty formularz z komunikatem; nic nie rzuca 500 do klienta. Testy w Zadaniach 7 i 8.
3. **Duże zdjęcie z telefonu (np. 8 MB, HEIC)** – JPEG/PNG/WebP jest skalowany przed wysłaniem; HEIC daje czytelny komunikat zamiast cichej porażki. Test w Zadaniu 4.
4. **Dopasowanie do własnego ogłoszenia lub ogłoszenia nieaktywnego** – nigdy nie pokazujemy użytkownikowi jego własnych ani zakończonych ogłoszeń jako dopasowań; nie da się otworzyć czatu z samym sobą. Testy w Zadaniach 8 i 9.
5. **Cudzy użytkownik próbuje edytować/zamknąć ogłoszenie lub czytać cudzy czat** – blokuje to RLS, nie tylko UI. Test w Zadaniu 2.

---

## Struktura plików

```
src/
  app/
    layout.tsx, globals.css, manifest.ts          # shell, motyw, PWA
    (app)/layout.tsx                               # dolna nawigacja (Feed, Mapa, +, Czaty, Profil)
    (app)/page.tsx                                 # feed
    (app)/map/page.tsx                             # mapa
    (app)/listings/new/page.tsx                    # dodawanie (ze zdjęciem + AI)
    (app)/listings/[id]/page.tsx                   # szczegóły + dopasowania + „Napisz”
    (app)/chats/page.tsx, (app)/chats/[id]/page.tsx
    (app)/profile/page.tsx                         # wpływ, punkty, odznaki
    login/page.tsx                                 # magic link + „Wejdź jako gość”
    api/ai/describe/route.ts                       # POST zdjęcie -> ListingDraft
    api/ai/match/[listingId]/route.ts              # GET -> MatchResult[]
  components/                                      # ListingCard, ListingForm, PhotoPicker, MapView, ChatThread, ImpactBadge, BottomNav, ui/* (shadcn)
  lib/
    supabase/{browser.ts,server.ts}
    db/types.ts                                    # generowane typy Supabase
    listings/{schema.ts,queries.ts,actions.ts}
    geo/{location.ts,distance.ts}
    images/resize.ts
    ai/{client.ts,describe.ts,match.ts}
    matching/score.ts                              # heurystyka + fallback
    impact/co2.ts
    gamification/points.ts
supabase/migrations/0001_init.sql, supabase/seed.sql
scripts/seed-photos.ts
e2e/smoke.spec.ts
```

---

### Task 1: Szkielet aplikacji, design system i deploy (≈1,5 h)

**Files:**
- Create: `package.json`, `next.config.ts`, `tsconfig.json`, `vitest.config.ts`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/(app)/layout.tsx`, `src/components/BottomNav.tsx`, `src/components/ui/*` (shadcn: button, card, input, textarea, select, badge, sheet, tabs, avatar, sonner, skeleton), `.env.example`, `README.md`
- Test: `src/components/BottomNav.test.tsx`

**Interfaces:**
- Produces: `<BottomNav />` z linkami `/`, `/map`, `/listings/new`, `/chats`, `/profile`; tokeny kolorów w `globals.css`: `--brand` (zieleń), `--offer`, `--need`, `--surface`; font Inter/Geist przez `next/font`.

- [ ] **Step 1:** `npx create-next-app@latest . --ts --tailwind --app --src-dir --eslint --import-alias "@/*"`, potem `npx shadcn@latest init` i dodanie komponentów z listy. Doinstaluj `vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom`.
- [ ] **Step 2: Napisz test** `BottomNav.test.tsx`: renderuje 5 linków; link do bieżącej ścieżki ma `aria-current="page"`; przycisk „Dodaj” ma etykietę dostępności `"Dodaj ogłoszenie"`.
- [ ] **Step 3:** `npx vitest run src/components/BottomNav.test.tsx` → FAIL (brak komponentu).
- [ ] **Step 4:** Zaimplementuj `BottomNav` (stały dół ekranu, środkowy okrągły przycisk „+”, `safe-area-inset-bottom`). Ustal kierunek wizualny z skillem `frontend-design` (ciepła zieleń + papierowe tło, zaokrąglone karty, wyraźne rozróżnienie kolorem „Oddam” vs „Potrzebuję”). Zapisz decyzje w `globals.css`.
- [ ] **Step 5:** `npx vitest run` → PASS; `npm run build` → sukces.
- [ ] **Step 6:** Podłącz repo do Vercel, ustaw zmienne z `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ANTHROPIC_API_KEY`). Oczekiwane: działający URL preview.
- [ ] **Step 7: Commit** `feat: app shell, design tokens, bottom nav`

### Task 2: Schemat bazy, RLS i dane demo (≈1,5 h)

**Files:**
- Create: `supabase/migrations/0001_init.sql`, `supabase/seed.sql`, `scripts/seed-photos.ts`, `src/lib/db/types.ts`, `src/lib/supabase/browser.ts`, `src/lib/supabase/server.ts`
- Test: `supabase/tests/rls.test.ts` (uruchamiany `npm run test:db` przeciw `supabase start`)

**Interfaces:**
- Produces (SQL):
  - enumy: `listing_kind ('offer','need')`, `listing_type ('item','skill','time')`, `listing_status ('active','reserved','done')`
  - `profiles(id uuid pk → auth.users, display_name text, avatar_url text, points int default 0, created_at)`; trigger tworzący profil po rejestracji
  - `listings(id uuid pk, owner_id → profiles, kind, type, category text, title text (3–80), description text (≤1000), photo_path text null, location geography(Point,4326), area_label text, status default 'active', created_at)`; indeks GIST na `location`
  - `conversations(id, listing_id, owner_id, requester_id, created_at, unique(listing_id, requester_id), check(owner_id <> requester_id))`
  - `messages(id, conversation_id, sender_id, body text (1–2000), created_at)`; tabela w publikacji `supabase_realtime`
  - `handovers(id, listing_id unique, giver_id, receiver_id, co2_kg numeric, hours numeric, completed_at)`
  - `badges(user_id, code text, earned_at, primary key(user_id, code))`
  - RPC `listings_nearby(lat float, lng float, radius_m int default 5000, p_kind listing_kind default null, p_type listing_type default null) returns setof listing_with_distance` (kolumny listings + `distance_m`, tylko `status='active'`, sort po odległości, limit 100)
  - RPC `match_candidates(p_listing_id uuid, radius_m int default 10000) returns setof listing_with_distance` – przeciwny `kind`, `status='active'`, `owner_id <> autor źródła`, limit 20
  - widok `impact_totals(co2_kg, hours, handovers)` (suma dla wszystkich)
  - bucket Storage `listing-photos` (publiczny odczyt, zapis tylko do `auth.uid()/…`)
- Produces (TS): `createBrowserClient(): SupabaseClient<Database>`, `createServerClient(): Promise<SupabaseClient<Database>>`; typy `Database`, `Listing`, `ListingWithDistance`.

- [ ] **Step 1: Napisz testy RLS** (dwóch użytkowników A i B, utworzonych przez admin API):
  - B nie może `update` ogłoszenia A → 0 zmienionych wierszy
  - B nie widzi `messages` rozmowy A z C
  - A nie może utworzyć `conversations` z `requester_id = owner_id` → błąd constraintu
  - anonim (bez sesji) może czytać aktywne `listings`, nie może nic wstawiać
- [ ] **Step 2:** `npm run test:db` → FAIL (brak tabel).
- [ ] **Step 3:** Napisz migrację z powyższymi tabelami, politykami (owner pisze swoje; uczestnicy rozmowy czytają/piszą jej wiadomości; wszyscy czytają aktywne ogłoszenia i profile), RPC i bucketem.
- [ ] **Step 4:** `supabase db reset && npm run test:db` → PASS.
- [ ] **Step 5:** Seed: 12 użytkowników, 40 ogłoszeń w promieniu 3 km od centrum Krakowa (mieszanka 60% oferty / 40% potrzeby, wszystkie 3 typy, wszystkie kategorie z Zadania 3), kilka par celowo pasujących (np. „Potrzebuję fotelika dla dziecka” ↔ „Oddam fotelik 9–18 kg”), 6 zakończonych przekazań, żeby licznik wpływu nie był zerem. `scripts/seed-photos.ts` wgrywa zdjęcia z `supabase/seed-photos/` do bucketu.
- [ ] **Step 6:** `supabase gen types typescript --local > src/lib/db/types.ts`; klienci Supabase w `lib/supabase`.
- [ ] **Step 7: Commit** `feat: database schema, RLS, seed data`

### Task 3: Model ogłoszenia, logowanie i tworzenie ogłoszeń (≈1,5 h)

**Files:**
- Create: `src/lib/listings/schema.ts`, `src/lib/listings/actions.ts`, `src/app/login/page.tsx`, `src/middleware.ts`
- Test: `src/lib/listings/schema.test.ts`

**Interfaces:**
- Consumes: `createServerClient()` (Zadanie 2)
- Produces:
  - `type ListingKind = 'offer' | 'need'`, `type ListingType = 'item' | 'skill' | 'time'` (re-eksport z `db/types.ts`); `type ListingSummary = Pick<Listing, 'id' | 'owner_id' | 'kind' | 'type' | 'category' | 'title' | 'description' | 'created_at'>`; `type ListingWithOwner = Listing & { owner: { display_name: string; avatar_url: string | null } }`
  - `CATEGORIES = ['furniture','electronics','clothing','kids','books','food','tools','home_garden','tutoring','repairs','care','transport','other'] as const`; `type Category`; `CATEGORY_LABELS: Record<Category, string>` (PL); `CATEGORY_ICONS: Record<Category, LucideIcon>`
  - `listingInputSchema` (zod): `{ kind, type, category, title (trim, 3–80), description (trim, 0–1000), photoPath?: string, lat (-90..90), lng (-180..180), areaLabel (1–60) }`; `type ListingInput`
  - Server action `createListing(input: ListingInput): Promise<{ id: string } | { error: string }>`
  - Server action `setListingStatus(id: string, status: 'active' | 'reserved' | 'done'): Promise<void>`
  - Logowanie: magic link e-mail + „Wejdź jako gość” (Supabase anonymous sign-in, by jury mogło testować w 5 sekund). Middleware odświeża sesję; strony `/listings/new`, `/chats*`, `/profile` wymagają sesji.

- [ ] **Step 1: Napisz testy** `schema.test.ts`:
  - poprawny input przechodzi i przycina spacje w `title`
  - `title: "ab"` → błąd z komunikatem `"Tytuł musi mieć co najmniej 3 znaki"`
  - `category: "weapons"` → błąd
  - `lat: 91` → błąd
  - polskie znaki w tytule (`"Oddam żółty fotel"`) przechodzą bez zmian
- [ ] **Step 2:** `npx vitest run src/lib/listings` → FAIL.
- [ ] **Step 3:** Zaimplementuj `schema.ts`, akcje i stronę logowania.
- [ ] **Step 4:** `npx vitest run src/lib/listings` → PASS.
- [ ] **Step 5: Commit** `feat: listing model, auth, create/update actions`

### Task 4: Formularz dodawania ze zdjęciem i lokalizacją (≈1,5 h)

**Files:**
- Create: `src/lib/images/resize.ts`, `src/lib/geo/location.ts`, `src/components/PhotoPicker.tsx`, `src/components/ListingForm.tsx`, `src/app/(app)/listings/new/page.tsx`
- Test: `src/lib/images/resize.test.ts`, `src/lib/geo/location.test.ts`

**Interfaces:**
- Consumes: `listingInputSchema`, `createListing` (Zadanie 3)
- Produces:
  - `resizeImage(file: File, maxSide = 1600, maxBytes = 1_500_000): Promise<Blob>` – rzuca `UnsupportedImageError` dla typów spoza JPEG/PNG/WebP
  - `getUserLocation(timeoutMs = 5000): Promise<{ lat: number; lng: number; source: 'gps' | 'default' }>` – przy odmowie/timeoucie zwraca domyślny punkt z `source: 'default'`
  - `<ListingForm initialDraft?: Partial<ListingInput> onPhotoReady?: (blob: Blob) => void />` – Zadanie 7 podpina tu AI
  - Ścieżka zdjęcia w Storage: `${userId}/${crypto.randomUUID()}.webp`

- [ ] **Step 1: Napisz testy:**
  - `resizeImage` z plikiem `image/heic` → rzuca `UnsupportedImageError` z komunikatem `"Ten format zdjęcia nie jest obsługiwany. Zrób zdjęcie jako JPG."`
  - `resizeImage` z obrazem 4000×3000 (mock canvas) → wynik o dłuższym boku 1600
  - `getUserLocation` gdy `navigator.geolocation.getCurrentPosition` woła error → `{ lat: 50.0614, lng: 19.9366, source: 'default' }`
  - `getUserLocation` gdy brak `navigator.geolocation` → to samo
- [ ] **Step 2:** `npx vitest run src/lib/images src/lib/geo` → FAIL.
- [ ] **Step 3:** Zaimplementuj (canvas → `toBlob('image/webp', 0.85)`, obniżanie jakości do zmieszczenia w `maxBytes`). Formularz: przełącznik „Oddam / Potrzebuję” na górze, wybór typu jako 3 duże kafelki, kategoria jako siatka ikon, zdjęcie z `capture="environment"`.
- [ ] **Step 4:** `npx vitest run src/lib/images src/lib/geo` → PASS; ręcznie: dodanie ogłoszenia z telefonu działa na preview Vercel.
- [ ] **Step 5: Commit** `feat: create listing form with photo and location`

### Task 5: Feed i szczegóły ogłoszenia – pierwszy kamień milowy demo (≈1,5 h)

**Files:**
- Create: `src/lib/geo/distance.ts`, `src/lib/listings/queries.ts`, `src/components/ListingCard.tsx`, `src/components/FeedFilters.tsx`, `src/components/LocationBanner.tsx`, `src/app/(app)/page.tsx`, `src/app/(app)/listings/[id]/page.tsx`
- Test: `src/lib/geo/distance.test.ts`, `src/components/ListingCard.test.tsx`, `src/components/LocationBanner.test.tsx`

**Interfaces:**
- Consumes: RPC `listings_nearby` (Zadanie 2), `getUserLocation` (Zadanie 4)
- Produces:
  - `formatDistance(meters: number): string` – `<1000` → `"350 m"`, inaczej `"1,2 km"` (polski przecinek)
  - `getNearbyListings(params: { lat: number; lng: number; radiusM?: number; kind?: ListingKind; type?: ListingType }): Promise<ListingWithDistance[]>`
  - `getListing(id: string): Promise<ListingWithOwner | null>`
  - `<ListingCard listing: ListingWithDistance />` – zdjęcie, etykieta „Oddam”/„Potrzebuję” w kolorze `--offer`/`--need`, tytuł, odległość, czas („2 godz. temu”)

- [ ] **Step 1: Napisz testy:**
  - `formatDistance(350)` → `"350 m"`; `formatDistance(1234)` → `"1,2 km"`
  - `ListingCard` z `kind: 'need'` ma tekst `"Potrzebuję"`; bez zdjęcia pokazuje ikonę kategorii zamiast `<img>`
  - `LocationBanner` z `source: 'default'` pokazuje `"Ustaw okolicę"`; z `source: 'gps'` nic nie renderuje
- [ ] **Step 2:** `npx vitest run src/lib/geo src/components` → FAIL.
- [ ] **Step 3:** Zaimplementuj. Feed: zakładki „Wszystko / Oddam / Potrzebuję”, chipy typów, skeletony podczas ładowania, pusty stan z CTA „Dodaj pierwsze ogłoszenie”. Szczegóły: duże zdjęcie, autor, odległość, przycisk „Napisz” (podpinany w Zadaniu 9), sekcja „Pasuje do” (podpinana w Zadaniu 8).
- [ ] **Step 4:** Testy → PASS. Ręcznie na preview: seed widoczny, filtry działają, odmowa lokalizacji nadal pokazuje feed.
- [ ] **Step 5: Commit** `feat: nearby feed and listing details` — **🎯 kamień milowy: działające demo end-to-end.**

### Task 6: Mapa okolicy (≈1 h)

**Files:**
- Create: `src/components/MapView.tsx`, `src/app/(app)/map/page.tsx`
- Test: `src/components/MapView.test.tsx`

**Interfaces:**
- Consumes: `getNearbyListings`, `ListingCard`
- Produces: `<MapView listings: ListingWithDistance[] center: {lat,lng} onSelect?: (id: string) => void />` ładowany przez `next/dynamic` z `ssr: false`.

- [ ] **Step 1: Napisz test:** z 3 ogłoszeniami renderuje 3 markery (mock `react-leaflet`), marker oferty ma klasę `marker-offer`, potrzeby `marker-need`; kliknięcie markera woła `onSelect(id)`.
- [ ] **Step 2:** `npx vitest run src/components/MapView.test.tsx` → FAIL.
- [ ] **Step 3:** Zaimplementuj: kafelki OSM z atrybucją, własne markery `divIcon` w kolorach marki, okrąg 5 km, po wybraniu markera dolna karta (`Sheet`) z `ListingCard`, przycisk „Moja lokalizacja”.
- [ ] **Step 4:** Test → PASS; `npm run build` → bez błędu `window is not defined`.
- [ ] **Step 5: Commit** `feat: neighbourhood map`

### Task 7: AI – opis ogłoszenia ze zdjęcia (≈1,5 h)

**Files:**
- Create: `src/lib/ai/client.ts`, `src/lib/ai/describe.ts`, `src/app/api/ai/describe/route.ts`
- Modify: `src/components/ListingForm.tsx` (przycisk „Uzupełnij ze zdjęcia ✨”)
- Test: `src/lib/ai/describe.test.ts`, `src/app/api/ai/describe/route.test.ts`

**Interfaces:**
- Consumes: `CATEGORIES`, `listingInputSchema` (Zadanie 3), `resizeImage` (Zadanie 4)
- Produces:
  - `getAnthropic(): Anthropic` (singleton, `timeout: 20_000`, `maxRetries: 1`), `AI_MODEL = 'claude-opus-5-5'`
  - `listingDraftSchema` (zod): `{ title: string, description: string, category: Category, type: ListingType, suggestedKind: ListingKind }`
  - `describeListingFromPhoto(image: { base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' }): Promise<ListingDraft | null>` – `null` przy błędzie API, timeoucie lub `stop_reason === 'refusal'`
  - `POST /api/ai/describe` (multipart, pole `photo`, wymaga sesji) → `200 { draft: ListingDraft | null }`; `401` bez sesji; `413` gdy plik > 2 MB
- Wywołanie: `client.messages.parse({ model: AI_MODEL, max_tokens: 2000, output_config: { effort: 'low', format: zodOutputFormat(listingDraftSchema) }, messages: [{ role: 'user', content: [ { type: 'image', source: { type: 'base64', ... } }, { type: 'text', text: PROMPT } ] }] })`. Prompt: po polsku, krótki rzeczowy tytuł (≤ 60 znaków), 2–3 zdania opisu ze stanem rzeczy, bez wymyślania marki, której nie widać.

- [ ] **Step 1: Napisz testy** (mock `getAnthropic`):
  - odpowiedź z poprawnym `parsed_output` → zwraca draft z `category` z listy `CATEGORIES`
  - SDK rzuca `APIConnectionTimeoutError` → zwraca `null`
  - `stop_reason: 'refusal'` → zwraca `null`
  - route: bez sesji → `401`; plik 3 MB → `413`; `describeListingFromPhoto` zwraca `null` → `200 { draft: null }`
- [ ] **Step 2:** `npx vitest run src/lib/ai src/app/api/ai/describe` → FAIL.
- [ ] **Step 3:** Zaimplementuj. W formularzu: po wybraniu zdjęcia przycisk z animacją „AI analizuje zdjęcie…”, pola wypełniają się z efektem pisania; przy `draft: null` toast „Nie udało się rozpoznać – uzupełnij ręcznie”.
- [ ] **Step 4:** Testy → PASS; ręcznie: zdjęcie krzesła daje kategorię `furniture`.
- [ ] **Step 5: Commit** `feat: AI listing description from photo`

### Task 8: AI dopasowanie potrzeb do ofert (≈2 h)

**Files:**
- Create: `src/lib/matching/score.ts`, `src/lib/ai/match.ts`, `src/app/api/ai/match/[listingId]/route.ts`, `src/components/MatchList.tsx`
- Modify: `src/app/(app)/listings/[id]/page.tsx` (sekcja „Pasuje do”), `src/app/(app)/listings/new/page.tsx` (po zapisie przekierowanie na szczegóły z dopasowaniami – moment „wow” w demo)
- Test: `src/lib/matching/score.test.ts`, `src/lib/ai/match.test.ts`

**Interfaces:**
- Consumes: RPC `match_candidates` (Zadanie 2), `getAnthropic`, `AI_MODEL` (Zadanie 7)
- Produces:
  - `type MatchResult = { listingId: string; score: number /* 0–100 */; reason: string /* PL, ≤ 120 znaków */; source: 'ai' | 'heuristic' }`
  - `heuristicScore(source: ListingSummary, candidate: ListingSummary & { distanceM: number }, now: Date): number` – 0–100: ta sama kategoria 50 pkt, ten sam typ 10 pkt, odległość `30 * max(0, 1 - distanceM / 10_000)`, świeżość `10 * max(0, 1 - ageDays / 30)`; zaokrąglone do liczby całkowitej
  - `heuristicMatches(source, candidates, now): MatchResult[]` – sort malejąco, top 5, `reason` w formie `"Ta sama kategoria · 1,2 km stąd"`
  - `rankMatchesWithAI(source: ListingSummary, candidates: ListingSummary[]): Promise<MatchResult[] | null>` – jedna prośba z listą kandydatów (id, tytuł, opis, kategoria); structured output `{ matches: { listingId, score, reason }[] }`; odrzuca `listingId` spoza kandydatów; `null` przy błędzie/odmowie
  - `GET /api/ai/match/[listingId]` → `{ matches: MatchResult[] }` – AI, a przy `null` heurystyka; wynik cache’owany w pamięci 10 min per `listingId`
- Fallback heurystyczny jest częścią funkcji, nie „planem B” – demo musi działać bez klucza API.

- [ ] **Step 1: Napisz testy:**
  - `heuristicScore` dla tej samej kategorii i typu, 0 m, dziś → `100`; inna kategoria, ten sam typ, 10 km, 30 dni → `10`
  - `heuristicMatches` zwraca max 5 wyników posortowanych malejąco
  - `rankMatchesWithAI` gdy model zwróci `listingId` spoza kandydatów → ten wpis jest odrzucony
  - `rankMatchesWithAI` przy błędzie SDK → `null`
  - route: kandydaci nie zawierają własnych ogłoszeń autora ani `status='done'` (dane z seeda, test integracyjny w `npm run test:db`)
- [ ] **Step 2:** `npx vitest run src/lib/matching src/lib/ai/match.test.ts` → FAIL.
- [ ] **Step 3:** Zaimplementuj. `MatchList`: karty z paskiem dopasowania (%) i uzasadnieniem, etykieta „✨ AI” przy `source: 'ai'`, skeleton podczas ładowania.
- [ ] **Step 4:** Testy → PASS; ręcznie: „Potrzebuję fotelika” z seeda pokazuje „Oddam fotelik 9–18 kg” na 1. miejscu.
- [ ] **Step 5: Commit** `feat: AI need-offer matching with heuristic fallback`

### Task 9: Czat w czasie rzeczywistym (≈2 h)

**Files:**
- Create: `src/lib/chat/actions.ts`, `src/lib/chat/useMessages.ts`, `src/components/ChatThread.tsx`, `src/app/(app)/chats/page.tsx`, `src/app/(app)/chats/[id]/page.tsx`
- Modify: `src/app/(app)/listings/[id]/page.tsx` (przycisk „Napisz”)
- Test: `src/lib/chat/actions.test.ts`, `src/lib/chat/useMessages.test.ts`

**Interfaces:**
- Consumes: tabele `conversations`, `messages` (Zadanie 2)
- Produces:
  - `openConversation(listingId: string): Promise<{ id: string } | { error: 'own_listing' | 'not_found' }>` – zwraca istniejącą rozmowę (unique) albo tworzy nową
  - `sendMessage(conversationId: string, body: string): Promise<void>` – `body` przycięte, 1–2000 znaków
  - `useMessages(conversationId: string): { messages: Message[]; send: (body: string) => Promise<void>; status: 'connecting' | 'live' | 'offline' }` – początkowe pobranie + subskrypcja `postgres_changes` INSERT; optymistyczne dodanie wysłanej wiadomości, deduplikacja po `id`
  - Szybkie odpowiedzi (chipy): „Czy nadal aktualne?”, „Mogę odebrać dziś”, „Gdzie odbiór?”

- [ ] **Step 1: Napisz testy:**
  - `openConversation` na własnym ogłoszeniu → `{ error: 'own_listing' }`
  - dwukrotne `openConversation` tego samego ogłoszenia → ten sam `id`
  - `sendMessage` z `"   "` → rzuca `"Wiadomość nie może być pusta"`
  - `useMessages`: zdarzenie realtime z `id` już obecnym (optymistycznym) nie dubluje wiadomości
- [ ] **Step 2:** `npx vitest run src/lib/chat` → FAIL.
- [ ] **Step 3:** Zaimplementuj. Lista czatów z miniaturą ogłoszenia i ostatnią wiadomością; wątek z dymkami, auto-scroll, wskaźnik `status`.
- [ ] **Step 4:** Testy → PASS; ręcznie: dwa okna (gość + drugi gość) widzą wiadomości w < 1 s.
- [ ] **Step 5: Commit** `feat: realtime chat`

### Task 10: Przekazanie, licznik wpływu i grywalizacja (≈1,5 h)

**Files:**
- Create: `src/lib/impact/co2.ts`, `src/lib/gamification/points.ts`, `src/lib/handovers/actions.ts`, `src/components/ImpactCounter.tsx`, `src/components/BadgeList.tsx`, `src/app/(app)/profile/page.tsx`
- Modify: `src/app/(app)/chats/[id]/page.tsx` (przycisk autora „Przekazane ✓”), `src/app/(app)/page.tsx` (licznik okolicy nad feedem)
- Test: `src/lib/impact/co2.test.ts`, `src/lib/gamification/points.test.ts`

**Interfaces:**
- Consumes: `handovers`, `badges`, `impact_totals` (Zadanie 2)
- Produces:
  - `CO2_KG_PER_ITEM: Record<Category, number>` **[ZAŁ – szacunki do weryfikacji]**: furniture 30, electronics 25, clothing 6, kids 5, books 1, food 2.5, tools 10, home_garden 8, transport 3, other 5, tutoring/repairs/care 0
  - `impactFor(listing: { type: ListingType; category: Category }, hours?: number): { co2Kg: number; hours: number }` – `item` → `co2Kg` z tabeli, `hours: 0`; `skill`/`time` → `co2Kg: 0` (wyjątek: `repairs` → 15), `hours` z argumentu (domyślnie 1)
  - `POINTS = { give: 10, receive: 5 }`; `BADGES = { first_share: 1 przekazanie, good_neighbour: 5 przekazań, eco_hero: ≥ 100 kg CO₂ }`
  - `newBadges(stats: { handovers: number; co2Kg: number }, owned: string[]): string[]`
  - `completeHandover(conversationId: string, hours?: number): Promise<void>` – tylko autor ogłoszenia; w jednej transakcji (RPC `complete_handover`): wpis `handovers`, `listings.status='done'`, punkty obu stron, nowe odznaki
  - `<ImpactCounter co2Kg hours handovers />` – animowane liczniki, „≈ X przejechanych km samochodem” (1 km ≈ 0,12 kg CO₂)

- [ ] **Step 1: Napisz testy:**
  - `impactFor({type:'item', category:'furniture'})` → `{ co2Kg: 30, hours: 0 }`
  - `impactFor({type:'skill', category:'tutoring'}, 2)` → `{ co2Kg: 0, hours: 2 }`
  - `newBadges({handovers: 1, co2Kg: 30}, [])` → `['first_share']`; `newBadges({handovers: 5, co2Kg: 120}, ['first_share'])` → `['good_neighbour','eco_hero']`
  - drugie `completeHandover` na tej samej rozmowie → błąd (unique `listing_id`), punkty nie są doliczane dwa razy
- [ ] **Step 2:** `npx vitest run src/lib/impact src/lib/gamification` → FAIL.
- [ ] **Step 3:** Zaimplementuj (dodaj RPC `complete_handover` w `supabase/migrations/0002_handover.sql`). Po przekazaniu: ekran sukcesu z konfetti i „Właśnie zaoszczędziliście ~30 kg CO₂”.
- [ ] **Step 4:** Testy → PASS.
- [ ] **Step 5: Commit** `feat: handover, impact counter, points and badges`

### Task 11: PWA i dopracowanie UI/UX (≈3–4 h, cały pozostały czas)

**Files:**
- Create: `src/app/manifest.ts`, `public/icons/*`, `public/sw.js`, `src/components/Onboarding.tsx`
- Modify: komponenty z zadań 4–10
- Test: `e2e/smoke.spec.ts`

**Interfaces:**
- Produces: manifest (`name: "Podaj Dalej"`, `display: "standalone"`, `theme_color` = `--brand`, ikony 192/512 + maskable), service worker cache’ujący shell aplikacji, 3-ekranowy onboarding przy pierwszym wejściu (`localStorage['onboarded']`).

- [ ] **Step 1: Napisz test e2e** `smoke.spec.ts` (Playwright, viewport 390×844, geolokalizacja odmówiona): wejście jako gość → feed pokazuje ≥ 1 kartę i baner „Ustaw okolicę” → dodanie ogłoszenia „Potrzebuję fotelika” → strona szczegółów pokazuje sekcję „Pasuje do” z ≥ 1 wynikiem → „Napisz” otwiera czat i wysłana wiadomość pojawia się w wątku.
- [ ] **Step 2:** `npx playwright test --trace off` → FAIL (brak onboardingu/elementów).
- [ ] **Step 3:** Dopracowanie z skillem `frontend-design` i regułami z `vercel-labs/agent-skills`: onboarding, przejścia między widokami (View Transitions), mikro-animacje przycisków, puste stany z ilustracjami, stany błędów, kontrast WCAG AA, focus ring, `aria-label` na ikonach, Lighthouse PWA/A11y ≥ 90.
- [ ] **Step 4:** `npx playwright test --trace off` → PASS; Lighthouse na preview: Performance ≥ 80, Accessibility ≥ 90, PWA installable.
- [ ] **Step 5: Commit** `feat: PWA, onboarding and UX polish`

### Task 12: Scenariusz demo i materiały do oceny (≈1 h)

**Files:**
- Create: `docs/demo-script.md`, `docs/business.md`
- Modify: `README.md`

- [ ] **Step 1:** `docs/demo-script.md` – 3-minutowa ścieżka pod kryteria: problem (temat) → zdjęcie + AI opis (innowacja) → natychmiastowe dopasowanie (główna funkcja) → czat na żywo (technologia) → przekazanie + licznik CO₂ i odznaka (UI/UX, emocja) → model biznesowy.
- [ ] **Step 2:** `docs/business.md` – model przychodów **[ZAŁ]**: B2G (gminy/spółdzielnie – panel statystyk odpadów i CO₂ dla ESG), B2B (sklepy/firmy oddające nadwyżki, wyróżnione ogłoszenia), partnerzy lokalni (punkty odbioru); kroki rozwoju: weryfikacja sąsiedzka, punkty odbioru, organizacje pozarządowe, wymiana czasu (banki czasu).
- [ ] **Step 3:** Przejście scenariusza na produkcyjnym URL-u z telefonu, `npx playwright test --trace off` → PASS.
- [ ] **Step 4: Commit** `docs: demo script and business model`

---

## Mapa zmian przy innych decyzjach

| Jeśli zespół zdecyduje… | Zmień |
|---|---|
| Mapbox zamiast Leaflet | tylko Zadanie 6 (`MapView`) + zmienna `NEXT_PUBLIC_MAPBOX_TOKEN` |
| Inne miasto startowe | stała w `src/lib/geo/location.ts` + seed (Zadanie 2) |
| Hackathon 48 h | zostaw kolejność; dodaj po Zadaniu 10: powiadomienia push, weryfikację profilu, wyszukiwanie tekstowe |
| Tańszy model AI | `AI_MODEL` w `src/lib/ai/client.ts` |

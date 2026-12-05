# Podaj Dalej – tablica usług: plan implementacji

> **Dla agentów wykonawczych:** WYMAGANY SUB-SKILL: użyj superpowers:subagent-driven-development (zalecane) albo superpowers:executing-plans, aby realizować plan zadanie po zadaniu. Kroki mają składnię checkboxów (`- [ ]`) do śledzenia postępu.

**Goal:** Responsywna tablica ogłoszeń, na której ludzie wystawiają oferty usług i potrzeby, szukają ich z filtrami, głosują łapkami (co ustala kolejność) i przejmują zlecenia, które wtedy znikają z tablicy.

**Architecture:** Katalog publiczny `public/` serwuje statyczne strony HTML/CSS/JS oraz front controller `public/api/index.php`. API to autorski, mały router PHP: kontrolery → serwisy (logika głosów, przejęć, budowania zapytań wyszukiwania) → repozytoria PDO (MySQL). Frontend to moduły ES bez bundlera: czyste funkcje (filtry ↔ URL, formatowanie, stan głosu) oddzielone od kodu DOM, komunikacja wyłącznie przez `fetch` z JSON API.

**Tech Stack:** PHP 8.2+ (PDO, sesje), MySQL 8, Composer (PSR-4 autoload, PHPUnit 11), HTML5 + CSS (custom properties, grid/flex, container queries) + JavaScript ES2022 (moduły, bez frameworka i bundlera), `node --test` do testów czystych modułów JS, Playwright do testu e2e, Docker Compose (php:8.3-apache + mysql:8.4) do lokalnego uruchomienia.

**Spec:** `docs/superpowers/specs/2026-12-05-tablica-uslug.md`

## Global Constraints

- Frontend: HTML, CSS, JavaScript; w pełni responsywny, mobile-first (projekt na 390 px, punkty przełamania 640 px i 1024 px).
- Backend: autorskie API w PHP, bez frameworka. Baza: MySQL 8, `utf8mb4` / `utf8mb4_polish_ci`.
- Cały tekst UI po polsku; identyfikatory w kodzie, tabelach i JSON po angielsku (`snake_case` w SQL i JSON, `camelCase` w PHP i JS).
- Każde zapytanie SQL przez prepared statements PDO (`PDO::ATTR_EMULATE_PREPARES = false`); kolumny do `ORDER BY` tylko z białej listy.
- Każdy tekst użytkownika wstawiany do DOM przez `textContent` (nigdy `innerHTML` z danymi).
- API: tylko JSON; żądania zmieniające stan wymagają sesji i nagłówka `X-CSRF-Token`; błędy w formacie `{"error": {"code": "snake_case", "message": "tekst PL", "fields": {}}}` z właściwym kodem HTTP (400, 401, 403, 404, 405, 409, 422, 429).
- Hasła: `password_hash(PASSWORD_DEFAULT)`; sesja: `HttpOnly`, `SameSite=Lax`, `Secure` poza localhostem, `session_regenerate_id(true)` po zalogowaniu.
- Paginacja: `per_page` domyślnie 20, max 50.
- Kolejność pracy: działająca tablica z danymi demo przed głosowaniem i przejmowaniem; dopracowanie UI/UX na końcu, ale z realnym czasem (30 pkt za UI/UX).

## Review Focus

1. **Dwie osoby przejmują to samo ogłoszenie naraz** – wygrywa dokładnie jedna, druga dostaje `409` i komunikat „Ktoś już przejął to ogłoszenie”. Testy w Zadaniach 8 i 9.
2. **Szybkie wielokrotne klikanie łapki / równoległe głosy** – liczniki `upvotes`/`downvotes` zawsze równe liczbie wierszy w `votes`; przycisk zablokowany do odpowiedzi. Testy w Zadaniach 7 i 9.
3. **Złośliwe lub błędne parametry wyszukiwania** (`sort=password`, `price_min=abc`, `price_min > price_max`, `per_page=10000`, `q` z `%` i `'`) – nigdy błąd 500 ani wstrzyknięcie SQL; nieznane wartości → `422`, limity przycięte. Test w Zadaniu 3.
4. **Polskie znaki i HTML w treściach** (`<script>`, „Źdźbło”) – zapis i wyszukiwanie działają, w przeglądarce tekst wyświetla się dosłownie. Testy w Zadaniach 3, 6 i 10.
5. **Brak zgody na geolokalizację / brak miasta przy sortowaniu „Najbliżej”** – tablica dalej działa: sortowanie wraca do „Popularne” i UI to mówi. Testy w Zadaniach 3 i 10.

---

## Struktura plików

```
composer.json, phpunit.xml, docker-compose.yml, .env.example, package.json (devDependencies: @playwright/test)
database/
  migrations/001_schema.sql, 002_login_attempts.sql
  seed/categories.sql, seed/cities.sql, seed/demo.sql
  migrate.php                          # migracje + seed na wskazanej bazie
src/                                   # namespace App\
  Http/Router.php, Request.php, JsonResponse.php, ApiException.php
  Support/Db.php, Validator.php, Geo.php
  Auth/AuthService.php, Csrf.php, SessionGuard.php
  Listings/ListingRepository.php, ListingFilters.php, ListingQueryBuilder.php, ListingService.php
  Votes/VoteService.php
  Takeovers/TakeoverService.php
  Controllers/AuthController.php, CategoryController.php, CityController.php, ListingController.php,
              VoteController.php, TakeoverController.php, MeController.php
public/
  index.html (tablica), listing.html (szczegóły), new.html (dodaj/edytuj), login.html, register.html, me.html (moje)
  api/index.php, api/.htaccess          # front controller + rewrite
  assets/css/tokens.css, base.css, layout.css, components.css
  assets/js/lib/api.js, filters.js, format.js, voteState.js, dom.js
  assets/js/components/listingCard.js, filterPanel.js, voteButtons.js, toast.js, header.js
  assets/js/pages/board.js, listing.js, form.js, auth.js, me.js
tests/
  php/Unit/*, php/Integration/*         # PHPUnit; integracyjne na bazie `podaj_test`
  js/*.test.mjs                         # node --test
  e2e/smoke.spec.mjs                    # Playwright
```

---

## Etap 1 – Fundament i tablica

### Task 1: Środowisko, schemat MySQL i dane demo

**Files:**
- Create: `docker-compose.yml`, `.env.example`, `composer.json`, `phpunit.xml`, `database/migrations/001_schema.sql`, `database/seed/*.sql`, `database/migrate.php`, `src/Support/Db.php`
- Test: `tests/php/Integration/SchemaTest.php`

**Interfaces:**
- Produces:
  - `Db::connection(): PDO` – singleton z `.env` (`DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`), `ERRMODE_EXCEPTION`, `FETCH_ASSOC`, bez emulacji prepare, `SET time_zone = '+00:00'`
  - `php database/migrate.php --fresh [--seed] [--db=podaj_test]`
  - Tabele (InnoDB, `utf8mb4_polish_ci`):
    - `users(id INT UNSIGNED PK AI, email VARCHAR(190) UNIQUE, password_hash VARCHAR(255), display_name VARCHAR(60), city_id SMALLINT UNSIGNED NULL FK, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`
    - `categories(id SMALLINT UNSIGNED PK AI, slug VARCHAR(40) UNIQUE, name VARCHAR(60), icon VARCHAR(40), sort_order SMALLINT)` – seed 12: sprzątanie, naprawy, ogród, korepetycje, IT i komputery, opieka nad dziećmi, opieka nad zwierzętami, transport i przeprowadzki, gotowanie, zakupy i sprawunki, uroda, inne
    - `cities(id SMALLINT UNSIGNED PK AI, name VARCHAR(80), voivodeship VARCHAR(40), lat DECIMAL(9,6), lng DECIMAL(9,6))` – seed ~50 największych miast Polski
    - `listings(id INT UNSIGNED PK AI, user_id FK, type ENUM('offer','need'), category_id FK, title VARCHAR(100), description TEXT, price_type ENUM('free','exchange','fixed','negotiable'), price_amount DECIMAL(10,2) NULL, city_id FK, lat DECIMAL(9,6), lng DECIMAL(9,6), available_from DATE NULL, available_to DATE NULL, status ENUM('active','taken','closed') DEFAULT 'active', upvotes INT UNSIGNED DEFAULT 0, downvotes INT UNSIGNED DEFAULT 0, score INT AS (CAST(upvotes AS SIGNED) - CAST(downvotes AS SIGNED)) STORED, created_at DATETIME, updated_at DATETIME ON UPDATE CURRENT_TIMESTAMP)`
      - indeksy: `(status, score, created_at)`, `(status, created_at)`, `(status, category_id)`, `(status, lat, lng)`, `FULLTEXT(title, description)`
      - CHECK: `price_type <> 'fixed' OR price_amount IS NOT NULL`; `available_to IS NULL OR available_from IS NULL OR available_to >= available_from`
    - `votes(user_id FK, listing_id FK ON DELETE CASCADE, value TINYINT NOT NULL CHECK (value IN (-1, 1)), created_at, updated_at, PRIMARY KEY (user_id, listing_id))`
    - `takeovers(id INT UNSIGNED PK AI, listing_id FK UNIQUE, user_id FK, message VARCHAR(500) NULL, created_at)`
  - `lat`/`lng` ogłoszenia kopiowane z `cities` przy zapisie (denormalizacja pod szybki filtr odległości).
  - Seed demo: 10 użytkowników (hasło `demo1234`), 60 ogłoszeń w 6 miastach, wszystkie kategorie, 60/40 oferty/potrzeby, rozrzucone głosy (część ujemnych), 5 przejętych, jedno ogłoszenie ze słowem „Źdźbło” w tytule.

- [ ] **Step 1: Napisz test** `SchemaTest` (po `migrate.php --fresh --seed --db=podaj_test`): istnieje 6 tabel; `INSERT` do `votes` z `value = 2` rzuca `PDOException`; listing `fixed` bez kwoty rzuca `PDOException`; dla `upvotes=5, downvotes=7` kolumna `score` = `-2`; drugi wiersz `takeovers` z tym samym `listing_id` rzuca `PDOException`.
- [ ] **Step 2:** `docker compose up -d && vendor/bin/phpunit tests/php/Integration/SchemaTest.php` → FAIL (brak tabel).
- [ ] **Step 3:** Napisz migrację, seedy, `migrate.php`, `Db`.
- [ ] **Step 4:** `vendor/bin/phpunit tests/php/Integration/SchemaTest.php` → PASS.
- [ ] **Step 5: Commit** `feat: docker env, MySQL schema and demo seed`

### Task 2: Rdzeń API – router, odpowiedzi, walidacja, słowniki

**Files:**
- Create: `public/api/index.php`, `public/api/.htaccess`, `src/Http/*`, `src/Support/Validator.php`, `src/Controllers/CategoryController.php`, `src/Controllers/CityController.php`
- Test: `tests/php/Unit/RouterTest.php`, `tests/php/Unit/ValidatorTest.php`

**Interfaces:**
- Produces:
  - `Router::add(string $method, string $pattern, callable $handler): void` – parametry `{id}` dopasowują tylko cyfry; `Router::dispatch(Request $r): JsonResponse`
  - `Request`: `method()`, `path()`, `query(string $k): ?string`, `allQuery(): array`, `json(): array` (niepoprawny JSON → `ApiException(400, 'invalid_json')`), `header(string $k): ?string`
  - `JsonResponse::ok(mixed $data, int $status = 200)`, `JsonResponse::error(string $code, string $message, int $status, array $fields = [])`, `send(): void`
  - `ApiException(int $status, string $code, string $message, array $fields = [])` – front controller łapie ją oraz każdy inny `Throwable` (ten → `500 internal_error`, szczegóły tylko w `error_log`)
  - `Validator` (zbiera błędy, `assertValid()` rzuca `422 validation_failed` z `fields`): `string($field, $v, int $min, int $max)` (trim), `int(...)`, `decimal(...)`, `enum($field, $v, array $allowed)`, `date($field, $v)` (`Y-m-d`, realna data)
  - `GET /api/categories` → `[{id, slug, name, icon}]`; `GET /api/cities` → `[{id, name, voivodeship, lat, lng}]`
  - Nieznana trasa → `404 not_found`; zła metoda → `405 method_not_allowed`

- [ ] **Step 1: Napisz testy:** `/api/listings/12` daje `id = 12`; `/api/listings/abc` → 404; `POST` na trasę tylko `GET` → 405; `string('title', '  ab ', 3, 100)` daje błąd pola `title` = `"Minimum 3 znaki"`; `enum('sort', 'x', ['a','b'])` → błąd; `date('from', '2026-02-30')` → błąd.
- [ ] **Step 2:** `vendor/bin/phpunit tests/php/Unit` → FAIL.
- [ ] **Step 3:** Zaimplementuj; `.htaccess` przekierowuje `/api/*` do `index.php`.
- [ ] **Step 4:** `vendor/bin/phpunit tests/php/Unit` → PASS; `curl localhost:8080/api/categories` → 12 kategorii.
- [ ] **Step 5: Commit** `feat: API router, JSON responses, validation, dictionaries`

### Task 3: Wyszukiwanie i filtrowanie ogłoszeń (API)

**Files:**
- Create: `src/Listings/ListingFilters.php`, `src/Listings/ListingQueryBuilder.php`, `src/Listings/ListingRepository.php`, `src/Support/Geo.php`, `src/Controllers/ListingController.php` (akcje `index`, `show`)
- Test: `tests/php/Unit/ListingFiltersTest.php`, `tests/php/Unit/ListingQueryBuilderTest.php`, `tests/php/Unit/GeoTest.php`, `tests/php/Integration/ListingSearchTest.php`

**Interfaces:**
- Produces:
  - `ListingFilters::fromQuery(array $query): ListingFilters` (klasa readonly; waliduje, rzuca `ApiException 422`). Parametry → pola:
    `q` → `?string q` (≤100) · `type` → `?string type` (`offer`|`need`) · `category=1,4` → `int[] categoryIds` · `city_id` → `?int cityId` · `lat`, `lng` → `?float` · `radius_km` → `?int radiusKm` (1–200) · `price_type=free,exchange` → `string[] priceTypes` · `price_min`, `price_max` → `?float` (0–100000) · `available_from`, `available_to` → `?string` (`Y-m-d`) · `sort` → `string sort` (`popular`|`newest`|`distance`|`price_asc`|`price_desc`, domyślnie `popular`) · `page` → `int` (≥1) · `per_page` → `int perPage` (przycięte do 1–50) · wyliczane `bool sortFallback`
    - `priceMin > priceMax` → `422`; `radius_km` bez punktu odniesienia (`city_id` lub `lat`+`lng`) → `422`; `sort=distance` bez punktu → `sort = 'popular'`, `sortFallback = true`
  - `ListingQueryBuilder::build(ListingFilters $f, ?int $viewerId): array{sql: string, params: array, countSql: string, countParams: array}` – zawsze `status = 'active'`; dołącza `my_vote` przez `LEFT JOIN votes v ON v.listing_id = l.id AND v.user_id = :viewer`. Reguły:
    - `q` ≥ 3 znaki: `MATCH(title, description) AGAINST (:q IN BOOLEAN MODE)`, gdzie każde słowo dostaje `*`, a znaki operatorów `+-<>()~*"@` są usuwane; `q` < 3 znaki: `title LIKE :qLike` z escapowaniem `%`, `_`, `\`
    - odległość: punkt = `lat/lng` z parametrów albo z `cities`; `Geo::boundingBox` w `WHERE` (używa indeksu) + `distance_km` Haversine w `SELECT` + `HAVING distance_km <= :radius`
    - cena: `priceMin`/`priceMax` porównywane z `COALESCE(price_amount, 0)`, więc `free` i `exchange` liczą się jako 0 zł; `priceTypes` ogranicza `price_type IN (...)`
    - czas (nakładanie przedziałów): `(available_from IS NULL OR available_from <= :to) AND (available_to IS NULL OR available_to >= :from)`
    - sortowanie (biała lista): `popular` → `score DESC, created_at DESC, id DESC`; `newest` → `created_at DESC, id DESC`; `distance` → `distance_km ASC, score DESC`; `price_asc` → `COALESCE(price_amount, 0) ASC, score DESC`; `price_desc` → `COALESCE(price_amount, 0) DESC, score DESC`
  - `Geo::boundingBox(float $lat, float $lng, float $km): array{minLat: float, maxLat: float, minLng: float, maxLng: float}`; `Geo::haversineKm(float $lat1, float $lng1, float $lat2, float $lng2): float`
  - `ListingRepository::search(ListingFilters $f, ?int $viewerId): array{items: array, total: int}`; `findById(int $id, ?int $viewerId): ?array` (z kategorią, miastem, autorem, `status`, `my_vote`, `is_mine`)
  - `GET /api/listings?…` → `{items: [{id, type, title, description_excerpt (≤160 znaków), category: {id, name, icon}, city: {id, name}, price_type, price_amount, available_from, available_to, upvotes, downvotes, score, my_vote (-1|0|1), distance_km (tylko gdy jest punkt), created_at, author: {id, display_name}}], total, page, per_page, sort_applied}`
  - `GET /api/listings/{id}` → pełne ogłoszenie; nieaktywne widzi tylko autor i przejmujący, inni → `404`

- [ ] **Step 1: Napisz testy jednostkowe:**
  - `fromQuery(['sort' => 'password'])` → `422` z polem `sort`
  - `fromQuery(['price_min' => 'abc'])` → `422`; `['price_min' => '50', 'price_max' => '10']` → `422`
  - `fromQuery(['per_page' => '10000'])->perPage === 50`
  - `fromQuery(['sort' => 'distance'])` → `sort === 'popular'`, `sortFallback === true`
  - `build()` dla `q = "100% 'test"`: `sql` nie zawiera `'test` ani `100%`; wartości są tylko w `params`
  - `Geo::haversineKm(50.0614, 19.9366, 52.2297, 21.0122)` (Kraków–Warszawa) ≈ `252` (±2)
- [ ] **Step 2: Napisz testy integracyjne** (seed): domyślne zapytanie zwraca tylko `active`, posortowane po `score` malejąco; `type=need` → tylko potrzeby; `city_id=<Kraków>&radius_km=20` nie zwraca ogłoszeń z Warszawy; `q=źdźbło` znajduje ogłoszenie demo; `available_from=2026-12-10&available_to=2026-12-12` pomija ogłoszenie dostępne do 2026-12-09; `price_max=0` zwraca tylko `free` i `exchange`.
- [ ] **Step 3:** `vendor/bin/phpunit --filter 'ListingFilters|ListingQueryBuilder|Geo|ListingSearch'` → FAIL.
- [ ] **Step 4:** Zaimplementuj.
- [ ] **Step 5:** Ten sam filtr → PASS.
- [ ] **Step 6: Commit** `feat: listing search with location, price, category and date filters`

### Task 4: Tablica ogłoszeń i wyszukiwarka (frontend) – 🎯 pierwszy kamień milowy demo

**Files:**
- Create: `public/index.html`, `public/listing.html`, `public/assets/css/*`, `public/assets/js/lib/api.js`, `lib/filters.js`, `lib/format.js`, `lib/dom.js`, `components/listingCard.js`, `components/filterPanel.js`, `components/header.js`, `components/toast.js`, `pages/board.js`, `pages/listing.js`
- Test: `tests/js/filters.test.mjs`, `tests/js/format.test.mjs`

**Interfaces:**
- Consumes: `GET /api/listings`, `GET /api/listings/{id}`, `GET /api/categories`, `GET /api/cities` (Zadania 2–3)
- Produces:
  - `api.js`: `apiGet(path: string, params?: object): Promise<any>`, `apiSend(method: 'POST'|'PUT'|'PATCH'|'DELETE', path: string, body?: object): Promise<any>` – dołącza `X-CSRF-Token` z `sessionStorage['csrf']`, `credentials: 'same-origin'`; błąd API rzuca `ApiError { status, code, message, fields }`
  - `filters.js` (czyste funkcje): `DEFAULT_FILTERS`, `filtersFromSearch(search: string): Filters`, `filtersToSearch(f: Filters): string` (pomija wartości domyślne, kolejność parametrów stała), `activeFilterCount(f: Filters): number`, `toApiParams(f: Filters): object`
  - `format.js`: `formatPrice({price_type, price_amount}): string` → `"Za darmo"`, `"Wymiana"`, `"120 zł"`, `"Do negocjacji"` albo `"ok. 80 zł · do negocjacji"`; `formatDistance(km: number): string` → `"800 m"` / `"12,4 km"`; `formatRelative(iso: string, now: Date): string` → `"2 godz. temu"`; `formatDateRange(from: ?string, to: ?string): string` → `"12–14 gru"`, `"od 12 gru"`, `""`
  - `dom.js`: `h(tag: string, attrs?: object, ...children: (Node|string)[]): HTMLElement` – tekst wyłącznie przez `textContent`/`setAttribute`
  - `listingCard(item, { onVote, onTake }): HTMLElement` – etykieta „Oferuję”/„Szukam” w kolorze `--offer`/`--need`, tytuł, kategoria z ikoną, miasto + odległość, cena, dostępność, slot na `voteButtons` (Zadanie 9)
  - Strona tablicy: zakładki „Wszystko / Oferty / Potrzeby”, pole szukaj (debounce 300 ms), przycisk „Filtry (n)” (mobile: dolny arkusz; ≥1024 px: stały panel boczny), wybór sortowania, chipy aktywnych filtrów z „×”, nieskończone przewijanie (`IntersectionObserver`), skeletony, pusty stan „Nic nie znaleziono – zmień filtry albo dodaj ogłoszenie”, komunikat przy `sort_applied ≠ sort`. Stan filtrów zawsze w URL (`history.replaceState`).

- [ ] **Step 1: Napisz testy JS:**
  - `filtersToSearch(filtersFromSearch('?type=need&category=1,4&sort=newest'))` → `'?type=need&category=1,4&sort=newest'`
  - `filtersToSearch(DEFAULT_FILTERS)` → `''`
  - `activeFilterCount({...DEFAULT_FILTERS, type: 'need', priceMax: 50})` → `2`
  - `formatPrice({price_type: 'fixed', price_amount: '120.00'})` → `'120 zł'`; `formatPrice({price_type: 'free', price_amount: null})` → `'Za darmo'`
  - `formatDistance(12.43)` → `'12,4 km'`; `formatDistance(0.8)` → `'800 m'`
- [ ] **Step 2:** `node --test tests/js` → FAIL.
- [ ] **Step 3:** Zaimplementuj. `tokens.css`: kolory (marka, `--offer`, `--need`, powierzchnie), skala odstępów 4/8/12/16/24/32, promienie, cienie, typografia z `clamp()`, tryb ciemny przez `prefers-color-scheme`; obszary dotyku min. 44 px. Kierunek wizualny ustal ze skillem `frontend-design`.
- [ ] **Step 4:** `node --test tests/js` → PASS; ręcznie na 390 px i 1280 px: seed widoczny, filtry działają, link z filtrami w nowej karcie daje te same wyniki.
- [ ] **Step 5: Commit** `feat: listings board with search and filters` — **🎯 działające demo przeglądania.**

## Etap 2 – Konta i ogłoszenia

### Task 5: Rejestracja, logowanie, CSRF

**Files:**
- Create: `database/migrations/002_login_attempts.sql`, `src/Auth/AuthService.php`, `src/Auth/Csrf.php`, `src/Auth/SessionGuard.php`, `src/Controllers/AuthController.php`, `public/login.html`, `public/register.html`, `public/assets/js/pages/auth.js`
- Modify: `public/api/index.php` (start sesji, weryfikacja CSRF), `components/header.js` (stan zalogowania)
- Test: `tests/php/Integration/AuthTest.php`

**Interfaces:**
- Produces:
  - `POST /api/auth/register {email, password (≥8), display_name (2–60), city_id?}` → `201 {user: {id, email, display_name, city_id}, csrf_token}`; zajęty e-mail → `409 email_taken`
  - `POST /api/auth/login {email, password}` → `200 {user, csrf_token}`; złe dane → `401 invalid_credentials` (ten sam komunikat dla złego e-maila i hasła); po 5 nieudanych próbach dla pary e-mail+IP w 15 min → `429 too_many_attempts` (tabela `login_attempts(email, ip, attempted_at)`)
  - `POST /api/auth/logout` → `204`; `GET /api/auth/me` → `{user, csrf_token}` albo `401`
  - `SessionGuard::currentUserId(): ?int`, `SessionGuard::requireUser(): int` (→ `401 unauthenticated`)
  - `Csrf::token(): string`, `Csrf::verify(Request $r): void` – dla POST/PUT/PATCH/DELETE poza `auth/login` i `auth/register`; brak/zły token → `403 csrf_failed`
  - Frontend: po zalogowaniu `csrf_token` do `sessionStorage['csrf']`; `login.html?next=…` wraca na poprzednią stronę

- [ ] **Step 1: Napisz testy:** rejestracja → `201`, w bazie `password_hash` ≠ hasło; ten sam e-mail inną wielkością liter → `409`; logowanie złym hasłem → `401`; 6. nieudana próba → `429`; `POST /api/listings` z sesją bez `X-CSRF-Token` → `403`.
- [ ] **Step 2:** `vendor/bin/phpunit --filter AuthTest` → FAIL.
- [ ] **Step 3:** Zaimplementuj (e-mail normalizowany do małych liter).
- [ ] **Step 4:** Test → PASS; ręcznie: rejestracja i logowanie, nagłówek pokazuje nazwę użytkownika.
- [ ] **Step 5: Commit** `feat: registration, login, sessions and CSRF`

### Task 6: Dodawanie, edycja i zamykanie ogłoszeń

**Files:**
- Create: `src/Listings/ListingService.php`, `public/new.html`, `public/assets/js/pages/form.js`
- Modify: `src/Controllers/ListingController.php` (akcje `store`, `update`, `close`)
- Test: `tests/php/Integration/ListingWriteTest.php`

**Interfaces:**
- Consumes: `SessionGuard::requireUser()`, `Validator`, `ListingRepository::findById`
- Produces:
  - `POST /api/listings {type, category_id, title (5–100), description (20–2000), price_type, price_amount? (0–100000), city_id, available_from?, available_to?}` → `201 {id}`; `fixed` bez kwoty → `422` (pole `price_amount`); `available_to < available_from` → `422`; dla `free`/`exchange` kwota zapisywana jako `NULL`
  - `PATCH /api/listings/{id}` (te same pola, częściowo) – tylko autor (`403 forbidden`), tylko `active` (`409 not_active`)
  - `DELETE /api/listings/{id}` → status `closed`, tylko autor
  - Formularz: przełącznik „Oferuję / Szukam”, kategorie jako siatka ikon, cena jako segmenty (Za darmo / Wymiana / Kwota / Do negocjacji) z polem kwoty tylko gdy potrzebne, miasto z listy z podpowiadaniem, daty opcjonalne, licznik znaków, błędy z `fields` przy polach. Ten sam formularz do edycji (`new.html?id=…`).

- [ ] **Step 1: Napisz testy:** poprawne ogłoszenie → `201` i widoczne w `GET /api/listings`; `fixed` bez kwoty → `422`; `PATCH` cudzego → `403`; `PATCH` przejętego → `409`; `DELETE` → znika z tablicy; tytuł `<script>alert(1)</script>` zapisany i zwrócony dosłownie.
- [ ] **Step 2:** `vendor/bin/phpunit --filter ListingWriteTest` → FAIL.
- [ ] **Step 3:** Zaimplementuj.
- [ ] **Step 4:** Test → PASS; ręcznie: dodanie ogłoszenia z telefonu.
- [ ] **Step 5: Commit** `feat: create, edit and close listings`

## Etap 3 – Głosowanie i przejmowanie

### Task 7: Głosowanie łapkami (API)

**Files:**
- Create: `src/Votes/VoteService.php`, `src/Controllers/VoteController.php`
- Test: `tests/php/Unit/VoteTransitionTest.php`, `tests/php/Integration/VoteTest.php`

**Interfaces:**
- Produces:
  - `VoteService::transition(int $current, int $requested): array{new: int, upDelta: int, downDelta: int}` – czysta funkcja, wartości ∈ {-1, 0, 1}. `PUT` z `value` równym bieżącemu głosowi cofa głos (przełącznik):

    | current → requested | new | upDelta | downDelta |
    |---|---|---|---|
    | 0 → 1 | 1 | +1 | 0 |
    | 0 → -1 | -1 | 0 | +1 |
    | 1 → 1 | 0 | -1 | 0 |
    | -1 → -1 | 0 | 0 | -1 |
    | 1 → -1 | -1 | -1 | +1 |
    | -1 → 1 | 1 | +1 | -1 |
    | 1 → 0 | 0 | -1 | 0 |
    | -1 → 0 | 0 | 0 | -1 |
    | 0 → 0 | 0 | 0 | 0 |
  - `VoteService::vote(int $userId, int $listingId, int $requested): array{upvotes: int, downvotes: int, score: int, my_vote: int}` – jedna transakcja: `SELECT user_id, status FROM listings WHERE id = ? FOR UPDATE` (blokada wiersza serializuje równoległe głosy na to ogłoszenie) → odczyt bieżącego głosu → `transition` → `INSERT … ON DUPLICATE KEY UPDATE` albo `DELETE` w `votes` → `UPDATE listings SET upvotes = upvotes + ?, downvotes = downvotes + ?`
  - `PUT /api/listings/{id}/vote {value: -1|0|1}` → `200 {upvotes, downvotes, score, my_vote}`; własne → `403 own_listing`; nieaktywne → `409 not_active`; nie istnieje → `404`; bez logowania → `401`

- [ ] **Step 1: Napisz testy:** wszystkie 9 wierszy tabeli (data provider); integracyjnie: sekwencja 1, 1, -1 daje `my_vote = -1`, `upvotes = 0`, `downvotes = 1`; 20 użytkowników głosuje przez 20 osobnych połączeń PDO z przeplecionymi transakcjami → `upvotes` = liczba wierszy `votes` z `value = 1`; głos na własne → `403`.
- [ ] **Step 2:** `vendor/bin/phpunit --filter 'VoteTransition|VoteTest'` → FAIL.
- [ ] **Step 3:** Zaimplementuj.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5: Commit** `feat: thumbs up/down voting with ranking score`

### Task 8: Przejmowanie zleceń (API) i „Moje”

**Files:**
- Create: `src/Takeovers/TakeoverService.php`, `src/Controllers/TakeoverController.php`, `src/Controllers/MeController.php`
- Test: `tests/php/Integration/TakeoverTest.php`

**Interfaces:**
- Produces:
  - `TakeoverService::take(int $userId, int $listingId, ?string $message): array{takeover_id: int, listing_id: int}` – transakcja: `UPDATE listings SET status = 'taken' WHERE id = ? AND status = 'active' AND user_id <> ?`; gdy `rowCount() === 0`, `SELECT` rozstrzyga: brak → `404`, własne → `403 own_listing`, nieaktywne → `409 already_taken`; potem `INSERT INTO takeovers`
  - `POST /api/listings/{id}/take {message? (≤500)}` → `201 {takeover_id, listing_id}`
  - `GET /api/me/listings?status=active|taken|closed` → moje ogłoszenia; dla `taken` dodatkowo `taken_by {display_name, email}`, `message`, `taken_at`
  - `GET /api/me/takeovers` → przejęte przeze mnie, z `author {display_name, email}`

- [ ] **Step 1: Napisz testy:** przejęcie → `201`, ogłoszenie znika z `GET /api/listings`; drugie przejęcie → `409 already_taken`; własne → `403`; dwa połączenia PDO wykonujące `take` w przeplecionych transakcjach → dokładnie jedno udane, w `takeovers` jeden wiersz; autor widzi e-mail przejmującego w `/api/me/listings?status=taken`; osoba trzecia → `404` na `GET /api/listings/{id}` przejętego.
- [ ] **Step 2:** `vendor/bin/phpunit --filter TakeoverTest` → FAIL.
- [ ] **Step 3:** Zaimplementuj.
- [ ] **Step 4:** Test → PASS.
- [ ] **Step 5: Commit** `feat: taking over listings and my activity endpoints`

### Task 9: Głosowanie i przejmowanie w interfejsie

**Files:**
- Create: `public/assets/js/lib/voteState.js`, `components/voteButtons.js`, `public/me.html`, `public/assets/js/pages/me.js`
- Modify: `components/listingCard.js`, `pages/listing.js`, `pages/board.js`
- Test: `tests/js/voteState.test.mjs`

**Interfaces:**
- Consumes: `PUT /api/listings/{id}/vote`, `POST /api/listings/{id}/take`, `/api/me/*` (Zadania 7–8)
- Produces:
  - `voteState.js`: `applyVote(state: {upvotes, downvotes, my_vote}, clicked: -1|1): {upvotes, downvotes, my_vote}` – ta sama tabela co `VoteService::transition` (kliknięcie aktywnej łapki = cofnięcie); używane do optymistycznej aktualizacji, przy błędzie API przywracany jest poprzedni stan i toast
  - `reorderAfterVote(items: Item[], changed: Item, sort: string): Item[]` – przy `popular` przestawia kartę wg `score DESC, created_at DESC`; przy innych sortowaniach zwraca `items` bez zmian. Zmiana pozycji animowana techniką FLIP.
  - `voteButtons(item, { onChange }): HTMLElement` – dwa przyciski z `aria-pressed` i licznikami, `disabled` do czasu odpowiedzi; niezalogowany → `login.html?next=…`; na własnym ogłoszeniu przyciski nieaktywne z podpowiedzią
  - Przejęcie: etykieta zależna od typu (oferta → „Przejmuję”, potrzeba → „Pomogę”), arkusz potwierdzenia z opcjonalną wiadomością; sukces → karta znika z animacją + toast „Przejęte! Kontakt do autora znajdziesz w zakładce Moje”; `409` → toast „Ktoś już przejął to ogłoszenie” i usunięcie karty
  - `me.html`: zakładki „Moje ogłoszenia” (aktywne / przejęte / zamknięte – z edycją i zamykaniem) oraz „Przejęte przeze mnie” z danymi kontaktowymi

- [ ] **Step 1: Napisz testy JS:**
  - `applyVote({upvotes: 3, downvotes: 1, my_vote: 0}, 1)` → `{upvotes: 4, downvotes: 1, my_vote: 1}`
  - `applyVote({upvotes: 4, downvotes: 1, my_vote: 1}, 1)` → `{upvotes: 3, downvotes: 1, my_vote: 0}`
  - `applyVote({upvotes: 3, downvotes: 1, my_vote: 1}, -1)` → `{upvotes: 2, downvotes: 2, my_vote: -1}`
  - `reorderAfterVote` przy `popular` przesuwa kartę ze `score` 5 nad kartę ze `score` 4; przy `newest` kolejność bez zmian
- [ ] **Step 2:** `node --test tests/js` → FAIL.
- [ ] **Step 3:** Zaimplementuj.
- [ ] **Step 4:** `node --test tests/js` → PASS; ręcznie: dwie przeglądarki, przejęcie w jednej, kliknięcie „Przejmuję” w drugiej → toast o zajętym ogłoszeniu.
- [ ] **Step 5: Commit** `feat: voting and takeover UI, my activity page`

## Etap 4 – Jakość i prezentacja

### Task 10: Dopracowanie UI/UX, dostępność i test e2e

**Files:**
- Modify: `public/assets/css/*`, komponenty i strony
- Create: `tests/e2e/smoke.spec.mjs`, `playwright.config.mjs`, `public/manifest.webmanifest`, `public/assets/icons/*`

**Interfaces:**
- Produces: spójny wygląd na 390 / 768 / 1280 px; manifest (instalowalna strona; bez service workera **[ZAŁ]**); stany ładowania (skeletony), pusty i błąd sieci z „Spróbuj ponownie”; widoczny focus, kontrast WCAG AA, `aria-live` dla toastów i liczby wyników; `prefers-reduced-motion` wyłącza animacje.

- [ ] **Step 1: Napisz test e2e** (Playwright, viewport 390×844, geolokalizacja odmówiona): tablica pokazuje ≥ 1 kartę → sort „Najbliżej” bez miasta pokazuje komunikat i stosuje „Popularne” → rejestracja użytkownika A → dodanie ogłoszenia z tytułem `<b>Źdźbło</b> test` (wyświetla się dosłownie, bez pogrubienia) → wylogowanie, rejestracja B → łapka w górę zwiększa licznik → „Przejmuję” → karta znika z tablicy → A w „Moje → przejęte” widzi B.
- [ ] **Step 2:** `npx playwright test --trace off` → FAIL.
- [ ] **Step 3:** Dopracowanie wizualne i brakujących stanów (skill `frontend-design`).
- [ ] **Step 4:** `npx playwright test --trace off` → PASS; Lighthouse na tablicy: Accessibility ≥ 90, Performance ≥ 85.
- [ ] **Step 5: Commit** `feat: UX polish, accessibility and e2e smoke test`

### Task 11: Wdrożenie i materiały do oceny

**Files:**
- Create: `docs/deploy.md`, `docs/demo-script.md`, `docs/business.md`
- Modify: `README.md`

- [ ] **Step 1:** `docs/deploy.md` – hosting PHP + MySQL (docroot = `public/`, `.env` poza docroot, `migrate.php --fresh --seed` tylko na instancji demo); checklista: HTTPS, `display_errors=0`, ciasteczka `Secure`.
- [ ] **Step 2:** `docs/demo-script.md` – 3 minuty pod kryteria: temat (nie marnuj umiejętności i czasu – podaj dalej) → wyszukiwarka z filtrami → łapki zmieniają kolejność na żywo → przejęcie i zniknięcie z tablicy → widok mobilny.
- [ ] **Step 3:** `docs/business.md` **[ZAŁ]** – model: wyróżnione ogłoszenia, abonament dla małych firm usługowych, partnerstwa z gminami i bankami czasu; rozwój: oceny po wykonaniu zlecenia, czat, powiadomienia, aplikacja mobilna na tym samym API.
- [ ] **Step 4:** Wdrożenie, przejście scenariusza na produkcyjnym URL-u z telefonu, `BASE_URL=<prod> npx playwright test --trace off` → PASS.
- [ ] **Step 5: Commit** `docs: deployment, demo script and business model`

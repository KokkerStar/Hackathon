# Swapcoiny (SC) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace PLN with the Swapcoin (SC) virtual currency: wallet with ledger, welcome bonus, listing and completion rewards, paid completion of orders, referrals, weekly quests, and a profile page.

**Architecture:** New `App\Wallet` (ledger + balance), `App\Rewards` (listing/referral hooks), `App\Quests` and `App\Profile` modules in the existing frameworkless PHP API; one new migration per schema step; new `profile.html` page plus edits to header, register, "Moje", listing form/filters on the frontend.

**Tech Stack:** PHP 8.3 (no framework), MySQL 8 (≥ 8.0.16, CHECK constraints enforced), vanilla ES modules, PHPUnit, `node --test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-swapcoiny.md` (rulings U1–U7 are binding).

## Global Constraints

- Currency name „Swapcoiny”, abbreviation „SC”. Rate 1 PLN = 13 SC, rounded to whole numbers. Amounts are integers everywhere (DB, API, UI).
- `free` and `exchange` listings never move SC between users.
- Welcome bonus 100 SC; listing reward 5 SC (max 3 per calendar day); completion bonus 10 SC; referral bonus 50 SC (max 10 per referrer per calendar month); quests: weekly_listing 20, weekly_completion 30, weekly_votes 10 (target 3), profile_complete 15 (once).
- Every balance change = one `sc_transactions` row inside the same DB transaction as the business change; `users.sc_balance` ≥ 0; sum of a user's transactions = their balance.
- API conventions: handlers `(Request $r, array $params): JsonResponse`; success = bare JSON; error = `{"error":{"code","message","fields"}}` via `ApiException`; validation via `App\Support\Validator`; writes need session + `X-CSRF-Token` + `Content-Type: application/json`.
- Frontend: build DOM only with `h()` from `lib/dom.js`, never `innerHTML`; mobile-first; respect `prefers-reduced-motion`; all UI copy in Polish; Lighthouse Accessibility must stay 100 (labels, contrast, focus, landmarks).
- Number display: `pl-PL` grouping with a non-breaking space, e.g. `1 300 SC`; signed history amounts `+100 SC` / `−520 SC` (U+2212 minus).
- Test fixtures clean up by deleting users; every new FK to `users` must cascade (`ON DELETE CASCADE`, `referred_by` → `ON DELETE SET NULL`).
- Do not commit `.superpowers/` or `.env`. Tests: `php database/migrate.php --fresh --seed --db=swapit_test && vendor/bin/phpunit`, `npm run test:js`, `npm run test:e2e`.

## Review Focus

1. Double spending under concurrency: two completes of the same order, or completing while balance changes. Expect exactly one payment; balance never negative. → Task 3 test `test_concurrent_complete_pays_once`.
2. Re-claiming a quest (double click / two tabs). Expect one reward per user/quest/period. → Task 5 test `test_claim_twice_rewards_once`.
3. Referral abuse: self-referral impossible (code belongs to another account), unknown code rejected with a field error, reward paid only once per referred user. → Task 4 tests.
4. Existing data on non-fresh databases: migration must convert prices and keep `free`/`exchange` NULL. → Task 2 test `test_migration_converts_existing_prices`.
5. Logged-out pages must not break: header without session shows no balance; profile page redirects to login like `me.html`. → Task 6 E2E/JS coverage.

---

### Task 1: Wallet foundation (schema, ledger, welcome bonus)

**Files:**
- Create: `database/migrations/003_swapcoins.sql`, `src/Wallet/WalletService.php`, `tests/php/Integration/WalletTest.php`
- Modify: `src/Auth/AuthService.php` (register + publicUser), `tests/php/Integration/SchemaTest.php`, `tests/php/Integration/AuthTest.php`

**Interfaces:**
- Produces: tables/columns below; `WalletService::__construct(PDO $pdo)`; `credit(int $userId, int $amount, string $kind, string $description, ?int $listingId = null): array` and `debit(...)` with the same signature (both require an open transaction, lock the user row with `SELECT … FOR UPDATE`, return `['id','amount','balance_after','kind','description','listing_id','created_at']`; `debit` throws `ApiException(402, 'insufficient_funds', 'Masz za mało Swapcoinów.')`); `balance(int $userId): int`; `history(int $userId, int $limit = 30): array` (newest first, same row shape). Constants `WalletService::SIGNUP_BONUS = 100`. Transaction kinds (ENUM): `signup_bonus, listing_reward, referral_bonus, quest_reward, order_payment, order_earning, completion_bonus`.
- User payload (`register`, `login`, `findUser`, `/api/auth/me`) gains `sc_balance: int`.

- [ ] **Step 1: Failing tests.** `SchemaTest`: `test_swapcoin_schema` asserts columns `users.sc_balance` (default 0), `users.referral_code` (nullable, unique), `users.referred_by`, `users.referral_rewarded_at`, `users.bio`, `takeovers.completed_at`, tables `sc_transactions` and `quest_claims`; inserting a user with `sc_balance = -1` fails (CHECK). `WalletTest`: `test_register_grants_welcome_bonus` (register → body `user.sc_balance === 100`, one `signup_bonus` row with description `Bonus powitalny za założenie konta`, `balance_after = 100`); `test_me_returns_balance`; `test_debit_more_than_balance_throws_402_and_changes_nothing`; `test_ledger_sum_equals_balance` (after credit 5 + debit 3 ⇒ balance 102, sum 102); `test_history_newest_first_and_limited`.
- [ ] **Step 2:** Run `vendor/bin/phpunit --filter 'SchemaTest|WalletTest'` – FAIL.
- [ ] **Step 3: Migration `003_swapcoins.sql`.** `users`: `sc_balance INT UNSIGNED NOT NULL DEFAULT 0` (UNSIGNED + strict mode rejects negatives), `referral_code VARCHAR(12) NULL UNIQUE`, `referred_by INT UNSIGNED NULL` FK → users ON DELETE SET NULL, `referral_rewarded_at DATETIME NULL`, `bio VARCHAR(300) NULL`. `takeovers.completed_at DATETIME NULL`. `sc_transactions (id PK, user_id FK CASCADE, amount INT NOT NULL CHECK (amount <> 0), balance_after INT UNSIGNED NOT NULL, kind ENUM(...), description VARCHAR(200) NOT NULL, listing_id INT UNSIGNED NULL FK → listings ON DELETE SET NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX (user_id, id))`. `quest_claims (user_id FK CASCADE, quest_key VARCHAR(40), period_key VARCHAR(10), reward INT UNSIGNED NOT NULL, created_at …, PRIMARY KEY (user_id, quest_key, period_key))`. Tables utf8mb4_polish_ci InnoDB like 001.
- [ ] **Step 4: `WalletService`** as in Interfaces; `register` wraps the INSERT and `credit(SIGNUP_BONUS, 'signup_bonus', 'Bonus powitalny za założenie konta')` in one transaction; `publicUser` adds `sc_balance`.
- [ ] **Step 5:** Run full `vendor/bin/phpunit` – PASS (existing 134 + new).
- [ ] **Step 6: Commit** `feat(wallet): portfel Swapcoinów, księga transakcji i bonus powitalny`.

### Task 2: Prices in Swapcoins (backend, frontend, seed)

**Files:**
- Create: `database/migrations/004_prices_sc.sql`, `tests/php/Integration/PriceMigrationTest.php`
- Modify: `src/Listings/ListingService.php`, `src/Listings/ListingFilters.php`, `src/Listings/ListingRepository.php`, `src/Takeovers/MyActivityRepository.php`, `database/seed/demo.sql` (every `price_amount` × 13, rounded, written as integers), `public/assets/js/lib/format.js`, `public/assets/js/lib/listingForm.js`, `public/assets/js/pages/form.js`, `public/assets/js/components/filterPanel.js`, existing PHP/JS tests that assert PLN values.

**Interfaces:**
- Produces: `price_amount` is `int|null` in every API payload; `price_min`/`price_max` filters are integers 0–1 300 000; JS `formatSc(n: number): string` exported from `lib/format.js` (`formatSc(1300) === '1 300 SC'`, `formatSc(5) === '5 SC'`), `formatPrice` uses it (`fixed` 520 ⇒ `520 SC`; negotiable with amount ⇒ `ok. 520 SC · do negocjacji`). `LIMITS.amountMax = 1300000` in `listingForm.js`.

- [ ] **Step 1: Failing tests.** `PriceMigrationTest::test_migration_converts_existing_prices`: on a scratch DB `swapit_test_mig` run migrations 001–003, insert listings with 40.00, 12.50 (fixed), NULL (exchange), NULL (negotiable), then run 004 ⇒ 520, 163, NULL, NULL and column type `int unsigned`. ListingWrite tests: `price_amount: 520` round-trips as int `520`; `"12.5"` ⇒ 422 field `price_amount`; `1300001` ⇒ 422. ListingSearch: `price_min=500&price_max=600` returns the 520 SC demo listing. JS `format.test.mjs`: `formatSc` cases above and `formatPrice` cases updated to SC; `listingForm.test.mjs`: non-integer amount and > 1 300 000 rejected with message `Kwota od 0 do 1 300 000 SC (liczba całkowita)`.
- [ ] **Step 2:** Run them – FAIL.
- [ ] **Step 3:** Migration 004: `UPDATE listings SET price_amount = ROUND(price_amount * 13) WHERE price_amount IS NOT NULL;` then `ALTER TABLE listings MODIFY price_amount INT UNSIGNED NULL;`. Backend validation uses `Validator::int` 0..1 300 000; filters use `int`; repositories cast to `(int)`. Update `demo.sql` amounts (e.g. 40.00 → 520, 200.00 → 2600, 30.00 → 390).
- [ ] **Step 4:** Frontend: labels „Kwota (SC)”, „Kwota orientacyjna (SC, opcjonalnie)”, filter „Od (SC)” / „Do (SC)”, `inputmode="numeric"`, step 1, max 1 300 000; sort labels unchanged.
- [ ] **Step 5:** Run full PHPUnit + `npm run test:js` + `npm run test:e2e` – PASS (update e2e price assertions if any).
- [ ] **Step 6: Commit** `feat(sc): ceny w Swapcoinach (1 PLN = 13 SC)`.

### Task 3: Listing reward and paid completion of orders

**Files:**
- Create: `src/Rewards/RewardService.php`, `src/Takeovers/CompletionService.php`, `tests/php/Integration/CompletionTest.php`, `tests/php/Integration/fixtures/complete_worker.php`, `tests/php/Integration/ListingRewardTest.php`
- Modify: `src/Listings/ListingService.php` (create), `src/Takeovers/TakeoverService.php`, `src/Controllers/TakeoverController.php`, `src/Http/routes.php`, `src/Takeovers/MyActivityRepository.php`

**Interfaces:**
- Consumes: `WalletService` (Task 1).
- Produces: `RewardService::__construct(PDO $pdo, WalletService $wallet)`; `onListingCreated(int $userId, int $listingId, string $title): void` (called inside the create transaction; constants `LISTING_REWARD = 5`, `LISTING_REWARD_DAILY_CAP = 3`; description `Za wystawienie ogłoszenia „{title}”`). Task 4 extends this method.
- `CompletionService::complete(int $userId, int $listingId): array` returning `['listing_id','amount','payer_id','provider_id','balance']` (balance = caller's new balance). Rules from spec U2/U3: payer = taker for `offer`, author for `need`; only the payer may complete (403 `not_payer`), listing must be taken and not completed (409 `not_completable`), 404 for unknown. Atomic guard: `UPDATE takeovers SET completed_at = NOW() WHERE listing_id = ? AND completed_at IS NULL`. Payer `order_payment` −amount `Opłata za „{title}”`; provider `order_earning` +amount `Zapłata za realizację „{title}”`; provider `completion_bonus` +10 `Bonus za zrealizowanie zlecenia „{title}”`. Constant `COMPLETION_BONUS = 10`. Unpriced ⇒ only the bonus.
- Route `POST /api/listings/{id}/complete` → 200 `{listing_id, amount, balance}`.
- `TakeoverService::take`: priced offer and taker balance < amount ⇒ 402 `insufficient_funds` (`Masz za mało Swapcoinów, by skorzystać z tej oferty.`), listing stays active.
- `MyActivityRepository` items gain `completed_at: ?string` and `can_complete: bool` (viewer is payer, status taken, not completed); `listings()` taken items also expose `can_complete`.

- [ ] **Step 1: Failing tests.** `ListingRewardTest`: `test_creating_listing_rewards_5_sc`; `test_fourth_listing_same_day_not_rewarded`. `CompletionTest`: `test_taker_completes_priced_offer_transfers_amount_and_bonus` (offer 520, taker topped up via direct `sc_balance`/ledger insert helper ⇒ taker −520, author +520 +10); `test_author_completes_priced_need`; `test_free_listing_completion_pays_bonus_only`; `test_non_payer_gets_403`; `test_second_complete_gets_409`; `test_payer_without_funds_gets_402_and_nothing_changes`; `test_take_priced_offer_without_funds_402`; `test_concurrent_complete_pays_once` (two `complete_worker.php` processes, pattern of existing `takeover_worker.php`); `test_me_takeovers_exposes_can_complete`.
- [ ] **Step 2:** Run – FAIL.
- [ ] **Step 3:** Implement; ListingService::create wraps insert + reward in a transaction.
- [ ] **Step 4:** Full PHPUnit – PASS.
- [ ] **Step 5: Commit** `feat(sc): nagroda za ogłoszenie i płatna realizacja zleceń`.

### Task 4: Referrals

**Files:**
- Create: `src/Rewards/ReferralService.php`, `src/Controllers/WalletController.php`, `tests/php/Integration/ReferralTest.php`
- Modify: `src/Auth/AuthService.php`, `src/Rewards/RewardService.php`, `src/Http/routes.php`

**Interfaces:**
- Consumes: `WalletService`, `RewardService::onListingCreated`.
- Produces: `ReferralService::codeFor(int $userId): string` (lazily assigns an 8-char code from alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, retry on duplicate); `findReferrer(string $code): ?int` (case-insensitive, trimmed). Register accepts optional `referral_code`; unknown ⇒ 422 field `referral_code` `Nieznany kod polecający`. On the referred user's first listing (`referral_rewarded_at IS NULL` and `referred_by` set): referrer +50 `referral_bonus` `Polecenie: {display_name} dołącza do Swap it`, set `referral_rewarded_at`, skip (but still mark) when the referrer already has 10 rewarded referrals this calendar month. Constant `REFERRAL_BONUS = 50`, `REFERRAL_MONTHLY_CAP = 10`.
- `GET /api/me/wallet` → `{balance, referral: {code, link_path: "/register.html?ref=CODE", invited, rewarded}, transactions: [...last 30]}`.

- [ ] **Step 1: Failing tests** `ReferralTest`: `test_wallet_exposes_stable_referral_code`; `test_register_with_unknown_code_422`; `test_register_with_code_links_referrer_without_paying`; `test_first_listing_pays_referrer_once` (second listing pays nothing more); `test_code_is_case_insensitive`; `test_monthly_cap` (seed 10 `referral_bonus` rows this month ⇒ 11th not paid); `test_wallet_requires_login_401`.
- [ ] **Step 2:** Run – FAIL. **Step 3:** Implement. **Step 4:** Full PHPUnit – PASS.
- [ ] **Step 5: Commit** `feat(sc): system poleceń i endpoint portfela`.

### Task 5: Profile and weekly quests

**Files:**
- Create: `src/Quests/QuestService.php`, `src/Profile/ProfileService.php`, `src/Controllers/ProfileController.php`, `src/Controllers/QuestController.php`, `tests/php/Integration/QuestTest.php`, `tests/php/Integration/ProfileTest.php`
- Modify: `src/Http/routes.php`

**Interfaces:**
- Consumes: `WalletService`.
- Produces: `GET /api/me/profile` → `{display_name, email, city_id, bio, referral_code, created_at}`; `PATCH /api/me/profile` `{display_name (2–60), city_id (nullable, must exist), bio (nullable, ≤ 300)}` → same shape. `QuestService::DEFINITIONS` (keys, titles, targets, rewards exactly as spec U5; titles: `Wystaw 1 nowe ogłoszenie`, `Zrealizuj 1 zlecenie`, `Oceń 3 ogłoszenia`, `Uzupełnij profil`); `list(int $userId): array`; `claim(int $userId, string $key): array`. Period key for weekly = MySQL `DATE_FORMAT` of ISO week as `YYYY-Www` (use `YEARWEEK(NOW(), 3)`), for once = `once`. Progress: listings created this ISO week; takeovers where user is provider with `completed_at` this week; votes created this week; profile = city_id set AND `CHAR_LENGTH(TRIM(bio)) >= 20` (0/1). `GET /api/me/quests` → `{period: {key, starts_on, ends_on}, items: [{key, title, description, target, progress (capped at target), reward, period: 'weekly'|'once', claimed, claimable}]}`. `POST /api/me/quests/{key}/claim` → `{balance, transaction}`; 404 `unknown_quest`, 409 `quest_incomplete`, 409 `quest_claimed`. Claim inserts `quest_claims` (PK guards double claim) + `quest_reward` credit `Zadanie: {title}` in one transaction.

- [ ] **Step 1: Failing tests** `ProfileTest`: get/patch round trip, validation 422s, unknown city 422, 401 without login. `QuestTest`: `test_new_user_sees_four_quests_with_zero_progress`; `test_listing_completes_weekly_listing_and_claim_pays_20`; `test_claim_incomplete_409`; `test_claim_twice_rewards_once` (second call 409, single row); `test_profile_quest_once`; `test_votes_progress_caps_at_target`; `test_unknown_quest_404`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** Full PHPUnit – PASS.
- [ ] **Step 5: Commit** `feat(sc): profil i zadania tygodniowe`.

### Task 6: Frontend – header balance and profile page

**Files:**
- Create: `public/profile.html`, `public/assets/js/pages/profile.js`, `public/assets/js/lib/wallet.js`, `tests/js/wallet.test.mjs`
- Modify: `public/assets/js/components/header.js`, `public/assets/js/components/icons.js` (coin icon), `public/assets/css/components.css`, `public/assets/css/layout.css`

**Interfaces:**
- Consumes: `/api/auth/me` `sc_balance`, `/api/me/wallet`, `/api/me/quests`, `/api/me/profile`.
- Produces pure helpers in `lib/wallet.js`: `formatScSigned(amount)` (`+100 SC`, `−520 SC`), `questPercent(progress, target)` (0–100 int), `referralLink(origin, code)`; header balance chip `a.balance-chip[href="profile.html"]` with visible `125 SC` and `aria-label="Saldo: 125 Swapcoinów – przejdź do profilu"` (Polish plural via `pluralPl`); `window` event `swapit:balance` `{detail: {balance}}` dispatched after any action that changes balance, the chip listens and updates.
- Profile page sections (in order, each a `<section aria-labelledby>`): „Portfel” (big balance + short explainer of SC and 1 PLN = 13 SC), „Zadania tygodniowe” (cards with `<progress>`/`role=progressbar` label, reward, button „Odbierz 20 SC” enabled only when claimable, „Odebrano” state, week range), „Poleć znajomym” (code, button „Kopiuj kod”, button „Kopiuj link”, live region „Skopiowano”, fallback select-text when Clipboard API unavailable), „Historia transakcji” (list, signed amounts coloured with sufficient contrast plus +/− sign, date via existing formatters, empty state), „Twój profil” (form: display name, city select, bio textarea with counter, save). Requires auth like `me.html` (`data-requires-auth`).

- [ ] **Step 1: Failing JS tests** for the three helpers.
- [ ] **Step 2:** FAIL. **Step 3:** Implement page, header chip, styles consistent with existing tokens. **Step 4:** `npm run test:js` PASS; manual run in Playwright at 390×844 and 1280×800 with screenshots in the report; no console errors.
- [ ] **Step 5: Commit** `feat(ui): saldo w nagłówku i strona profilu z portfelem, zadaniami i poleceniami`.

### Task 7: Frontend – referral at registration, completion in „Moje”, payment info

**Files:**
- Modify: `public/register.html`, `public/assets/js/pages/auth.js`, `public/assets/js/pages/me.js`, `public/assets/js/components/takeSheet.js`, `public/assets/js/pages/listing.js`, CSS files, `tests/js/auth.test.mjs` (or new `tests/js/payment.test.mjs`)

**Interfaces:**
- Consumes: register `referral_code`, `POST /api/listings/{id}/complete`, `can_complete`/`completed_at`, `swapit:balance` event, 402 `insufficient_funds`.
- Produces: pure helper `paymentSummary(listing, viewerRole)` in `lib/wallet.js` returning Polish copy: offer taker ⇒ `Zapłacisz 520 SC po potwierdzeniu realizacji.`; need taker ⇒ `Otrzymasz 520 SC + 10 SC bonusu po realizacji.`; unpriced ⇒ `Za realizację wykonawca dostaje 10 SC bonusu.`
- Register: optional field „Kod polecający (opcjonalnie)” prefilled from `?ref=`, server field error shown inline. Welcome toast after registration „Na start dostajesz 100 SC”.
- Take sheet shows `paymentSummary`; 402 shows a friendly error with link to profile.
- „Moje”: button „Potwierdź realizację” (confirm sheet with amount, focus management like takeSheet) for `can_complete`; badge „Zrealizowane” when `completed_at`; balance event after success.

- [ ] **Step 1: Failing JS tests** for `paymentSummary` and register prefill parsing (`referralFromSearch('?ref=ab12')` ⇒ `AB12`).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** `npm run test:js` + manual Playwright check; screenshots in report.
- [ ] **Step 5: Commit** `feat(ui): kod polecający, potwierdzanie realizacji i informacja o płatności`.

### Task 8: Demo data, E2E and docs

**Files:**
- Create: `tests/e2e/swapcoins.spec.mjs`
- Modify: `database/seed/demo.sql` (ledger), `tests/php/Integration/SchemaTest.php`, `README.md`, `docs/demo-script.md`, `docs/business.md`

**Interfaces:** Consumes everything above.

- [ ] **Step 1: Failing tests.** `SchemaTest::test_demo_ledger_is_consistent`: after seeding, every user has `sc_balance = SUM(amount)` and each has a `signup_bonus` row; at least one demo user has `order_payment`/`order_earning`/`quest_reward`/`referral_bonus` rows; each demo user has a referral code; Anna Kowalska's balance is between 150 and 400 SC. E2E `swapcoins.spec.mjs`: (a) Anna copies her referral link from Profil, new user registers via that link ⇒ header shows `100 SC`, adds a listing ⇒ `105 SC`, claims „Wystaw 1 nowe ogłoszenie” ⇒ `125 SC`, history lists the three entries; (b) priced offer flow: taker takes, confirms realizację in „Moje”, both balances change by the price and author receives +10 bonus.
- [ ] **Step 2:** FAIL. **Step 3:** Seed: signup bonus for all 10 users, listing rewards, a couple of completed takeovers with payments, one claimed quest, one referral; balances consistent. Docs: SC section in README, demo script steps (profil, zadania, polecenie, realizacja), business model note (SC as engagement loop; future: SC purchase packs, premium promotion of listings for SC).
- [ ] **Step 4:** Full PHPUnit + JS + E2E – PASS.
- [ ] **Step 5: Commit** `feat(sc): dane demo, testy e2e i dokumentacja Swapcoinów`.

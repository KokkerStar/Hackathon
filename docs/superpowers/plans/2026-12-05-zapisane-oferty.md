# Zapisane oferty – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Logged-in users can save listings (bookmark toggle on cards and the listing page) and see them in a „Zapisane” tab on „Moje”; a saved entry disappears once the listing is taken, closed, deleted or expired.

**Architecture:** New table `saved_listings` + `SavedListingService` + `SavedController` (3 routes); cleanup hooks in `TakeoverService::take` and `ListingService::close`; `is_saved` flag in listing queries; a `saveButton` component reused by `listingCard` and `listing.js`; a third tab in `me.js`.

**Tech Stack:** PHP 8.3 (no framework), MySQL 8, vanilla JS ES modules (no bundler), PHPUnit, node --test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-zapisane-oferty.md` (Z1–Z7 binding).

## Global Constraints

- Table: `saved_listings (user_id INT UNSIGNED NOT NULL, listing_id INT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, listing_id), INDEX idx_saved_listing (listing_id), FK user_id → users(id) ON DELETE CASCADE, FK listing_id → listings(id) ON DELETE CASCADE)`, InnoDB utf8mb4_polish_ci, file `database/migrations/006_saved_listings.sql`.
- Routes: `PUT /api/listings/{id}/save` → 200 `{"listing_id": <int>, "saved": true}`; `DELETE /api/listings/{id}/save` → 200 `{"listing_id": <int>, "saved": false}`; `GET /api/me/saved` → 200 `{"items": [...]}`.
- PUT errors (checked in this order): 401 (SessionGuard::requireUser), 404 `not_found` „Nie znaleziono ogłoszenia.”, 403 `own_listing` „Nie możesz zapisać własnego ogłoszenia.”, 409 `not_active` „To ogłoszenie nie jest już aktywne.” (status ≠ active OR available_to < CURDATE()). Re-saving is idempotent (INSERT IGNORE), keeps the original created_at.
- DELETE is idempotent, never 404/409; only 401.
- „Expired” means `available_to IS NOT NULL AND available_to < CURDATE()` (MySQL date). „Visible saved” means `l.status = 'active' AND (l.available_to IS NULL OR l.available_to >= CURDATE())`.
- `GET /api/me/saved`: first `DELETE s FROM saved_listings s JOIN listings l ON l.id = s.listing_id WHERE s.user_id = ? AND NOT (<visible>)`, then select visible ones ordered `s.created_at DESC, s.listing_id DESC`; each item = `ListingRepository::shape()` output + `saved_at` (string) + `is_saved: true`, `my_vote` for the viewer.
- `is_saved` (bool) added to every item of `GET /api/listings` and to `GET /api/listings/{id}`; false for guests.
- `TakeoverService::take` and `ListingService::close` run `DELETE FROM saved_listings WHERE listing_id = ?` inside their existing transaction, after the status change succeeds.
- Conventions: ApiException error format; `h()` only (never innerHTML); Polish UI copy; `<button aria-pressed>`; optimistic toggle with rollback + `toast()` like `voteButtons.js`; `hasSession()/goToLogin()/isAuthError()` from `lib/auth.js`; `apiSend` from `lib/api.js`; mobile-first; Lighthouse a11y 100; touch target ≥ 40×40 on cards, ≥ 44×44 on the listing page.
- UI copy (verbatim): button accessible name `Zapisz ogłoszenie: {title}` / `Usuń z zapisanych: {title}`; visible label on the listing page `Zapisz` / `Zapisane` (card shows icon only); toasts `Zapisano ogłoszenie.` / `Usunięto z zapisanych.`; error toast for 409/404 `To ogłoszenie nie jest już aktywne – nie można go zapisać.`; tab label `Zapisane`; empty state title `Nie masz zapisanych ogłoszeń`, text `Kliknij zakładkę na karcie ogłoszenia, a wróci tu, dopóki ktoś go nie przejmie.`, CTA `Przeglądaj tablicę` → `index.html`.
- Icon: add `bookmark: ['m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z']` to `icons.js`; the pressed state fills it (`fill: currentColor` via CSS class `is-saved`).

## Review Focus

1. Saved entries surviving a takeover/close (missing cleanup or cleanup outside the transaction).
2. Expired listings shown in „Zapisane” (CURDATE logic, NULL available_to).
3. Lock/transaction regressions in TakeoverService/ListingService (existing TakeoverTest/CompletionTest must stay green).
4. a11y: aria-pressed + accessible names, no nested interactive elements inside the card link, focus visible, contrast.
5. Card on „Zapisane” tab: unsaving removes the card and updates the count; taking it from that tab removes it too.

---

### Task 1: Schema, service, endpoints

**Files:** Create `database/migrations/006_saved_listings.sql`, `src/Saved/SavedListingService.php`, `src/Controllers/SavedController.php`, `tests/php/Integration/SavedListingTest.php`; modify `src/Http/routes.php`, `tests/php/Integration/SchemaTest.php` (only if it enumerates tables/migrations – check).

**Interfaces:**
- `SavedListingService::save(int $userId, int $listingId): void` (errors per Global Constraints), `unsave(int $userId, int $listingId): void`, `listFor(int $userId): array` (prune + select). To reuse card shaping, make `ListingRepository::shape()` public (keep signature) or add a public `ListingRepository::shapeRow(array $r, ?int $viewerId): array` wrapper – pick one, document in report.
- `SavedController::save / unsave / index` using `SessionGuard::requireUser()`.

- [ ] **Step 1: Failing tests** (`SavedListingTest extends HttpServerTestCase`, emails `%@saved.test`, titles `SV %`, cleanup in setUp/tearDown like VoteTest): save → 200 body exact; save twice → 200 and one row; GET /api/me/saved lists it with `is_saved` true and `saved_at`; unsave → 200 body exact and list empty; unsave of never-saved / nonexistent id → 200; guest PUT/DELETE/GET → 401; missing CSRF on PUT → 403; nonexistent listing → 404 `not_found`; own listing → 403 `own_listing`; closed listing → 409 `not_active`; listing with `available_to` yesterday (set via SQL) → 409; listing saved then `available_to` set to yesterday via SQL → GET omits it AND the row is gone from `saved_listings`; `available_to` = today still listed; listing saved then row hard-deleted via SQL → row gone (cascade); order newest-saved first.
- [ ] **Step 2:** Run – FAIL. **Step 3:** Implement. **Step 4:** Full `vendor/bin/phpunit` – PASS.
- [ ] **Step 5: Commit** `feat(saved): tabela saved_listings i API zapisanych ofert`.

### Task 2: Lifecycle hooks and is_saved flag

**Files:** Modify `src/Takeovers/TakeoverService.php`, `src/Listings/ListingService.php`, `src/Listings/ListingQueryBuilder.php`, `src/Listings/ListingRepository.php`; tests in `tests/php/Integration/SavedListingTest.php` (append).

**Interfaces:** Consumes Task 1. `ListingQueryBuilder` adds `LEFT JOIN saved_listings sv ON sv.listing_id = l.id AND sv.user_id = <viewer bind>` and selects `(sv.listing_id IS NOT NULL) AS is_saved`; count query unaffected in result. `findById` same; `shape()` emits `'is_saved' => (bool) ($r['is_saved'] ?? false)`.

- [ ] **Step 1: Failing tests:** two users save a listing, a third takes it → both rows deleted, both GET lists empty; author closes (`DELETE /api/listings/{id}`) → rows deleted; a failed take (own listing / already taken) deletes nothing; `GET /api/listings` item has `is_saved` true for the saver, false for another user and for a guest; `GET /api/listings/{id}` same.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** Full PHPUnit – PASS.
- [ ] **Step 5: Commit** `feat(saved): zapisy znikają po przejęciu i zamknięciu, flaga is_saved`.

### Task 3: Save button on cards and the listing page

**Files:** Create `public/assets/js/lib/savedState.js` (pure: `toggleSaved(state) → new state`, `saveLabel(title, saved)`), `public/assets/js/components/saveButton.js`, `tests/js/savedState.test.mjs`; modify `public/assets/js/components/icons.js`, `listingCard.js`, `public/assets/js/pages/listing.js`, `public/assets/css/components.css`.

**Interfaces:** `saveButton(item, { size: 'sm'|'lg', onChange(item) })` — returns `<button type="button" class="save-btn save-btn--{size}" aria-pressed>`; hidden (returns null) when `item.is_mine`; guest click → `goToLogin()`; PUT/DELETE `api/listings/{id}/save`; on success sets `item.is_saved` and calls `onChange(item)`; on error rolls back and toasts (copy in Global Constraints); 401 → goToLogin. `listingCard(item, { onVote, onTake, onSaveChange })` places the button in `.card__top` (right side) with `data-slot="save"`; listing page puts the `lg` variant (icon + visible label) next to the share button / in the actions area — follow existing layout. Card button must stay outside the `<a>`.

- [ ] **Step 1:** Failing `node --test` for savedState (toggle, labels with exact copy, no mutation).
- [ ] **Step 2:** Implement; `npm run test:js` PASS.
- [ ] **Step 3:** Manually verify with Playwright screenshots at 390×844 and 1280×800 (board + listing page, saved and unsaved, light + dark if the app has dark mode) – save to `/tmp/saved-shots/`; report paths.
- [ ] **Step 4: Commit** `feat(saved): przycisk zapisu na karcie i stronie ogłoszenia`.

### Task 4: „Zapisane” tab on Moje

**Files:** Modify `public/me.html`, `public/assets/js/pages/me.js`, `public/assets/css/components.css` (only if needed).

**Interfaces:** Consumes Tasks 1–3. Third tab button `data-tab="saved"` with `tab__count data-count="saved"`; `TABS` includes `saved`; `me.html?tab=saved` opens it; status tabs hidden; `load()` also fetches `api/me/saved`; renders `listingCard(item, { onSaveChange, onTake, onVote })`; unsave (`onSaveChange` with `is_saved` false) removes the card and decrements the count; `onTake` 'taken' or 'gone' removes it too (and refreshes takeovers count when taken); empty state per Global Constraints. Lead text of the page may mention saved listings (`Twoje ogłoszenia, przejęcia i zapisane oferty – razem z kontaktem.`); update `<meta name="description">` similarly.

- [ ] **Step 1:** Implement. **Step 2:** `npm run test:js` + full PHPUnit PASS. **Step 3:** Screenshots 390 and 1280 of the tab (filled + empty) to `/tmp/saved-shots/`.
- [ ] **Step 4: Commit** `feat(saved): zakładka Zapisane na stronie Moje`.

### Task 5: E2E, Lighthouse, docs

**Files:** Create `tests/e2e/saved.spec.mjs`; modify `README.md` (features list, API/test counts), `docs/demo-script.md` (one short step) if it lists flows.

- [ ] **Step 1:** E2E (same style/helpers as `swapcoins.spec.mjs`): user A logs in, saves a listing from the board card (aria-pressed true), opens `me.html?tab=saved` and sees it; unsaves from listing page and it disappears from the tab after reload; saves again; user B takes the listing; A reloads `me.html?tab=saved` → empty state visible. Guest clicking save goes to login.
- [ ] **Step 2:** `npm run test:e2e` – all PASS (expected 7+).
- [ ] **Step 3:** Lighthouse accessibility (and best-practices) on `index.html`, `listing.html?id=…`, `me.html?tab=saved` logged in, mobile emulation – a11y must be 100. Use `npx -y lighthouse` with `--chrome-path=/opt/pw-browsers/chromium` (or the Chromium binary under it), `--chrome-flags="--headless --no-sandbox"`; for the logged-in page pass the session cookie via `--extra-headers`. Record scores in the report.
- [ ] **Step 4:** Update README counts after the final full run. **Commit** `test(saved): E2E zapisanych ofert, dokumentacja`.

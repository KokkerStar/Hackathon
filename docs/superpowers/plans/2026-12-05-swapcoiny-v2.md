# Swapcoiny v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** SC are earned only from completed transactions (plus the welcome bonus, referrals and quests), referral bonus 150 SC.

**Architecture:** Remove the listing reward and completion bonus from the PHP services, move the referral payout from listing creation to the first completed transaction, swap one quest; update frontend copy/helpers, demo seed, E2E and docs.

**Tech Stack:** PHP 8.3, MySQL 8, vanilla JS, PHPUnit, node --test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-swapcoiny-v2.md` (V1–V5 binding; `2026-12-05-swapcoiny.md` for everything not changed).

## Global Constraints

- No SC for creating a listing; the app never creates `listing_reward` or `completion_bonus` rows any more.
- Completion moves only the listing amount payer → provider (priced = `fixed`, or `negotiable` with amount); free/exchange move nothing.
- Referral bonus 150 SC, paid once per referred user on their first confirmed **priced** completion (amount > 0 SC, płatna transakcja) as payer or provider where the counterparty is neither the referrer nor another user referred by the same referrer (kontrahent to nie polecający ani inna osoba polecona przez tego samego polecającego); otherwise nothing happens and the referral stays pending; monthly cap 10 per referrer stays; description `Polecenie: {display_name} dołącza do Swap it`.
- Quest `weekly_purchase`: title „Skorzystaj z 1 oferty”, description „Zamów pomoc lub skorzystaj z oferty. Liczy się, gdy potwierdzisz realizację.”, target 1, reward 20, weekly; replaces `weekly_listing` in first position.
- Welcome bonus 100 SC unchanged. Existing ledger rows untouched; no schema change (ENUM keeps old kinds for history).
- v1 conventions: ApiException error format, Validator, h() only (never innerHTML), Polish copy, Lighthouse a11y 100, `+100 SC` / `−520 SC` formatting, all user-row locks in ascending id order.

## Review Focus

1. Referral paid twice or never: concurrent completions by the referred user; first completion with the referrer as counterparty. → Task 1 tests.
2. Lock ordering: CompletionService may now lock referrer rows too — every user-row lock in one ascending-id statement. → Task 1.
3. Stale copy promising +5/+10/+50 SC anywhere (profile, register, take sheet, completion dialog, docs, demo script). → Tasks 2–3 grep.
4. Demo ledger invariant (sum = balance, running balance_after) after removing rows. → Task 3 SchemaTest.
5. Old DBs with historic listing_reward/completion_bonus rows still render history. → no code may depend on these kinds.

---

### Task 1: Backend rules

**Files:** Modify `src/Takeovers/CompletionService.php`, `src/Rewards/ReferralService.php`, `src/Quests/QuestService.php`, `src/Listings/ListingService.php`; delete `src/Rewards/RewardService.php` if unused afterwards; tests `tests/php/Integration/ListingRewardTest.php`, `CompletionTest.php`, `ReferralTest.php`, `QuestTest.php` (+ others asserting 105/5/10/50).

**Interfaces:**
- Produces: `ReferralService::REFERRAL_BONUS = 150`; `ReferralService::onFirstCompletion(int $payerId, int $providerId): void` called inside `CompletionService::complete` after the payment. CompletionService locks the set {payer, provider, their referrers whose reward is still pending} in one `SELECT … WHERE id IN (…) ORDER BY id FOR UPDATE` before any wallet operation. `onFirstListing` and the listing-create wallet hook are removed (ListingService::create no longer touches wallets). `CompletionService::COMPLETION_BONUS` removed. `QuestService::DEFINITIONS` first entry `weekly_purchase` (Global Constraints values), progress = takeovers completed this ISO week where the user is the payer: `(l.type='offer' AND t.user_id=?) OR (l.type='need' AND l.user_id=?)`.
- `POST /api/listings/{id}/complete` response shape unchanged `{listing_id, amount, balance}`.

- [ ] **Step 1: Failing tests.** `ListingRewardTest` → `test_creating_listing_grants_no_sc` (balance stays 100, ledger only signup_bonus). `CompletionTest`: priced offer → taker −520, author +520, no completion_bonus row; free completion → no new ledger rows, completed_at set. `ReferralTest`: first listing pays nothing; referred user's first completion as payer pays referrer 150 (exact description); separately as provider pays 150; second completion pays nothing; completion with the referrer as counterparty pays nothing and leaves referral_rewarded_at NULL; monthly cap still applies. `QuestTest`: `weekly_purchase` counts payer completions only (provider 0), claim pays 20; creating a listing advances no quest.
- [ ] **Step 2:** Run – FAIL. **Step 3:** Implement. **Step 4:** Full PHPUnit – PASS.
- [ ] **Step 5: Commit** `feat(sc): SC tylko za zrealizowane transakcje, polecenie 150 SC`.

### Task 2: Frontend copy and helpers

**Files:** `public/profile.html`, `public/register.html`, `public/assets/js/lib/wallet.js`, `public/assets/js/pages/profile.js`, any other file with old amounts (grep `5 SC`, `10 SC`, `50 SC`, `bonus`); tests `tests/js/wallet.test.mjs`, `tests/js/payment.test.mjs`.

**Interfaces:** Consumes Task 1. Produces: `COMPLETION_BONUS` removed from `lib/wallet.js`; exported `REFERRAL_BONUS = 150` used for „Zarobione” (rewarded × 150). Copy (verbatim):
- paymentSummary: priced offer `Zapłacisz {amount} po potwierdzeniu realizacji.`; priced need `Otrzymasz {amount} po potwierdzeniu realizacji.`; unpriced `To ogłoszenie nie przenosi Swapcoinów – rozliczacie się bez SC.`
- completionSummary: priced `{provider} otrzyma {amount} z Twojego portfela.`; unpriced `Swapcoiny nie zmieniają właściciela – potwierdzasz tylko wykonanie.`
- Profile wallet tiles: `+100 SC` „na start”; `+150 SC` „za poleconą osobę”; `Cena zlecenia` „po potwierdzeniu realizacji”; `Zadania` „co tydzień”. Lead: „Swapcoiny zdobywasz za zrealizowane zlecenia, polecenia i zadania – nie za samo wystawianie ogłoszeń. 1 PLN = 13 SC, zawsze w pełnych monetach.”
- Referral lead: „Dostaniesz **150 SC**, gdy osoba z Twoim kodem zrealizuje pierwszą płatną transakcję z kimś innym niż Ty (do 10 osób w miesiącu).”; register hint „Masz kod od znajomego? Wpisz go – dostanie 150 SC, gdy zrealizujesz pierwszą płatną transakcję z kimś innym niż on.” (zaktualizowane po przeglądzie końcowym)
- Quest icon for `weekly_purchase` (reuse an existing icon, e.g. basket or hand).

- [ ] Failing JS tests for the new copy → implement → `npm run test:js` → Playwright screenshots of profile at 390/1280 → commit `feat(ui): zasady Swapcoinów v2 w profilu, rejestracji i oknach płatności`.

### Task 3: Demo seed, E2E, docs

**Files:** `database/seed/demo.sql`, `tests/php/Integration/SchemaTest.php`, `tests/e2e/swapcoins.spec.mjs` (and smoke if affected), `README.md`, `docs/demo-script.md`, `docs/business.md`.

- [ ] Seed: no `listing_reward` / `completion_bonus` rows; `referral_bonus` rows are 150 and only for referred users who have a completed transaction with someone other than the referrer (referral_rewarded_at set only for them); past-week quest claim uses `weekly_purchase` with a matching completed purchase; balances recomputed from the ledger; every open priced takeover's payer can afford it; Anna 150–600 SC. SchemaTest updated (range, no listing_reward/completion_bonus rows in seed, referral rows = 150).
- [ ] E2E: new user via referral link has 100 SC; adding a listing leaves 100 SC and history shows only the welcome bonus; the referred user completes a transaction with a third user → referrer +150; priced offer flow → taker −80, author +80 exactly; profile shows the new tiles.
- [ ] Docs: amounts and rules everywhere (grep `5 SC`, `10 SC`, `50 SC`, `bonus`).
- [ ] Full PHPUnit + JS + E2E – PASS. Commit `feat(sc): dane demo, e2e i dokumentacja dla zasad v2`.

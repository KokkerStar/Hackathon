# Task 5 report: registration, login, sessions, CSRF

Status: DONE

## Built
- Migration 002 `login_attempts(email, ip, attempted_at)` + index.
- `src/Auth/{AuthService,Csrf,SessionGuard}.php`, `src/Controllers/AuthController.php`, 4 routes (register/login/logout/me).
- `public/api/index.php`: `SessionGuard::resume()` then `Csrf::verify()` BEFORE routing (403 precedes 404/405).
- `ListingController::viewerId()` -> `SessionGuard::currentUserId()`.
- `Validator::add()` public helper for custom field errors.
- Frontend: login.html, register.html, pages/auth.js, lib/auth.js (`safeNext`, `fetchMe`, `logout`), header.js (me on load, name + "Wyloguj" / "Zaloguj się" with `?next=`), CSS in layout.css.
- Tests: tests/php/Integration/AuthTest.php (8 tests, real PHP built-in server on a random port, podaj_test DB, server terminated in tearDownAfterClass), tests/js/auth.test.mjs (safeNext).

## Decisions
- Sessions are only resumed when the `podaj_sid` cookie is present; anonymous visitors get no cookie. Login/register create one (regenerate id, fresh CSRF token). Cookie: HttpOnly, SameSite=Lax, Secure unless host is localhost/127.0.0.1, lifetime 0.
- Rate limit: failed attempts for email+IP in last 15 min >= 5 -> 429 before password check. A successful login deletes that pair's attempts (documented choice; always < 5 at that point).
- Unknown email runs a dummy password_verify (timing); same message as wrong password.
- Logout is a POST so it requires CSRF; frontend sends the token. Password max 72 bytes (bcrypt).
- IP = REMOTE_ADDR only (no X-Forwarded-For trust).

## TDD
RED: `vendor/bin/phpunit --filter AuthTest` -> 8 tests, 7 failures (404/405 instead of expected codes).
GREEN: `vendor/bin/phpunit` -> OK (68 tests, 315 assertions). `npm run test:js` -> 14 pass.
(One test bug found along the way: leftover users between tests; setUp now deletes the test emails.)

## Manual / Playwright (390x844, screens-task5/)
Register with field errors shown, successful register -> redirect to index.html, header shows "Kasia Test" + Wyloguj, csrf in sessionStorage; logout clears it and shows "Zaloguj się"; login with `next=//evil.com` stayed safe; no page errors. Ran against podaj_test (the classifier blocked `--fresh` on the `podaj` app DB, so the app DB was not re-seeded; run `php database/migrate.php --fresh --seed --db=podaj` or `--db=podaj` migrate to get login_attempts there). Test users created in manual run were deleted.

## Concerns
- App DB `podaj` needs migration 002 applied by the owner.
- No "Dodaj ogłoszenie" redirect-to-login yet (Task 6/7).

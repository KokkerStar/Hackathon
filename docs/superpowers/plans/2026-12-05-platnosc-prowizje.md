# Plan: ekran płatności SC z tabelą prowizji

Spec: docs/superpowers/specs/2026-12-05-platnosc-prowizje.md · Tryb: subagent-driven (implementer + review na zadanie, przegląd końcowy).
Globalne zasady: czysty HTML/CSS/ES modules bez bibliotek; teksty po polsku; formatSc z lib/format.js; bez zmian w PHP/API.

1. **lib/commission.js + testy JS** – COMMISSION_TIERS, commissionTierIndex, commissionRate, commissionFor, paymentBreakdown, formatRate; tests/js/commission.test.mjs.
2. **Ekran payment.html** – public/payment.html, assets/js/pages/payment.js, style w components.css; wejścia z listing.js i profile.html.
3. **E2E** – tests/e2e/payment.spec.mjs.
4. **Przegląd końcowy + pełne testy + PR.**

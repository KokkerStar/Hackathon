# Zapisane oferty – spec

Źródło: zlecenie Dawida z 2026-12-05 (wątek projektu). Spec jest wiążący dla planu `docs/superpowers/plans/2026-12-05-zapisane-oferty.md`.

## Cel

Zalogowany użytkownik może zapisać (dodać do obserwowanych) ogłoszenie i wrócić do niego z zakładki „Zapisane” na stronie „Moje”. Lista zawiera tylko ogłoszenia, które wciąż można przejąć.

## Wymagania

- **Z1. Zapis i odznaczenie.** Przycisk z ikoną zakładki na karcie ogłoszenia (`listingCard.js`) i na stronie ogłoszenia (`listing.js`). Przełącza stan zapisane/niezapisane, optymistycznie z wycofaniem i toastem przy błędzie (jak `voteButtons.js`). Niezalogowany → przekierowanie do logowania (`goToLogin`). Na własnym ogłoszeniu przycisku nie ma.
- **Z2. Model danych.** Tabela `saved_listings (user_id, listing_id, created_at)`, PK `(user_id, listing_id)`, FK do `users` i `listings` z `ON DELETE CASCADE`, indeks `(listing_id)`. Migracja `006_saved_listings.sql`.
- **Z3. API** (JSON, sesja, CSRF jak w całym API – weryfikowane centralnie w `public/api/index.php`):
  - `PUT /api/listings/{id}/save` → 200 `{"listing_id": id, "saved": true}`; idempotentne. 401 bez sesji, 404 brak ogłoszenia, 403 `own_listing` dla własnego, 409 `not_active` gdy ogłoszenie nie jest aktywne lub wygasło.
  - `DELETE /api/listings/{id}/save` → 200 `{"listing_id": id, "saved": false}`; idempotentne, działa także dla nieaktywnych i nieistniejących ogłoszeń. 401 bez sesji.
  - `GET /api/me/saved` → 200 `{"items": [...]}`; elementy w kształcie kart z tablicy (`ListingRepository::shape`) plus `saved_at`, `is_saved: true`; kolejność: najnowiej zapisane pierwsze. 401 bez sesji.
  - Pole `is_saved` (bool) w każdej pozycji `GET /api/listings` oraz w `GET /api/listings/{id}` (false dla gościa).
- **Z4. Cykl życia.** Zapis istnieje tylko, dopóki ogłoszenie jest aktywne i nie wygasło:
  - Przejęcie (`TakeoverService::take`) usuwa wszystkie zapisy tego ogłoszenia w tej samej transakcji.
  - Zamknięcie/usunięcie przez autora (`ListingService::close`) usuwa wszystkie zapisy w tej samej transakcji.
  - Fizyczne usunięcie wiersza `listings` (lub konta) – `ON DELETE CASCADE`.
  - **Wygaśnięcie** = `available_to < CURDATE()`. `GET /api/me/saved` najpierw kasuje zapisy użytkownika wskazujące na ogłoszenia nieaktywne lub wygasłe, a zapytanie listy dodatkowo filtruje `status = 'active' AND (available_to IS NULL OR available_to >= CURDATE())` (obrona w głąb).
- **Z5. Zakładka „Zapisane”.** Trzecia zakładka na stronie „Moje” (`me.html`/`me.js`) obok „Moje ogłoszenia” i „Przejęte przeze mnie”, z licznikiem. Pokazuje karty `listingCard`; odznaczenie usuwa kartę z listy i aktualizuje licznik; pusta lista ma stan pusty z linkiem do tablicy. Zakładka dostępna przez `me.html?tab=saved`. Pasek statusów (Aktywne/Przejęte/Zamknięte) ukryty na tej zakładce.
- **Z6. Dostępność.** Przycisk to `<button aria-pressed>` z nazwą „Zapisz ogłoszenie: {tytuł}” / „Usuń z zapisanych: {tytuł}”, widoczny focus, cel dotyku ≥ 44×44 px na stronie ogłoszenia i ≥ 40×40 px na karcie (jak przyciski głosowania), kontrast zgodny z tokenami. Lighthouse Accessibility 100 na `index.html`, `listing.html`, `me.html?tab=saved`.
- **Z7. Testy.** PHPUnit (zapis, idempotencja, odznaczenie, błędy, `is_saved`, znikanie po przejęciu / zamknięciu / wygaśnięciu / usunięciu), JS (`node --test` dla czystej logiki przełącznika), E2E Playwright (zapis z karty → zakładka Zapisane → przejęcie przez kogoś innego → pozycja znika). Pełne zestawy PHP/JS/E2E zielone.

## Poza zakresem

Powiadomienia o zmianach zapisanych ofert, limit liczby zapisów, ukrywanie wygasłych ogłoszeń na tablicy głównej (tablica dziś ich nie filtruje – osobny temat).

# Swapcoiny v2 – SC tylko za zrealizowane transakcje

Źródło: wymagania Dawida z 2026-12-05 (18:02) oraz jego wybór na karcie decyzji („Tak, wszystko po realizacji”). Zastępuje odpowiednie ustalenia z `2026-12-05-swapcoiny.md` (U3, U4, U5); reszta tamtej specyfikacji obowiązuje.

## Wymagania (od zespołu)

1. **Brak nagrody za wystawienie ogłoszenia.** Znika całkowicie 5 SC za utworzenie ogłoszenia (przeciw farmingowi przez spam).
2. **SC tylko za zrealizowane transakcje.** Znika sztywna premia 10 SC za zrealizowane zlecenie. Rozliczenie trafia do portfela dopiero po pomyślnym zakończeniu zlecenia (potwierdzenie realizacji przez płacącego).
3. **Polecenie: 150 SC** zamiast 50 SC.
4. Testy (PHPUnit, JS, E2E) i interfejs/podsumowania w profilu odzwierciedlają nowe zasady.

## Ustalenia v2

- **V1 Realizacja:** przy potwierdzeniu wykonawca dostaje od płacącego tylko kwotę ogłoszenia (płatne: `fixed`, `negotiable` z kwotą). Zlecenia darmowe i wymiana nie przenoszą SC. Brak bonusów platformy.
- **V2 Polecenie:** 150 SC dla polecającego, gdy polecony **pierwszy raz zrealizuje płatną transakcję** (cena > 0 SC; jako płacący albo wykonawca, po potwierdzeniu), w której kontrahent to nie polecający ani inna osoba polecona przez tego samego polecającego. Transakcja darmowa, z samym polecającym albo z inną osobą z jego kodem się nie liczy (polecenie dalej czeka). Limit 10 nagradzanych poleceń miesięcznie zostaje.
- **V3 Zadania:** `weekly_listing` (za wystawienie) zastępuje `weekly_purchase` – „Skorzystaj z 1 oferty”: zlecenie, w którym użytkownik był płacącym, potwierdzone w tym tygodniu, cel 1, **20 SC**. Pozostałe zadania bez zmian (`weekly_completion` 30, `weekly_votes` 10, `profile_complete` 15).
- **V4 Bonus powitalny 100 SC** zostaje (wymaganie z v1 nie zostało zmienione).
- **V5 Historia:** istniejące wpisy `listing_reward` / `completion_bonus` w bazach zostają jako historia (bez odbierania środków). Nowe nie powstają. Dane demo nie zawierają już takich wpisów.

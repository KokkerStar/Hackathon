# Swapcoiny (SC) – specyfikacja

Źródło: wymagania Dawida z 2026-12-05 (wątek projektu). Sekcja „Ustalenia” zawiera decyzje podjęte przy planowaniu tam, gdzie wymagania zostawiały wybór.

## Wymagania (od zespołu)

1. **Waluta:** Swapcoiny, skrót **SC**. Kurs **1 PLN = 13 SC**. Wszystkie dotychczasowe ceny (baza, seedy, widoki) przeliczone na SC i zaokrąglone do pełnych liczb. Ogłoszenia **darmowe** i **wymiana** zachowują status i nie wymagają płatności.
2. **Portfel:** saldo widoczne w profilu i w nagłówku po zalogowaniu. **Bonus powitalny 100 SC** przy rejestracji. **Historia transakcji** w profilu (np. „+100 SC za założenie konta”, „+X SC za realizację zlecenia”, „−Y SC za skorzystanie z oferty”).
3. **Zdobywanie SC:**
   - założenie konta: +100 SC;
   - polecenia: unikalny kod polecający przy profilu (z przyciskiem kopiowania); gdy nowy użytkownik zarejestruje się z kodem i wykona pierwszą aktywność (wystawi ogłoszenie), polecający dostaje bonus;
   - zadania tygodniowe ze śledzeniem postępu i odbieraniem nagrody (np. wystaw ofertę, zrealizuj zlecenie, uzupełnij profil);
   - aktywność: stała pula SC za wystawienie ogłoszenia oraz przekazanie/przyznanie SC za zakończenie zlecenia.
4. **Jakość:** tryb Subagent-driven, testy PHPUnit + JS + E2E dla SC, poleceń i zadań; Lighthouse Accessibility 100; spójny interfejs.

## Ustalenia (decyzje planu)

- **U1 Ceny:** `listings.price_amount` staje się `INT UNSIGNED NULL` w SC. Migracja przelicza `ROUND(price_amount * 13)`. Dozwolony zakres kwoty: 0–1 300 000 SC, tylko liczby całkowite.
- **U2 Kto płaci:** oferta (`offer`) → płaci przejmujący, dostaje autor; potrzeba (`need`) → płaci autor, dostaje przejmujący. Płatne są ogłoszenia `fixed` oraz `negotiable` z podaną kwotą.
- **U3 Realizacja zlecenia:** nowy krok „Potwierdź realizację” (`POST /api/listings/{id}/complete`) wykonuje płacący. Wtedy przelew kwoty płacący → wykonawca oraz **bonus 10 SC** dla wykonawcy od platformy (także przy darmowych/wymianie). Przy przejęciu płatnej oferty sprawdzamy, czy przejmujący ma wystarczające saldo (402 `insufficient_funds`). Przy potwierdzeniu brak środków też daje 402 i nic się nie zmienia.
- **U4 Nagrody:** wystawienie ogłoszenia **+5 SC**, najwyżej 3 nagradzane ogłoszenia dziennie. Polecenie **+50 SC** dla polecającego po pierwszym ogłoszeniu poleconego, najwyżej 10 nagradzanych poleceń na miesiąc kalendarzowy na polecającego.
- **U5 Zadania** (tydzień ISO, poniedziałek–niedziela):
  - `weekly_listing` – „Wystaw 1 nowe ogłoszenie”, cel 1, **20 SC**;
  - `weekly_completion` – „Zrealizuj 1 zlecenie” (jako wykonawca, potwierdzone w tym tygodniu), cel 1, **30 SC**;
  - `weekly_votes` – „Oceń 3 ogłoszenia”, cel 3, **10 SC**;
  - `profile_complete` – „Uzupełnij profil” (miasto + opis „O mnie” min. 20 znaków), jednorazowe, **15 SC**.
- **U6 Księga:** każda zmiana salda to wiersz w `sc_transactions` (kwota ze znakiem, saldo po operacji, rodzaj, opis po polsku). Saldo w `users.sc_balance` nie może spaść poniżej 0. Suma transakcji użytkownika = jego saldo.
- **U7 Interfejs:** chip salda w nagłówku prowadzi do nowej strony **Profil** (`profile.html`): Portfel, Zadania tygodniowe, Poleć znajomym, Historia, Twój profil. Rejestracja ma pole „Kod polecający (opcjonalnie)” wypełniane z `?ref=`. „Moje” ma przycisk „Potwierdź realizację” i oznaczenie „Zrealizowane”.

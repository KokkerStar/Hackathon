# Ekran płatności SC z tabelą prowizji – specyfikacja

Data: 2026-12-05 · Zlecający: Dawid · Zakres: wyłącznie front-end (UI/UX + logika JS), bez zmian w API i bazie.

## Cel
Nowy ekran `payment.html` („Płatność SC”) – podsumowanie transakcji w Swapcoinach z dynamicznie liczoną
prowizją platformy i czytelną tabelą progów. To **symulacja**: prowizja nie jest jeszcze pobierana przez backend
i ekran mówi to wprost.

## Prowizja (źródło prawdy: `public/assets/js/lib/commission.js`)
| Wartość transakcji | Stawka |
|---|---|
| do 2 000 SC (1–2 000) | 2% |
| 2 001–3 000 SC | 1,5% |
| 3 001–4 000 SC | 1% |
| 4 001–5 000 SC | 0,5% |

- Model: **cała kwota × stawka progu, do którego należy kwota** (rekomendacja; Dawid może jeszcze wybrać stawki
  krańcowe – moduł ma mieć jedną funkcję liczącą, łatwą do podmiany).
- Kwoty powyżej 5 000 SC: stawka ostatniego progu (0,5%) – pokazane w przypisie pod tabelą.
- Kwota: liczba całkowita SC, 1–1 300 000 (limit cen ogłoszeń). 0 / puste / niepoprawne → brak progu, prowizja 0.
- Prowizja zaokrąglana do pełnych SC (Math.round, połówki w górę), bo portfel trzyma pełne monety.
  Na ekranie widać też stawkę procentową (format pl-PL: „1,5%”).
- Płaci płacący (kupujący): **Do zapłaty = kwota + prowizja**. Wykonawca dostaje pełną kwotę.

## Ekran
- Wymaga logowania (jak profil); gość → login z powrotem na ekran.
- Parametry: `?listing=ID` (wycenione ogłoszenie: tytuł, autor, kwota = price_amount) albo `?amount=N`; bez nich
  pole kwoty puste. Kwota zawsze edytowalna (pole liczbowe, `inputmode="numeric"`).
- Karta podsumowania: Kwota transakcji, Prowizja Swap it (stawka), Do zapłaty, Twoje saldo (GET api/me/wallet),
  Saldo po płatności. Za mało SC → ostrzeżenie z brakującą kwotą i link „Jak zdobyć Swapcoiny” (profile.html#wallet),
  przycisk wyłączony.
- Tabela progów (`<table>` z `<caption>`): aktywny próg wyróżniony kolorem, plakietką „Twoja kwota” i
  `aria-current="true"`; zmiana progu ogłaszana w regionie `aria-live="polite"`. Pod tabelą przykład wyliczenia.
- `<details>` „Dowiedz się więcej o prowizjach”: kto płaci, zaokrąglenie, kwoty > 5 000 SC, informacja o symulacji.
- Przycisk „Symuluj płatność” → potwierdzenie na ekranie („Symulacja zakończona – Swapcoiny nie zostały pobrane”)
  z podsumowaniem; bez wywołań API.
- Wejścia: na stronie wycenionego ogłoszenia (nie własnego, aktywnego) link „Podsumowanie płatności i prowizji”;
  w portfelu na profilu link „Kalkulator prowizji”.
- Mobile-first (390 px), styl i tokeny istniejących komponentów, tryb ciemny przez tokeny, cyfry tabelaryczne.

## Testy
- JS (node --test): progi i granice (1, 2000, 2001, 3000, 3001, 4000, 4001, 5000, 5001, 0, puste, ujemne, ułamki),
  zaokrąglenie, suma, saldo/brak środków, format stawki.
- E2E (Playwright, 390×844): wejście z ogłoszenia, wyróżnienie progu, przeliczenie po zmianie kwoty dla każdego progu,
  brak środków, symulacja, gość → login.

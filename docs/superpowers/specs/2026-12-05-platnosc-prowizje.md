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

- Model: **cała kwota × stawka progu, do którego należy kwota** (wybór Dawida 2026-12-05; mimo to
  moduł ma jedną funkcję liczącą, łatwą do podmiany na stawki krańcowe).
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

## Zmiana 2 (Dawid, 2026-12-05 20:00): kwoty w PLN
- Przelicznik platformy: **1 PLN = 13 SC** (stała `SC_PER_PLN = 13` w `lib/commission.js` lub osobnym `lib/money.js`).
- SC → PLN: `sc / 13`, zaokrąglone do groszy (2 miejsca, połówki w górę), format pl-PL: „153,85 PLN”.
- PLN → SC (wpis w PLN): `Math.round(pln × 13)` → pełne SC; kwota w groszach akceptuje przecinek lub kropkę (max 2 miejsca).
- Rozliczenie i progi pozostają w SC (portfel trzyma pełne SC); prowizja liczona w SC jak dotąd, potem przeliczana na PLN.
  Kwoty PLN to ekwiwalent („≈”), bo SC są niepodzielne.
- Ekran: główne kwoty podsumowania w **PLN** (duże), SC jako druga linia. Pole kwoty z przełącznikiem jednostki
  **PLN | SC** (domyślnie PLN; prefill z ogłoszenia przelicza cenę SC → PLN). Pod polem podgląd drugiej jednostki.
- Tabela progów: kolumna „Wartość transakcji” pokazuje PLN (np. „do 153,85 PLN”, „153,92–230,77 PLN”) i pod spodem SC
  („do 2 000 SC”); stawki bez zmian; przykład w PLN. Przypis: „1 PLN = 13 SC”.
- Darmowe i wymiana (`price_type` free/exchange z `?listing=`): stan „Bez płatności” – kwota 0,00 PLN / 0 SC,
  prowizja „nie dotyczy”, brak wyróżnionego progu, przycisk symulacji wyłączony, komunikat
  „To ogłoszenie jest za darmo / na wymianę – nie ma płatności ani prowizji.” Pole kwoty ukryte lub zablokowane.
  „Do negocjacji” bez kwoty – jak dotąd (pusta kwota do wpisania).

## Zmiana 3 (Dawid, 2026-12-06): SC na pierwszym planie, ostatni próg bez górnego limitu
- **SC jest główną jednostką kalkulatora**: wszędzie, gdzie widać obie jednostki, kwota w SC jest pogrubiona i większa,
  a równowartość w PLN stoi **pod nią** (mniejsza, wyciszona). Dotyczy: wierszy podsumowania (Kwota transakcji, Prowizja,
  Do zapłaty, Twoje saldo, Saldo po płatności), dużej sumy „Do zapłaty” (duże SC, pod spodem PLN), komunikatu o braku
  środków („Brakuje Ci 2 438 SC (187,54 PLN) – na tę płatność potrzebujesz 2 538 SC (195,23 PLN).”), plakietki
  z przeliczeniem pod polem kwoty (w trybie PLN „= 5 000 SC” z pogrubionym SC), ramki „Twoje wyliczenie” (SC pogrubione,
  „≈ PLN” wyciszone), tabeli progów (zakres SC pogrubiony, zakres PLN pod spodem; przykład najpierw w SC) i potwierdzenia
  symulacji.
- Pole kwoty: przełącznik **SC | PLN**, domyślnie **SC** (prefill z ogłoszenia i `?amount=` w SC bez przeliczania).
  Przełączenie na PLN działa jak dotąd (przeliczenie kwoty, ta sama prowizja).
- Identyfikatory w HTML: `pay-x-sc` = wartość główna (SC, `.pay-val__main`), `pay-x-pln` = linia pod spodem
  (`.pay-val__sub`); saldo: `pay-balance-sc` / `pay-balance-pln`.
- **Ostatni próg: „4 001 SC i więcej”** (PLN: „od 307,77 PLN”), bez górnej granicy 5 000 SC: w `commission.js`
  `max: Infinity`, `tierPlnLabel()` zwraca „od … PLN” dla progu otwartego. Kolumna „Przykład” dla progu otwartego:
  „10 000 SC → 50 SC” (769,23 PLN → 3,85 PLN).
- Usunięte: przypis „Kwoty powyżej 5 000 SC – stawka 0,5%” (pod tabelą zostaje tylko „Przelicznik: 1 PLN = 13 SC.”)
  i wariant plakietki „Twoja kwota (powyżej …)” – zawsze „Twoja kwota”. „Dowiedz się więcej”: sekcja „Najwyższy próg”
  zamiast „Kwoty powyżej 5 000 SC”.
- Bez zmian: stawki 2 / 1,5 / 1 / 0,5%, model (cała kwota × stawka progu, zaokrąglenie do pełnych SC, połówki w górę),
  maksymalna kwota 1 300 000 SC.

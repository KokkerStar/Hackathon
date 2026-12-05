# Bez negocjacji i wymiany – specyfikacja

Data: 2026-12-05 · Zlecający: Dawid · Wariant rekomendowany (karta decyzji): dane demo + cała aplikacja, „za darmo” zostaje.

## Cel
Swap it ma tylko dwa rodzaje ceny: **stała cena (fixed, kwota w SC)** i **za darmo (free)**.
`negotiable` (do negocjacji) i `exchange` (wymiana) znikają z danych demo, API, formularza, filtrów i tekstów.

## Zakres
1. **Seed `database/seed/demo.sql`**: każde ogłoszenie `negotiable` / `exchange` → `fixed` z realistyczną kwotą SC
   (1 PLN = 13 SC, wielokrotność 13 lub okrągła wartość SC, zgodna z rynkową ceną usługi; ogłoszenie `negotiable` z kwotą → `fixed` z tą kwotą).
   Teksty tytułów/opisów, które mówią o wymianie/negocjacji („wymienię”, „do dogadania”, „za ciasto”), przeredagować tak,
   by pasowały do stałej ceny. Zostają `free` i `fixed`. Sprawdzić `--fresh --seed` na czysto.
2. **Migracja `007_only_fixed_or_free.sql`** (dla istniejących baz): `negotiable` z kwotą → `fixed`;
   aktywne `negotiable`/`exchange` (bez kwoty) → `status = 'closed'` (przejęte zostają, żeby dało się potwierdzić realizację) (nie wymyślamy cen). ENUM w schemacie zostaje
   (historyczne wiersze), ale aplikacja nie przyjmuje już tych wartości. Migracja idempotentna.
3. **API**: walidacja `price_type` tylko `free|fixed` (stara wartość → 422 „Nieprawidłowa wartość”);
   filtr `price_type` tylko `free,fixed` (nieznane wartości – zachowanie jak dla innych niepoprawnych enumów);
   uproszczenia w ListingQueryBuilder/CompletionService (płatne = fixed z kwotą).
4. **Front**: formularz (tylko „Stała cena” i „Za darmo”), panel filtrów, etykiety/format ceny, wallet/money/payment –
   usunąć gałęzie negotiable/exchange; wyświetlanie nieznanego typu (stare dane) ma nie wywalać UI (fallback „Stała cena”/„—”).
5. **Testy**: PHP, JS, E2E zaktualizowane do nowego stanu; dodać testy: API odrzuca negotiable/exchange, seed zawiera tylko free/fixed,
   migracja 007 konwertuje i zamyka; filtry i wyszukiwanie działają.

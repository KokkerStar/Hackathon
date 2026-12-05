# Scenariusz demo (ok. 3 minuty)

**Przygotowanie (przed prezentacją):**
- Świeże dane: `php database/migrate.php --fresh --seed` (tylko instancja demo), serwer: `php -S localhost:8080 -t public public/router.php`.
- Przeglądarka na `http://localhost:8080/` w widoku telefonu (DevTools, 390×844) lub prawdziwy telefon. Okno obok: widok desktopowy.
- **Zaloguj się tuż przed demo** (sesja wygasa po ok. 24 min bezczynności; po wygaśnięciu głos lub przejęcie przeniesie na ekran logowania).
- Zalogowane konto: `anna.kowalska@example.pl` / `demo1234` (Anna nie głosowała jeszcze na ogłoszenia 8 i 51 – to na nich pokazujemy głosowanie i przejęcie). Po każdej próbie scenariusz trzeba odtworzyć przez ponowne `--fresh --seed`.
- Stan Swapcoinów po `--fresh --seed`: Anna ma 310 SC (100 na start, 3 × 150 SC za polecenia Tomasza, Piotra i Marty, +20 SC za zadanie z zeszłego tygodnia, −260 SC za zrealizowaną ofertę 24). Polecenie płaci dopiero pierwsza płatna transakcja (> 0 SC) z kimś, kto nie jest Anną ani inną osobą poleconą przez Annę: Tomasz kupił pranie dywanów od Bartka (30, 65 SC), Piotr skręcił szafę Ewie (61, 78 SC), Marta napisała CV Bartkowi (63, 65 SC). Zakupy z dowozem Piotra dla Marty (20, 65 SC) nie dały Annie nic, bo oboje są poleceni przez Annę. Polecenia Kasi, Oli i Michała (tylko zlecenie z Anną) czekają. Jan zarobił 52 SC na naprawie roweru dla Bartka (62) i ma 152 SC, Piotr ma 243 SC, Michał Kamiński 360 SC (realizacja 24). Zadanie „Oceń 3 ogłoszenia” jest do odebrania (Anna ma w tym tygodniu głosy), „Uzupełnij profil” nieodebrane. Anna przejęła też ofertę 60 Piotra (260 SC, jeszcze niezrealizowana) oraz potrzebę 38 Piotra (130 SC, płaci Piotr, ma 243 SC). Za wystawienie ogłoszenia nie ma SC, a realizacja nie daje bonusu.
- Spodziewany stan tablicy: 52 aktywne ogłoszenia, sortowanie „Popularne”, na górze „Potrzebuję kogoś do odbioru paczki” (Wrocław, 6 głosów za, 0 przeciw), potem „Lekcje angielskiego dla dorosłych” (Gdańsk, 7 za, 1 przeciw, wynik 6).

| Czas | Ekran / klik | Co mówię | Kryterium |
|---|---|---|---|
| 0:00–0:25 | Strona główna, nagłówek „Sąsiedzka tablica usług”, przewiń kilka kart | „Każdy ma godzinę, umiejętność albo narzędzie, które się marnuje, i ktoś obok, kto tego szuka. Swap it to tablica, na której oferujesz lub zgłaszasz potrzebę, a ktoś ją przejmuje. Nie marnujemy czasu ani umiejętności.” | Zgodność z tematem (10) |
| 0:25–1:05 | Wpisz w wyszukiwarkę „Źdźbło” → jedno ogłoszenie („Szukam kogoś do pomocy przy Źdźbło-projekt w ogrodzie”, Kraków). Wyczyść (×). Zakładka „Potrzeby”, przycisk „Filtry”: kategoria „IT i komputery”, miasto Łódź | „Wyszukiwarka radzi sobie z polskimi znakami. Filtry: rodzaj, kategoria, miasto, cena, dostępność, odległość. Znajduję »Szukam kogoś do reinstalacji Windowsa«, 130 SC, Łódź.” | Funkcja główna (10), UI/UX (30) |
| 1:05–1:50 | Wyczyść filtry, sortowanie „Popularne”. Na karcie „Lekcje angielskiego dla dorosłych” (Gdańsk) kliknij „Głos za” | „Społeczność decyduje o kolejności: łapka w górę podnosi ogłoszenie od razu, bez przeładowania. Licznik łapek w górę rośnie z 7 na 8, a wynik z 6 na 7, i karta przeskakuje na pierwsze miejsce.” (Do pokazania i cofnięcia: kliknięcie ponownie cofa głos.) | Innowacja (15), poziom techniczny (10) |
| 1:50–2:15 | Karta „Szukam kogoś do reinstalacji Windowsa” (Jan Krawczyk) → „Pomogę” → „Tak, pomogę” | „Przejęcie to jeden klik z potwierdzeniem. Ogłoszenie znika z tablicy dla innych, a ja dostaję dane kontaktowe autora. Autor z kolei widzi na stronie »Moje«, kto je przejął.” Pokaż ekran kontaktu, potem „Moje” → „Przejęte przeze mnie” (dane kontaktowe autora) | Funkcja główna (10), potencjał biznesowy (15) |
| 2:15–2:35 | Nagłówek: chip „310 SC” → „Profil”: Portfel, „Zadania tygodniowe” → „Oceń 3 ogłoszenia” → „Odbierz 10 SC” (chip rośnie na żywo do 320), na dole „Historia transakcji” | „Swapcoiny to waluta Swap it: 1 PLN = 13 SC. Monety dostajesz na start, za zadania tygodniowe i za polecenia, a płacisz nimi sąsiadom; za samo dodanie ogłoszenia SC nie ma, liczą się prawdziwe transakcje. Każdy ruch jest w historii.” | Innowacja (15), potencjał biznesowy (15) |
| 2:35–2:50 | „Poleć znajomym”: kod `ANNAK7W2`, „Kopiuj link”. Potem „Moje” → „Przejęte przeze mnie” → „Naprawa i konfiguracja komputerów” → „Potwierdź realizację” → „Tak, potwierdzam” | „Polecasz znajomego, a gdy zrealizuje swoją pierwszą płatną transakcję z kimś innym niż Ty (i spoza osób z Twoim kodem), dostajesz 150 SC. Zlecenie kończy potwierdzenie przez płacącego: wykonawca dostaje cenę zlecenia (tu 260 SC: chip Anny spada z 320 na 60 SC, Piotr dostaje 260 SC, bez żadnego bonusu) i widać „Zrealizowane”. Po tym potwierdzeniu zadanie „Skorzystaj z 1 oferty” (+20 SC) jest do odebrania.” | Funkcja główna (10), UI/UX (30) |
| 2:50–3:00 | Telefon 390 px: tablica, „Filtry” jako panel dolny, strona ogłoszenia. Opcjonalnie menu przeglądarki „Dodaj do ekranu głównego” | „Całość projektowana najpierw na telefon: duże cele dotykowe, panel filtrów od dołu, ciemny motyw, aplikacja instalowalna. Frontend bez frameworka, API w PHP, MySQL, 226 testów PHP, 92 JS, 21 testów E2E na telefonie.” | UI/UX (30), poziom techniczny (10) |
| 3:00 | Slajd lub `docs/business.md` (model biznesowy), opcjonalnie, jeśli zostaje czas | „Zarabiamy na pakietach SC, wyróżnianiu ogłoszeń za SC, abonamentach dla małych firm usługowych i partnerstwach z lokalnymi firmami, gminami i bankami czasu.” | Potencjał biznesowy (15) |

## Dane użyte w scenariuszu (z `database/seed/demo.sql`)

| Id | Ogłoszenie | Autor | Miasto | Uwagi |
|---|---|---|---|---|
| 26 | Szukam kogoś do pomocy przy Źdźbło-projekt w ogrodzie | Ewa Mazur | Kraków | wynik wyszukiwania „Źdźbło” |
| 51 | Szukam kogoś do reinstalacji Windowsa | Jan Krawczyk | Łódź | potrzeba, 130 SC (Jan ma 152 SC z realizacji 62, więc stać go na zapłatę), IT i komputery; przejmowane na żywo |
| 8 | Lekcje angielskiego dla dorosłych | Ola Wójcik | Gdańsk | oferta, 7 za / 1 przeciw (wynik 6); po głosie Anny 8 za / 1 przeciw (wynik 7); głosowanie na żywo |
| 28 | Potrzebuję kogoś do odbioru paczki | Marta Wiśniewska | Wrocław | pierwsze w „Popularnych” (6 za / 0 przeciw) |

Inne konta demo (hasło `demo1234`): `piotr.nowak@`, `marta.wisniewska@`, `tomasz.zielinski@`, `kasia.lewandowska@`, `michal.kaminski@`, `ola.wojcik@`, `jan.krawczyk@`, `ewa.mazur@`, `bartek.dudek@` (wszystkie `@example.pl`). Konto Jana jest przydatne do pokazania widoku autora: po przejęciu ogłoszenia 51 zaloguj się jako `jan.krawczyk@example.pl` i otwórz „Moje” → „Moje ogłoszenia” → status „Przejęte”.

## Prawdziwy telefon w sieci lokalnej

- Serwer dla LAN: `php -S 0.0.0.0:8080 -t public public/router.php`, a w telefonie `http://<adres-IP-komputera>:8080/` (ten sam Wi-Fi, zapora musi przepuszczać port 8080).
- Ciasteczko sesji dostaje flagę `Secure` tylko przy HTTPS, więc zwykłe `http://192.168.x.x` działa i sesja się utrzymuje. Jeśli jednak serwer stoi za proxy z HTTPS, ustaw `TRUST_PROXY=1`; wymuszenie ręczne: `SESSION_SECURE=0` lub `1` (patrz `docs/deploy.md`).
- Przeglądarka telefonu na HTTPS (np. tunel) wymaga prawidłowego HTTPS; bez niego najpewniej pokaż widok telefonu przez DevTools (emulacja 390×844).

## Plan B

- Brak sieci/API: `php -S` działa lokalnie, nic nie wymaga internetu (czcionki są lokalne).
- Scenariusz się „zużył”: `php database/migrate.php --fresh --seed`.
- Wersja nagrana: `npm run test:e2e` przechodzi cały przepływ na telefonie (`playwright.config.mjs`).

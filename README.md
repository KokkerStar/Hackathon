# Swap it – tablica usług

Lokalna tablica wymiany usług („Nie marnuj – podaj dalej”). Ktoś oferuje swój czas lub umiejętność albo zgłasza potrzebę, społeczność głosuje łapkami, a inna osoba **przejmuje** ogłoszenie: znika ono z tablicy, a obie strony dostają dane kontaktowe. Projekt hackathonowy.

Funkcje: ogłoszenia typu „oferuję” / „szukam”, wyszukiwarka i filtry (kategoria, miasto, cena, daty, odległość), sortowanie, głosowanie wpływające na kolejność na żywo, przejęcie z wiadomością, zapisywanie ogłoszeń na później („Zapisane”), strona „Moje”, konta z sesją i ochroną CSRF, interfejs mobile-first z ciemnym motywem, instalowalny (manifest).

| | | |
|---|---|---|
| ![Tablica, desktop](docs/screens/tablica-desktop.png) | ![Tablica, telefon](docs/screens/tablica-mobil.png) | ![Filtry](docs/screens/filtry-mobil.png) |
| ![Ogłoszenie](docs/screens/ogloszenie-mobil.png) | ![Moje](docs/screens/moje-mobil.png) | |

## Zapisane oferty

Zalogowany użytkownik zapisuje cudze ogłoszenie zakładką na karcie lub na stronie ogłoszenia (`PUT/DELETE /api/listings/{id}/save`), a listę ma w „Moje” → „Zapisane” (`me.html?tab=saved`, `GET /api/me/saved`). Pozycja znika, gdy ogłoszenie zostanie przejęte, zamknięte lub usunięte albo wygaśnie (`available_to` w przeszłości); własnego ogłoszenia zapisać nie można.

## Swapcoiny (SC)

Wewnętrzna waluta Swap it: **1 PLN = 13 SC**, zawsze pełne monety. Ogłoszenia „za darmo” i „wymiana” nie ruszają salda, a ceny stałe i do negocjacji są podawane w SC.

- **Portfel:** saldo w nagłówku (chip „125 SC”) i na stronie `profile.html` (Portfel, historia ostatnich 30 transakcji). Każda zmiana salda to jeden wpis w księdze, a saldo nigdy nie spada poniżej zera.
- **Zdobywanie:** +100 SC na start, +150 SC za poleconą osobę, gdy ta zrealizuje swoją pierwszą płatną transakcję (> 0 SC) z kimś innym niż Ty lub inna osoba z Twoim kodem (do 10 w miesiącu), oraz zadania tygodniowe. Wystawienie ogłoszenia nie daje SC, a realizacja zlecenia nie daje żadnego bonusu: wykonawca dostaje wyłącznie cenę zlecenia.
- **Zadania:** skorzystaj z 1 oferty (+20 SC; liczy się potwierdzona realizacja, w której płacisz), zrealizuj 1 zlecenie (+30 SC), oceń 3 ogłoszenia (+10 SC) co tydzień oraz jednorazowo uzupełnij profil (+15 SC). Nagrodę odbiera się przyciskiem na stronie Profil.
- **Polecenia:** każdy ma kod i link `register.html?ref=KOD`; nowa osoba wpisuje kod przy rejestracji, a polecający dostaje 150 SC, gdy ta zrealizuje pierwszą płatną transakcję (cena > 0 SC, jako płacący lub wykonawca), w której kontrahent nie jest polecającym ani inną osobą poleconą przez tego samego polecającego. Darmowe zlecenia i wymiany „w kółku” poleconych nie wypłacają bonusu (ochrona przed farmieniem kont).
- **Realizacja:** po przejęciu ogłoszenia płacący (przy ofercie przejmujący, przy potrzebie autor) potwierdza wykonanie w „Moje” („Potwierdź realizację”). Wtedy wykonawca dostaje cenę zlecenia (ogłoszenie za darmo, na wymianę lub do negocjacji bez kwoty nie przenosi SC). Przy płatnej ofercie przejmujący musi mieć dość SC już w chwili przejęcia.

## Stos

PHP >= 8.2 bez frameworka (własny router, PDO, sesje), MySQL >= 8.0.16, HTML/CSS/JS bez frameworka i bez bundlera (moduły ES), lokalne czcionki.

## Szybki start (lokalnie)

Pełna instrukcja krok po kroku: [docs/uruchomienie-lokalne.md](docs/uruchomienie-lokalne.md).

**Docker (zalecane, wymaga tylko Docker Desktop):**

```
docker compose up -d --build                                   # MySQL + Apache/PHP, composer install w kontenerze
docker compose exec web php database/migrate.php --fresh --seed  # baza + dane demo
```

Aplikacja: http://localhost:8080/ (konta demo `*@example.pl`, hasło `demo1234`, np. anna.kowalska@example.pl). MySQL z kontenera jest dostępny z hosta na porcie 3307.

**Bez Dockera:** PHP 8.2+ z `pdo_mysql` i `mbstring`, Composer, MySQL 8.0.16+ (nie MariaDB), Node 22 (tylko do testów).

```
composer install
cp .env.example .env                              # dane dostępowe do MySQL
php database/migrate.php --fresh --seed           # baza + dane demo
php -S localhost:8080 -t public public/router.php
```

Flagi `migrate.php`: `--fresh` (kasuje bazę), `--seed` (kategorie, miasta, dane demo), `--db=NAZWA`.

## Testy

```
php database/migrate.php --fresh --seed --db=swapit_test   # baza testowa (phpunit.xml używa swapit_test)
vendor/bin/phpunit                                         # testy PHP (API, serwisy)
npm install && npm run test:js                             # testy JS (node --test tests/js)
npm run test:e2e                                           # E2E w Playwright, telefon 390x844, własna baza swapit_e2e
```

Ostatni wynik: PHPUnit 220 testów OK, JS 65/65, E2E 8/8 (w tym `swapcoins.spec.mjs` i `saved.spec.mjs`).

## Struktura

```
public/            docroot: strony HTML, assets/ (css, js, fonty, ikony), api/index.php, router.php (serwer wbudowany)
src/               API (namespace App\): Http (router, request, odpowiedzi), Auth, Listings, Votes, Takeovers, Controllers, Support
database/          migrations/*.sql, seed/*.sql, migrate.php
tests/php, js, e2e PHPUnit, node --test, Playwright
docs/              wdrożenie, scenariusz demo, model biznesowy, plan i specyfikacja, zrzuty ekranu
```

API: `GET /api/listings`, `GET|PATCH|DELETE /api/listings/{id}`, `POST /api/listings`, `PUT /api/listings/{id}/vote`, `POST /api/listings/{id}/take`, `GET /api/categories`, `GET /api/cities`, `GET /api/me/listings`, `GET /api/me/takeovers`, `POST /api/auth/{register,login,logout}`, `GET /api/auth/me`. Błędy mają postać `{"error":{"code","message","fields"}}`.

## Dokumentacja

- [Wdrożenie](docs/deploy.md)
- [Scenariusz demo (3 minuty)](docs/demo-script.md)
- [Model biznesowy](docs/business.md)
- [Specyfikacja](docs/superpowers/specs/2026-12-05-tablica-uslug.md) i [plan](docs/superpowers/plans/2026-12-05-tablica-uslug.md)

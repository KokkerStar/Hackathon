# Podaj Dalej – tablica usług

Lokalna tablica wymiany usług („Nie marnuj – podaj dalej”). Ktoś oferuje swój czas lub umiejętność albo zgłasza potrzebę, społeczność głosuje łapkami, a inna osoba **przejmuje** ogłoszenie: znika ono z tablicy, a obie strony dostają dane kontaktowe. Projekt hackathonowy.

Funkcje: ogłoszenia typu „oferuję” / „szukam”, wyszukiwarka i filtry (kategoria, miasto, cena, daty, odległość), sortowanie, głosowanie wpływające na kolejność na żywo, przejęcie z wiadomością, strona „Moje”, konta z sesją i ochroną CSRF, interfejs mobile-first z ciemnym motywem, instalowalny (manifest).

| | | |
|---|---|---|
| ![Tablica, desktop](docs/screens/tablica-desktop.png) | ![Tablica, telefon](docs/screens/tablica-mobil.png) | ![Filtry](docs/screens/filtry-mobil.png) |
| ![Ogłoszenie](docs/screens/ogloszenie-mobil.png) | ![Moje](docs/screens/moje-mobil.png) | |

## Stos

PHP >= 8.2 bez frameworka (własny router, PDO, sesje), MySQL >= 8.0.16, HTML/CSS/JS bez frameworka i bez bundlera (moduły ES), lokalne czcionki.

## Szybki start (lokalnie)

Wymagania: PHP 8.2+ z `pdo_mysql` i `mbstring`, Composer, MySQL 8 (albo `docker compose up -d db`), Node 22 (tylko do testów).

```
composer install
cp .env.example .env                              # dane dostępowe do MySQL
php database/migrate.php --fresh --seed           # baza + dane demo (konta *@example.pl, hasło demo1234)
php -S localhost:8080 -t public public/router.php
```

Aplikacja: http://localhost:8080/ . Flagi `migrate.php`: `--fresh` (kasuje bazę), `--seed` (kategorie, miasta, dane demo), `--db=NAZWA`.

Alternatywnie `docker compose up` uruchamia MySQL i Apache z PHP na http://localhost:8080/ (bazę trzeba wypełnić poleceniem `migrate.php` z hosta).

## Testy

```
php database/migrate.php --fresh --seed --db=podaj_test   # baza testowa (phpunit.xml używa podaj_test)
vendor/bin/phpunit                                         # testy PHP (API, serwisy)
npm install && npm run test:js                             # testy JS (node --test tests/js)
npm run test:e2e                                           # E2E w Playwright, telefon 390x844, własna baza podaj_e2e
```

Ostatni wynik: PHPUnit 118 testów OK, JS 38/38, E2E 2/2.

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

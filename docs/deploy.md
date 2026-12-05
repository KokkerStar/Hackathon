# Wdrożenie

Aplikacja to statyczny frontend (`public/`) + API w czystym PHP (`public/api/index.php`) + MySQL. Nie ma kroku budowania frontendu.

> **Wdrożenie na serwer produkcyjny jest krokiem ręcznym.** W repozytorium nie ma skryptu ani danych dostępowych do hostingu. Poniższa instrukcja została sprawdzona lokalnie (patrz „Weryfikacja lokalna”), ale nie na prawdziwym hostingu.

> Uruchomienie lokalne (Docker albo PHP + MySQL na komputerze) opisuje [uruchomienie-lokalne.md](uruchomienie-lokalne.md). Ten plik dotyczy wdrożenia na serwer.

## Wymagania

- PHP >= 8.2 z rozszerzeniami `pdo_mysql` i `mbstring`
- MySQL >= 8.0.16 (schemat używa ograniczeń `CHECK`, wcześniej MySQL je ignoruje); kodowanie `utf8mb4`, collation `utf8mb4_polish_ci`
- Composer (lokalnie lub na serwerze)
- Apache z `mod_rewrite` i `AllowOverride All` (dla `public/api/.htaccess`) albo nginx z odpowiednikiem reguły (niżej)

## Kroki

1. Pobierz kod i zainstaluj zależności produkcyjne:
   ```
   composer install --no-dev --optimize-autoloader
   ```
2. Utwórz użytkownika i pustą bazę MySQL (albo pozwól skryptowi utworzyć bazę – użytkownik musi mieć `CREATE`).
3. Skopiuj `.env.example` do `.env` i uzupełnij:
   ```
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_NAME=swapit
   DB_USER=swapit
   DB_PASS=<hasło>
   ```
   Zmienne środowiskowe o tych samych nazwach mają pierwszeństwo przed `.env`.
4. Zastosuj migracje:
   ```
   php database/migrate.php
   ```
   Flagi: `--seed` (wczytuje kategorie, miasta i dane demo), `--fresh` (kasuje bazę i tworzy od nowa), `--db=NAZWA` (inna baza niż z konfiguracji).
5. Skieruj docroot serwera WWW na katalog `public/`.

## Hosting współdzielony

- **Docroot musi wskazywać na `public/`**, a nie na główny katalog projektu. Dzięki temu `src/`, `vendor/`, `database/` i `.env` nie są dostępne z sieci.
- `.env` jest szukany w **głównym katalogu projektu** (`src/Support/Db.php`: dwa poziomy nad `src/Support`, czyli obok `composer.json`), czyli poza docrootem. Jeśli host wymusza docroot `public_html/`, wgraj projekt np. do `~/swapit/`, a zawartość `public/` do `public_html/` (lub zrób dowiązanie `public_html` → `~/swapit/public`). Ścieżki w `public/api/index.php` (`dirname(__DIR__, 2)`) zakładają, że `public/` leży wewnątrz katalogu projektu; przy rozdzieleniu katalogów popraw je ręcznie. Prostsza jest zmiana docrootu w panelu na `~/swapit/public`.
- Bez dostępu do SSH: uruchom `composer install --no-dev` lokalnie i wgraj `vendor/`; migracje można wykonać lokalnie, wskazując zdalną bazę w `.env`, albo zaimportować `database/migrations/*.sql` (a dla demo `database/seed/{categories,cities,demo}.sql`) przez phpMyAdmin, w tej kolejności.
- `public/api/.htaccess` kieruje każde żądanie niebędące plikiem do `public/api/index.php`. Na nginx odpowiednik: `location /api/ { try_files $uri /api/index.php?$query_string; }` z przekazaniem do PHP-FPM.

Wbudowany serwer `php -S` jest jednowątkowy i służy wyłącznie do rozwoju i demo, nie do produkcji.

## Lista kontrolna przed uruchomieniem

- [ ] HTTPS włączone dla całej domeny (przekierowanie z HTTP).
- [ ] Ciasteczko sesji `swapit_sid` ma flagę `Secure`: aplikacja ustawia ją automatycznie, gdy żądanie przyszło po HTTPS (`$_SERVER['HTTPS']`, `REQUEST_SCHEME=https` albo port 443; `SessionGuard::useSecureCookie`). Za proxy terminującym TLS ustaw `TRUST_PROXY=1`, wtedy brany jest pod uwagę `X-Forwarded-Proto`. Zmienne `TRUST_PROXY` i `SESSION_SECURE` czytane są wyłącznie ze środowiska procesu (nie z `.env`). `SESSION_SECURE=0|1` wymusza wartość (np. `0` dla demo po zwykłym HTTP w sieci lokalnej). Sprawdź w narzędziach przeglądarki, że po zalogowaniu ma `Secure`, `HttpOnly`, `SameSite=Lax`.
- [ ] `display_errors=0` (w `php.ini` albo `.user.ini`), `log_errors=1`. Nieobsłużone błędy API są logowane przez `error_log` i zwracają klientowi tylko `internal_error`.
- [ ] `.env` nie jest dostępny z sieci (sprawdź `https://domena/.env` → 404) i nie jest w repozytorium (jest w `.gitignore`).
- [ ] Użytkownik MySQL ma tylko uprawnienia do bazy aplikacji.
- [ ] Na produkcji **nie** uruchamiaj `--seed` ani `--fresh`.

## Uwagi znane z przeglądów

- **Reverse proxy / CDN:** limit prób logowania (5 nieudanych prób na parę e-mail + IP w oknie czasowym, tabela `login_attempts`) używa `$_SERVER['REMOTE_ADDR']`. Za reverse proxy jest to adres proxy, więc limit staje się wspólny dla wszystkich klientów dla danego e-maila: ktoś może zablokować logowanie cudzego konta, wysyłając błędne hasła. Aplikacja celowo nie ufa nagłówkowi `X-Forwarded-For` (łatwy do sfałszowania). Jeśli hosting używa proxy, skonfiguruj serwer (np. `mod_remoteip` w Apache, `real_ip_module` w nginx) tak, aby `REMOTE_ADDR` zawierał adres klienta.
- **`migrate.php --fresh` kasuje wszystkie dane** (`DROP DATABASE`). Używaj go wyłącznie na instancji demo.
- Dane demo zawierają konta `*@example.pl` z hasłem `demo1234`. Nie wczytuj ich do instancji, na której będą prawdziwi użytkownicy.

## Weryfikacja lokalna (przeprowadzona)

Na czystej kopii repozytorium (`git archive HEAD`, bez `vendor/` i `node_modules/`), PHP 8.3, MySQL 8.0:

```
composer install --no-dev                      # OK: autoload.php wygenerowany
php database/migrate.php --fresh --seed        # z .env wskazującym na bazę swapit_docs: migrated 001, 002; seeded categories, cities, demo
php -S 127.0.0.1:8099 -t public public/router.php
curl http://127.0.0.1:8099/                    # 200
curl "http://127.0.0.1:8099/api/listings?q=%C5%B9d%C5%BAb%C5%82o"   # zwraca ogłoszenie „…Źdźbło-projekt w ogrodzie”
```

Testy na tym samym kodzie: `vendor/bin/phpunit` – 134 testy OK; `npm run test:js` – 38/38; `npm run test:e2e` – 2/2 (przejście scenariusza na telefonie 390×844, własna baza `swapit_e2e`).

Test E2E na zdalnym adresie nie jest możliwy bez zmian: `playwright.config.mjs` sam uruchamia lokalny serwer i bazę.

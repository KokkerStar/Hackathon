# Uruchomienie lokalne – krok po kroku

Są dwa sposoby. **Polecany jest Docker**: nie trzeba instalować PHP ani MySQL, a wszystko jest skonfigurowane w repozytorium. Ścieżka bez Dockera jest niżej.

## Sposób A: Docker (polecany)

Sprawdzone 2026-12-05 na czystej kopii repozytorium (bez `vendor/` i bez `.env`).

### Wymagania
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows/macOS) albo Docker Engine z pluginem `compose` (Linux), uruchomiony.
- Wolne porty `8080` (aplikacja) i `3307` (MySQL z kontenera, na wypadek potrzeby podglądu bazy).

### Kroki
1. Pobierz repozytorium i wejdź do katalogu projektu:
   ```
   git clone https://github.com/KokkerStar/Hackathon.git
   cd Hackathon
   ```
2. Zbuduj i uruchom kontenery (za pierwszym razem trwa to kilka minut, bo pobierają się obrazy i instaluje się Composer):
   ```
   docker compose up -d --build
   ```
3. Poczekaj, aż kontener `web` skończy instalować zależności PHP. Postęp widać w logach (gotowe, gdy pojawi się `resuming normal operations`, wyjdź `Ctrl+C`):
   ```
   docker compose logs -f web
   ```
4. Utwórz tabele i wczytaj dane demo (to polecenie **kasuje** bazę `swapit` i zakłada ją od nowa, więc używaj go tylko przy pierwszym uruchomieniu albo gdy chcesz zresetować demo):
   ```
   docker compose exec web php database/migrate.php --fresh --seed
   ```
   Poprawny wynik kończy się liniami `seeded categories`, `seeded cities`, `seeded demo`.
5. Otwórz **http://localhost:8080/** w przeglądarce.
6. Zaloguj się kontem demo, np. `anna.kowalska@example.pl`, hasło `demo1234` (wszystkie konta demo są w `database/seed/demo.sql`), albo załóż nowe konto.

### Na co dzień
- Zatrzymanie: `docker compose down` (dane w bazie zostają w wolumenie).
- Ponowne uruchomienie: `docker compose up -d` (bez `--build` i bez migracji).
- Reset danych demo: krok 4.
- Pełne usunięcie razem z bazą: `docker compose down -v`.

### Najczęstsze problemy
- **„port is already allocated”** – port 8080 albo 3307 jest zajęty. Zmień lewą liczbę w `docker-compose.yml` (np. `"8081:80"`) i otwórz aplikację na tym porcie.
- **Strona pokazuje błąd 500 albo pustą tablicę zaraz po starcie** – Composer w kontenerze jeszcze się instaluje (krok 3) albo nie wykonano migracji (krok 4).
- **Windows: „swapit-entrypoint: not found”** – plik `docker/web/entrypoint.sh` dostał windowsowe końce linii. Repozytorium wymusza LF (`.gitattributes`); jeśli klonowano je wcześniej, wykonaj `git rm --cached -r . && git reset --hard` albo sklonuj ponownie, potem `docker compose up -d --build`.

## Sposób B: bez Dockera (PHP + MySQL na komputerze)

### Wymagania
- PHP 8.2 lub nowszy z rozszerzeniami `pdo_mysql` i `mbstring` (na Windows np. z XAMPP albo [windows.php.net](https://windows.php.net/download/); w `php.ini` odkomentuj `extension=pdo_mysql` i `extension=mbstring`).
- [Composer](https://getcomposer.org/).
- MySQL 8.0.16 lub nowszy (np. MySQL Community Server; MariaDB nie jest wspierana).

### Kroki
1. Utwórz użytkownika MySQL (jako `root`, np. w MySQL Workbench albo `mysql -u root -p`):
   ```sql
   CREATE USER 'swapit'@'localhost' IDENTIFIED BY 'swapit';
   GRANT ALL ON swapit.* TO 'swapit'@'localhost';
   GRANT ALL ON swapit_test.* TO 'swapit'@'localhost';
   GRANT ALL ON swapit_e2e.* TO 'swapit'@'localhost';
   GRANT ALL ON `swapit\_test\_%`.* TO 'swapit'@'localhost';
   ```
   Ostatni `GRANT` (wzorzec `swapit\_test\_%`) jest potrzebny testowi migracji cen, który tworzy tymczasową bazę `swapit_test_mig`. Docker tego nie wymaga do uruchomienia aplikacji. Jeśli chcesz odpalać testy PHP w kontenerze, nadaj najpierw uprawnienia użytkownikowi `swapit` (hasło roota z `docker-compose.yml` to `root`, użytkownik aplikacji ma host `%`):
   ```
   docker compose exec db mysql -uroot -proot -e "GRANT ALL ON \`swapit\\_test\\_%\`.* TO 'swapit'@'%'; GRANT ALL ON swapit_test.* TO 'swapit'@'%'; GRANT ALL ON swapit_e2e.* TO 'swapit'@'%'"
   ```
2. W katalogu projektu zainstaluj zależności i przygotuj konfigurację:
   ```
   composer install
   copy .env.example .env        (Windows)   |   cp .env.example .env   (macOS/Linux)
   ```
   `.env` domyślnie wskazuje `127.0.0.1:3306`, bazę `swapit`, użytkownika i hasło `swapit`. Zmień, jeśli Twój MySQL działa inaczej.
3. Utwórz bazę i dane demo:
   ```
   php database/migrate.php --fresh --seed
   ```
4. Uruchom wbudowany serwer PHP:
   ```
   php -S localhost:8080 -t public public/router.php
   ```
5. Otwórz **http://localhost:8080/** i zaloguj się kontem demo (`anna.kowalska@example.pl` / `demo1234`).

Serwer `php -S` obsługuje jedno żądanie naraz – wystarcza do pracy i pokazu, nie do produkcji.

## Pokaz na prawdziwym telefonie
Telefon musi być w tej samej sieci Wi-Fi co komputer. Otwórz `http://<IP-komputera>:8080/` (IP sprawdzisz poleceniem `ipconfig` na Windows albo `ip addr` na Linux). W sposobie B uruchom serwer na wszystkich interfejsach: `php -S 0.0.0.0:8080 -t public public/router.php`. Logowanie działa też po zwykłym HTTP. Jeśli zapora systemu blokuje port, zezwól na niego albo użyj emulacji telefonu w DevTools (390×844).

## Testy (opcjonalnie, wymaga sposobu B oraz Node 22)
```
php database/migrate.php --fresh --seed --db=swapit_test
vendor/bin/phpunit
npm install
npm run test:js
npx playwright install chromium     (tylko za pierwszym razem)
npm run test:e2e
```

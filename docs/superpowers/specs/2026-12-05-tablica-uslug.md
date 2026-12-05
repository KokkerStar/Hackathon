# Tablica usług – specyfikacja

Źródło: wymagania Dawida z 2026-12-05 (sekcje 1–3 przepisane wiernie). Sekcja 4 to decyzje doprecyzowujące,
podjęte przy planowaniu – każda oznaczona **[ZAŁ]** i łatwa do zmiany.

## 1. Opis
Aplikacja webowa łącząca ludzi w celu wymiany prostych usług. Działa jako dynamiczna tablica ogłoszeń,
na której użytkownicy mogą wystawiać oferty swoich umiejętności lub zgłaszać własne potrzeby.
Kontekst hackathonu: kategoria klasyczna „Nie marnuj – podaj dalej”.

## 2. Funkcje główne
1. **Tablica ogłoszeń i wyszukiwarka**
   - Przeglądanie ogłoszeń (podział na oferty i potrzeby).
   - Zaawansowana wyszukiwarka z filtrowaniem po lokalizacji, cenie, kategorii, czasie itp.
2. **System głosowania i pozycjonowania (łapki w górę / w dół)**
   - Pod każdym ogłoszeniem opcja reakcji (kciuk w górę / kciuk w dół).
   - Pozycja ogłoszenia na tablicy zależy od liczby głosów (więcej łapek w górę – wyżej; więcej w dół – niżej).
3. **Przejmowanie zleceń**
   - Użytkownik może przejąć zlecenie/usługę lub odpowiedzieć na potrzebę innego użytkownika.
   - Po przejęciu ogłoszenie automatycznie znika z aktywnej tablicy.

## 3. Technologia
- Frontend: HTML, CSS, JavaScript (w pełni responsywny, mobile-first).
- Backend / API: PHP (autorskie API).
- Baza danych: MySQL.

## 4. Decyzje doprecyzowujące [ZAŁ]
- **Nazwa robocza:** „Podaj Dalej”.
- **Bez frameworków:** czysty PHP 8.2+ (PDO, bez frameworka), czysty JS (moduły ES, bez bundlera), czysty CSS. Composer tylko do autoloadu i PHPUnit.
- **Konta:** rejestracja e-mail + hasło, sesja PHP w ciasteczku HttpOnly + token CSRF. Przeglądanie i wyszukiwanie bez logowania; głosowanie, dodawanie i przejmowanie wymagają logowania.
- **Głos:** jeden na użytkownika na ogłoszenie; ponowne kliknięcie tej samej łapki cofa głos, kliknięcie przeciwnej zmienia go. Nie można głosować na własne ani nieaktywne ogłoszenie.
- **Pozycja na tablicy:** domyślne sortowanie „Popularne” = `upvotes − downvotes` malejąco, remis → nowsze wyżej. Dodatkowe sortowania: najnowsze, najbliżej, cena rosnąco/malejąco.
- **Cena:** typ `free` (za darmo), `exchange` (wymiana / przysługa za przysługę), `fixed` (kwota), `negotiable` (do negocjacji, kwota opcjonalna). Kwoty w PLN.
- **Lokalizacja:** miasto z listy (tabela `cities` z ~50 największymi miastami Polski i ich współrzędnymi) – bez zewnętrznego geokodowania. Filtr „w promieniu X km” od wybranego miasta lub od GPS przeglądarki.
- **Czas:** ogłoszenie ma opcjonalny przedział dostępności `available_from`–`available_to`; filtr pokazuje ogłoszenia, których przedział nachodzi na wybrany.
- **Przejęcie:** zapisuje kto i kiedy przejął (+ opcjonalna wiadomość do autora), status `taken`; obie strony widzą przejęcie w „Moje”; autor widzi e-mail przejmującego, by się skontaktować. Przejęcie jest atomowe – wygrywa pierwszy.
- **Hosting:** dowolny serwer PHP + MySQL (lokalnie Docker Compose).

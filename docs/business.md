# Model biznesowy

Pozycje oznaczone **[ZAŁ]** to założenia, nie zmierzone dane.

## Problem i odbiorcy

- Sąsiedzi, seniorzy, studenci i małe firmy usługowe mają wolny czas i umiejętności, a jednocześnie nie mają prostego miejsca, by je zaoferować lokalnie. Ogólne portale ogłoszeniowe są zbyt szerokie, grupy w mediach społecznościowych nieuporządkowane. **[ZAŁ]**
- Pierwszy segment: małe miasta i osiedla, gdzie zaufanie lokalne jest ważniejsze niż zasięg. **[ZAŁ]**

## Źródła przychodu

1. **Wyróżnione ogłoszenia** – płatne podbicie na górze tablicy w wybranym mieście/kategorii na kilka dni. Mikropłatność, bez abonamentu. **[ZAŁ: kilka–kilkanaście zł za wyróżnienie]**
2. **Abonament dla małych firm usługowych** – profil firmowy, więcej aktywnych ogłoszeń naraz, statystyki wyświetleń i przyjęć. **[ZAŁ: ok. 29–49 zł/mies.]** Konta prywatne pozostają bezpłatne.
3. **Partnerstwa z gminami i bankami czasu** – wersja „white label” tablicy dla gminy lub organizacji wymiany usług (opłata roczna lub licencja); banki i ubezpieczyciele jako sponsorzy lokalnych tablic w ramach działań społecznych. **[ZAŁ]**

## Swapcoiny jako pętla zaangażowania

Swapcoiny (SC, 1 PLN = 13 SC) to wewnętrzna waluta: 100 SC na start, zadania tygodniowe (m.in. „Skorzystaj z 1 oferty”) i 150 SC za polecenie, wypłacane, gdy polecona osoba zakończy pierwszą płatną transakcję z kimś innym niż polecający lub inna osoba z jego kodem. SC zdobywa się więc za realne wymiany, a nie za samo dodawanie ogłoszeń (brak nagrody za wystawienie i brak bonusu za realizację). Dają powód, by wracać (zadania co tydzień), by zapraszać znajomych i by kończyć zlecenia (wykonawca dostaje cenę), a saldo jest zawsze zgodne z księgą transakcji. **[ZAŁ: pętla zwiększa retencję i liczbę ogłoszeń]**

Możliwa monetyzacja na tej podstawie (niezaimplementowana):
- **Pakiety SC** – zakup monet za PLN po kursie 13 SC za 1 zł, np. z niewielkim bonusem przy większych pakietach. **[ZAŁ]**
- **Promowanie ogłoszeń za SC** – wyróżnienie na górze tablicy opłacane Swapcoinami zamiast gotówką; SC „wychodzą” z obiegu, a zarabiający SC mogą je wydać na widoczność. **[ZAŁ]**
- **Partnerzy lokalni** – firmy i gminy fundują nagrody lub honorują SC (zniżki, usługi), co daje SC realną wartość i kanał pozyskiwania użytkowników. **[ZAŁ]**

## Dlaczego to może działać

- Niski próg wejścia: ogłoszenie i przyjęcie w kilku klikach, bez płatności między użytkownikami.
- Mechanizm łapek sortuje tablicę bez moderatora, co obniża koszt obsługi. **[ZAŁ]**
- Przyjęcie usuwa ogłoszenie z tablicy, więc tablica nie zapełnia się nieaktualnymi pozycjami.
- Architektura (czyste API + statyczny frontend) pozwala dołożyć aplikację mobilną bez przepisywania backendu.

## Rozwój

| Etap | Zakres |
|---|---|
| Teraz (MVP) | Ogłoszenia (ofertę/potrzebę), wyszukiwarka i filtry, głosowanie, przyjęcie z kontaktem, konta, Swapcoiny (portfel, zadania, polecenia po pierwszej płatnej transakcji, realizacja) |
| Następnie | Oceny po wykonaniu zlecenia (zaufanie), powiadomienia e-mail o przyjęciu, zgłaszanie nadużyć i moderacja |
| Później | Czat w aplikacji (dziś kontakt przez e-mail/dane autora), powiadomienia push, aplikacja mobilna na tym samym API |
| Skala | Pakiety SC, promowanie za SC, wyróżnienia i abonament, partnerzy lokalni, panel dla gmin, integracje z bankami czasu |

## Ryzyka

- **Efekt sieciowy:** pusta tablica nie przyciąga użytkowników. Plan: start lokalny w jednym mieście, wstępne wypełnienie ogłoszeniami przez partnera (gmina, organizacja). **[ZAŁ]**
- **Bezpieczeństwo i zaufanie:** spotkania z nieznajomymi. Plan: oceny, zgłaszanie nadużyć, weryfikacja e-mail/telefonu.
- **Prawo:** płatne usługi między osobami mogą oznaczać działalność gospodarczą i podatki; RODO przy danych kontaktowych (dziś widoczne dopiero po przyjęciu). Wymaga konsultacji prawnej. **[ZAŁ]**
- **Monetyzacja:** użytkownicy mogą nie płacić za wyróżnienia w małych miastach; abonament dla firm jest bardziej przewidywalny, ale wymaga ich pozyskania. **[ZAŁ]**
- **Nadużycia poleceń:** bez weryfikacji tożsamości jedna osoba może założyć kilka kont; reguły (tylko płatna transakcja, kontrahent spoza kręgu polecającego, limit 10 miesięcznie) ograniczają farmienie bonusów, ale go nie eliminują.
- **Techniczne:** limit logowania zależny od `REMOTE_ADDR` (patrz `docs/deploy.md`), brak kolejki zadań dla powiadomień.

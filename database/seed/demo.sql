SET NAMES utf8mb4;
INSERT INTO users (email, password_hash, display_name, city_id, created_at) VALUES
('anna.kowalska@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Anna Kowalska', 1, NOW() - INTERVAL 30 DAY),
('piotr.nowak@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Piotr Nowak', 2, NOW() - INTERVAL 29 DAY),
('marta.wisniewska@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Marta Wiśniewska', 3, NOW() - INTERVAL 28 DAY),
('tomasz.zielinski@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Tomasz Zieliński', 4, NOW() - INTERVAL 27 DAY),
('kasia.lewandowska@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Kasia Lewandowska', 5, NOW() - INTERVAL 26 DAY),
('michal.kaminski@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Michał Kamiński', 6, NOW() - INTERVAL 25 DAY),
('ola.wojcik@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Ola Wójcik', 1, NOW() - INTERVAL 24 DAY),
('jan.krawczyk@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Jan Krawczyk', 2, NOW() - INTERVAL 23 DAY),
('ewa.mazur@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Ewa Mazur', 4, NOW() - INTERVAL 22 DAY),
('bartek.dudek@example.pl', '$2y$10$sC9cVP4UgSW3Jr2RgJKEP..BqWtXezL3WMVvCO3Hd3jtNVK7UQ3i2', 'Bartek Dudek', 6, NOW() - INTERVAL 21 DAY);
INSERT INTO listings (user_id, type, category_id, title, description, price_type, price_amount, city_id, lat, lng, available_from, available_to, status, created_at) VALUES
(4, 'offer', 3, 'Sadzenie roślin i projekt rabat', 'Projektuję i sadzę rabaty z roślin dobranych do nasłonecznienia i gleby. Chętnie doradzę, co posadzić, żeby ogród cieszył przez cały sezon.', 'exchange', NULL, 1, 52.2297, 21.0122, '2026-12-01', '2026-12-09', 'active', NOW() - INTERVAL 15319 MINUTE),
(10, 'offer', 10, 'Robienie zakupów dla seniorów', 'Robię zakupy dla starszych sąsiadów i dostarczam je pod drzwi. Wystarczy lista, resztą się zajmę.', 'fixed', 520, 1, 52.2297, 21.0122, NULL, NULL, 'active', NOW() - INTERVAL 6761 MINUTE),
(1, 'offer', 3, 'Koszenie trawników i przycinanie żywopłotów', 'Koszę trawniki i przycinam żywopłoty w domach jednorodzinnych, mam własną kosiarkę i sekator. Po pracy sprzątam skoszoną trawę i ścięte gałęzie.', 'fixed', 2600, 1, 52.2297, 21.0122, NULL, NULL, 'active', NOW() - INTERVAL 15096 MINUTE),
(10, 'offer', 9, 'Domowe obiady na zamówienie', 'Gotuję domowe obiady ze świeżych składników, także w wersji wegetariańskiej. Zamówienia przyjmuję dzień wcześniej, odbiór osobisty.', 'fixed', 390, 4, 51.1079, 17.0385, NULL, NULL, 'active', NOW() - INTERVAL 12490 MINUTE),
(1, 'offer', 11, 'Strzyżenie i koloryzacja w domu', 'Strzygę i koloryzuję włosy u klientów w ich domach, przywożę wszystkie kosmetyki. Miła atmosfera i dokładna konsultacja kolorystyczna.', 'fixed', 1560, 3, 51.7592, 19.456, '2026-12-13', '2027-01-07', 'active', NOW()),
(3, 'need', 11, 'Szukam fryzjera na dojazd do domu', 'Szukam fryzjera, który dojedzie do mnie do domu i zrobi strzyżenie oraz delikatne cieniowanie. Termin najlepiej po południu.', 'fixed', 650, 6, 54.352, 18.6466, NULL, NULL, 'active', NOW() - INTERVAL 6267 MINUTE),
(7, 'offer', 7, 'Wyprowadzanie psów na spacery', 'Chętnie wyprowadzę Twojego psa na spacer, także w czasie, gdy jesteś w pracy. Mam doświadczenie z większymi i mniejszymi rasami.', 'free', NULL, 4, 51.1079, 17.0385, '2026-12-18', '2027-01-07', 'active', NOW() - INTERVAL 6641 MINUTE),
(7, 'offer', 4, 'Lekcje angielskiego dla dorosłych', 'Prowadzę lekcje angielskiego dla dorosłych, od podstaw po konwersacje. Dopasuję tempo i materiały do Twoich celów.', 'negotiable', NULL, 6, 54.352, 18.6466, NULL, NULL, 'active', NOW() - INTERVAL 5929 MINUTE),
(3, 'offer', 1, 'Sprzątanie mieszkań po remoncie', 'Sprzątam mieszkania po remoncie: pył, resztki farby, mycie okien i podłóg. Przynoszę własne środki i sprzęt.', 'exchange', NULL, 3, 51.7592, 19.456, '2026-12-19', '2027-01-02', 'active', NOW() - INTERVAL 12097 MINUTE),
(3, 'need', 4, 'Potrzebuję nauczyciela niemieckiego', 'Szukam nauczyciela niemieckiego na poziomie średnio zaawansowanym, najlepiej do rozmów raz w tygodniu. Mogę się spotkać lub uczyć online.', 'exchange', NULL, 4, 51.1079, 17.0385, '2026-12-05', '2027-01-09', 'active', NOW() - INTERVAL 28701 MINUTE),
(8, 'need', 5, 'Potrzebuję pomocy z konfiguracją routera', 'Potrzebuję pomocy z konfiguracją nowego routera i podłączeniem drukarki do sieci. Zajmie to pewnie godzinę lub dwie.', 'fixed', 1300, 6, 54.352, 18.6466, '2026-12-13', '2026-12-22', 'active', NOW() - INTERVAL 22899 MINUTE),
(1, 'offer', 3, 'Porządkowanie ogrodu na zimę', 'Porządkuję ogrody przed zimą: grabię liście, przycinam krzewy i zabezpieczam rośliny. Chętnie wrócę do tego jesienią.', 'negotiable', NULL, 6, 54.352, 18.6466, '2026-12-04', '2026-12-28', 'closed', NOW() - INTERVAL 27467 MINUTE),
(1, 'need', 2, 'Potrzebuję hydraulika na już', 'Pilnie potrzebuję hydraulika do usunięcia nieszczelności pod zlewem. Mogę być w domu o dowolnej porze dnia.', 'fixed', 1040, 1, 52.2297, 21.0122, NULL, '2027-01-07', 'active', NOW() - INTERVAL 9897 MINUTE),
(3, 'need', 6, 'Potrzebuję opieki nad dzieckiem w weekend', 'Potrzebuję kogoś zaufanego do opieki nad moim dzieckiem w sobotę i niedzielę. Chodzi o kilka godzin dziennie.', 'negotiable', NULL, 2, 50.0647, 19.945, NULL, '2027-01-20', 'active', NOW() - INTERVAL 4556 MINUTE),
(8, 'need', 12, 'Potrzebuję pomocy z wypełnieniem dokumentów', 'Potrzebuję pomocy z wypełnieniem urzędowych dokumentów i wniosków. Zależy mi na spokojnym wytłumaczeniu, co i gdzie wpisać.', 'exchange', NULL, 3, 51.7592, 19.456, '2026-12-24', '2027-01-17', 'active', NOW() - INTERVAL 12500 MINUTE),
(9, 'offer', 11, 'Manicure i pedicure', 'Wykonuję manicure hybrydowy i pedicure w domowym zaciszu, używam sprawdzonych produktów. Pracuję w ustalonych godzinach.', 'negotiable', NULL, 4, 51.1079, 17.0385, '2026-12-05', '2026-12-09', 'closed', NOW() - INTERVAL 23650 MINUTE),
(5, 'offer', 5, 'Pomoc z telefonem i aplikacjami dla seniorów', 'Pomagam seniorom w obsłudze telefonu, wiadomości i aplikacji bankowych. Tłumaczę cierpliwie i krok po kroku.', 'negotiable', NULL, 5, 52.4064, 16.9252, '2026-12-08', '2027-01-12', 'active', NOW() - INTERVAL 15703 MINUTE),
(10, 'need', 8, 'Potrzebuję pomocy przy przeprowadzce w weekend', 'Potrzebuję pomocy przy przeprowadzce w weekend: noszenie kartonów i mebli. Wystarczą dwie osoby na kilka godzin.', 'negotiable', NULL, 2, 50.0647, 19.945, NULL, NULL, 'active', NOW() - INTERVAL 10489 MINUTE),
(6, 'offer', 5, 'Tworzenie prostych stron internetowych', 'Tworzę proste strony internetowe dla małych firm i organizacji, od projektu po publikację. Pokażę przykłady poprzednich realizacji.', 'fixed', 1560, 1, 52.2297, 21.0122, '2026-12-23', '2027-01-17', 'active', NOW() - INTERVAL 20875 MINUTE),
(2, 'offer', 10, 'Zakupy spożywcze z dowozem', 'Robię zakupy spożywcze i dowożę je pod wskazany adres. Dowóz zwykle tego samego dnia.', 'exchange', NULL, 2, 50.0647, 19.945, '2026-12-07', '2027-01-09', 'taken', NOW() - INTERVAL 28609 MINUTE),
(8, 'need', 4, 'Szukam korepetycji z fizyki', 'Szukam korepetycji z fizyki na poziomie liceum, głównie mechanika i elektryczność. Zajęcia raz lub dwa razy w tygodniu.', 'fixed', 390, 3, 51.7592, 19.456, NULL, NULL, 'active', NOW() - INTERVAL 5115 MINUTE),
(8, 'offer', 7, 'Opieka nad kotem podczas wyjazdu', 'Zaopiekuję się Twoim kotem, gdy wyjedziesz: karmienie, czyszczenie kuwety i trochę zabawy. Wysyłam zdjęcia z każdej wizyty.', 'fixed', 1040, 4, 51.1079, 17.0385, '2026-12-24', '2027-01-21', 'active', NOW() - INTERVAL 20982 MINUTE),
(3, 'need', 6, 'Szukam niani na kilka godzin w tygodniu', 'Szukam niani na kilka godzin w tygodniu do opieki nad dzieckiem w wieku przedszkolnym. Najlepiej po południu.', 'free', NULL, 5, 52.4064, 16.9252, '2026-12-15', '2026-12-27', 'active', NOW() - INTERVAL 28580 MINUTE),
(6, 'offer', 9, 'Gotowanie na wynos dla seniorów', 'Gotuję zdrowe, smaczne obiady na wynos z myślą o seniorach, bez nadmiaru soli..', 'fixed', 260, 6, 54.352, 18.6466, '2026-12-24', '2027-01-02', 'taken', NOW() - INTERVAL 23325 MINUTE),
(4, 'offer', 10, 'Odbiór paczek i załatwianie spraw w urzędach', 'Odbiorę za Ciebie paczki i załatwię drobne sprawy w urzędach oraz na poczcie. Dojeżdżam po całym mieście.', 'free', NULL, 2, 50.0647, 19.945, '2026-12-17', '2027-01-04', 'active', NOW() - INTERVAL 26587 MINUTE),
(9, 'need', 12, 'Szukam kogoś do pomocy przy Źdźbło-projekt w ogrodzie', 'Szukam kogoś do pomocy przy projekcie Źdźbło w ogrodzie: zakładanie grządek i kompostownika. Zapewniam narzędzia i poczęstunek.', 'free', NULL, 2, 50.0647, 19.945, NULL, NULL, 'active', NOW() - INTERVAL 16778 MINUTE),
(9, 'offer', 12, 'Pomoc w tłumaczeniu dokumentów', 'Tłumaczę dokumenty między polskim a angielskim, także zwykłe pisma i podania. Zrobię to rzetelnie i bez pośpiechu.', 'free', NULL, 3, 51.7592, 19.456, '2026-12-15', '2026-12-29', 'active', NOW() - INTERVAL 27368 MINUTE),
(3, 'need', 10, 'Potrzebuję kogoś do odbioru paczki', 'Potrzebuję kogoś do odbioru paczki z punktu i dostarczenia jej pod mój adres. Paczka jest niewielka.', 'fixed', 390, 4, 51.1079, 17.0385, '2026-12-11', '2027-01-13', 'active', NOW() - INTERVAL 5467 MINUTE),
(4, 'offer', 4, 'Pomoc w nauce programowania', 'Uczę podstaw programowania od zera: zmienne, pętle, pierwsze małe projekty. Spotkania na żywo lub przez internet.', 'free', NULL, 5, 52.4064, 16.9252, '2026-12-15', '2026-12-19', 'active', NOW() - INTERVAL 3787 MINUTE),
(10, 'offer', 1, 'Pranie dywanów i tapicerki', 'Piorę dywany i tapicerkę meblową specjalistycznym sprzętem..', 'negotiable', 65, 5, 52.4064, 16.9252, '2026-12-18', '2027-01-20', 'taken', NOW() - INTERVAL 23547 MINUTE),
(9, 'need', 8, 'Szukam transportu pralki', 'Szukam transportu pralki z mieszkania na parterze do nowego lokum w obrębie miasta. Potrzebna pomoc przy znoszeniu.', 'negotiable', NULL, 2, 50.0647, 19.945, '2026-12-04', '2027-01-01', 'active', NOW() - INTERVAL 20807 MINUTE),
(4, 'need', 7, 'Szukam opieki dla psa na święta', 'Szukam opieki dla psa na czas świąt, kilka dni u opiekuna lub w naszym domu. Pies jest spokojny i lubi spacery.', 'exchange', NULL, 2, 50.0647, 19.945, '2026-12-04', '2026-12-16', 'active', NOW() - INTERVAL 16132 MINUTE),
(3, 'offer', 12, 'Fotografia okolicznościowa', 'Wykonuję zdjęcia okolicznościowe: urodziny, chrzciny i spotkania rodzinne. Zdjęcia dostarczam w galerii online.', 'fixed', 390, 2, 50.0647, 19.945, '2026-12-16', '2026-12-29', 'active', NOW() - INTERVAL 10410 MINUTE),
(9, 'offer', 8, 'Pomoc przy przeprowadzce', 'Pomagam przy przeprowadzkach: noszenie, pakowanie i rozkładanie mebli. Pracuję sprawnie i ostrożnie.', 'fixed', 1040, 4, 51.1079, 17.0385, '2026-12-24', '2027-01-19', 'active', NOW() - INTERVAL 692 MINUTE),
(8, 'need', 3, 'Potrzebuję kogoś do przycięcia drzew owocowych', 'Potrzebuję kogoś z doświadczeniem do przycięcia drzew owocowych w moim sadzie. Zależy mi na dobrej technice cięcia.', 'exchange', NULL, 4, 51.1079, 17.0385, NULL, '2027-01-21', 'active', NOW() - INTERVAL 3111 MINUTE),
(2, 'offer', 2, 'Naprawa cieknącego kranu', 'Naprawiam cieknące krany i uszczelki, wymieniam baterie. Dojeżdżam z własnymi narzędziami i częściami.', 'exchange', NULL, 6, 54.352, 18.6466, NULL, NULL, 'active', NOW() - INTERVAL 7753 MINUTE),
(7, 'need', 10, 'Szukam pomocy w cotygodniowych zakupach', 'Szukam pomocy w cotygodniowych zakupach, bo mam problem z poruszaniem się. Lista zakupów zawsze z góry.', 'negotiable', NULL, 6, 54.352, 18.6466, '2026-12-05', '2027-01-09', 'active', NOW() - INTERVAL 26932 MINUTE),
(2, 'need', 9, 'Szukam kogoś do przygotowania świątecznych potraw', 'Szukam kogoś do przygotowania świątecznych potraw dla rodziny: barszcz, pierogi i sałatki..', 'fixed', 130, 2, 50.0647, 19.945, '2026-12-03', '2026-12-23', 'taken', NOW() - INTERVAL 1299 MINUTE),
(5, 'offer', 8, 'Transport mebli busem', 'Przewożę meble i większe przedmioty swoim busem po okolicy. Pomogę załadować i rozładować.', 'negotiable', NULL, 3, 51.7592, 19.456, '2026-12-04', '2027-01-05', 'active', NOW() - INTERVAL 694 MINUTE),
(5, 'need', 9, 'Potrzebuję cateringu na małe przyjęcie', 'Potrzebuję cateringu na małe przyjęcie dla około dziesięciu osób. Mile widziane propozycje menu i cen.', 'free', NULL, 4, 51.1079, 17.0385, NULL, '2027-01-08', 'active', NOW() - INTERVAL 7736 MINUTE),
(3, 'offer', 4, 'Korepetycje z matematyki dla liceum', 'Prowadzę korepetycje z matematyki dla licealistów, także przed maturą. Tłumaczę prosto i dużo ćwiczymy.', 'exchange', NULL, 5, 52.4064, 16.9252, '2026-12-25', '2027-01-10', 'active', NOW() - INTERVAL 13872 MINUTE),
(5, 'need', 11, 'Potrzebuję makijażu na wesele', 'Potrzebuję makijażu na wesele koleżanki, w sobotę rano. Zależy mi na delikatnym, trwałym efekcie.', 'free', NULL, 6, 54.352, 18.6466, '2026-12-01', '2026-12-05', 'active', NOW() - INTERVAL 24168 MINUTE),
(9, 'offer', 6, 'Odbiór dzieci ze szkoły', 'Odbieram dzieci ze szkoły i bezpiecznie odprowadzam do domu lub na zajęcia. Mogę regularnie, w ustalone dni.', 'negotiable', NULL, 1, 52.2297, 21.0122, '2026-12-21', '2027-01-20', 'active', NOW() - INTERVAL 22718 MINUTE),
(9, 'offer', 6, 'Wieczorna opieka nad maluchem', 'Zajmę się maluchem wieczorami: kolacja, kąpiel i czytanie bajek. Mam doświadczenie z dziećmi od roku wzwyż.', 'exchange', NULL, 2, 50.0647, 19.945, '2026-12-07', '2026-12-18', 'active', NOW() - INTERVAL 17991 MINUTE),
(3, 'offer', 2, 'Drobne naprawy domowe', 'Wykonuję drobne naprawy domowe: wieszanie lamp, regulacja drzwi, uszczelnianie okien. Przychodzę z własnymi narzędziami.', 'fixed', 780, 3, 51.7592, 19.456, '2026-12-02', '2026-12-10', 'active', NOW() - INTERVAL 18316 MINUTE),
(10, 'offer', 1, 'Mycie okien w domu i bloku', 'Myję okna w domach i blokach, także te trudno dostępne. Zostawiam czyste szyby bez smug.', 'exchange', NULL, 4, 51.1079, 17.0385, '2026-12-06', '2026-12-26', 'active', NOW() - INTERVAL 20167 MINUTE),
(6, 'need', 3, 'Szukam pomocy w ogrodzie działkowym', 'Szukam pomocy w ogrodzie działkowym: plewienie, przekopanie grządek i przycinanie krzewów. Chętnie podzielę się plonami.', 'exchange', NULL, 5, 52.4064, 16.9252, '2026-12-10', '2026-12-26', 'active', NOW() - INTERVAL 16214 MINUTE),
(6, 'offer', 7, 'Pensjonat domowy dla psów', 'Prowadzę domowy pensjonat dla psów, w którym zwierzaki mają dużo ruchu i uwagi. Zdjęcia i informacje na bieżąco.', 'fixed', 1950, 6, 54.352, 18.6466, NULL, '2027-01-12', 'active', NOW() - INTERVAL 23050 MINUTE),
(5, 'offer', 12, 'Szycie i drobne przeróbki ubrań', 'Szyję i robię drobne przeróbki ubrań: skracanie, zwężanie i wymiana zamków. Zwykle gotowe w kilka dni.', 'exchange', NULL, 2, 50.0647, 19.945, '2026-12-01', '2026-12-23', 'active', NOW() - INTERVAL 14249 MINUTE),
(2, 'offer', 8, 'Dowóz zakupów większym autem', 'Dowożę większe zakupy swoim autem, na przykład dla rodzin lub seniorów. Mogę zanieść do mieszkania.', 'fixed', 520, 2, 50.0647, 19.945, NULL, '2027-01-27', 'active', NOW() - INTERVAL 28157 MINUTE),
(8, 'need', 5, 'Szukam kogoś do reinstalacji Windowsa', 'Szukam kogoś do reinstalacji Windowsa na starszym laptopie i przeniesienia plików. Zależy mi na szybkim terminie.', 'fixed', 130, 3, 51.7592, 19.456, '2026-12-23', '2027-01-27', 'active', NOW() - INTERVAL 19755 MINUTE),
(9, 'offer', 2, 'Montaż mebli z IKEA', 'Montuję meble z IKEA i innych sklepów, szybko i bez uszkodzeń. Mam własne narzędzia.', 'negotiable', NULL, 5, 52.4064, 16.9252, NULL, NULL, 'active', NOW() - INTERVAL 27236 MINUTE),
(2, 'need', 7, 'Potrzebuję kogoś do karmienia kota', 'Potrzebuję kogoś do karmienia mojego kota, gdy będę poza domem kilka dni. Klucze zostawię w umówionym miejscu.', 'free', NULL, 5, 52.4064, 16.9252, '2026-12-04', '2026-12-31', 'active', NOW() - INTERVAL 21303 MINUTE),
(1, 'offer', 11, 'Makijaż okolicznościowy', 'Wykonuję makijaż okolicznościowy na śluby, studniówki i inne uroczystości. Dobieram go do stroju i urody.', 'fixed', 1560, 6, 54.352, 18.6466, '2026-12-15', '2026-12-22', 'active', NOW() - INTERVAL 24136 MINUTE),
(9, 'need', 1, 'Potrzebuję kogoś do sprzątania raz w tygodniu', 'Potrzebuję kogoś do sprzątania mieszkania raz w tygodniu, około trzech godzin. Najlepiej stała współpraca.', 'fixed', 780, 1, 52.2297, 21.0122, NULL, NULL, 'closed', NOW() - INTERVAL 12000 MINUTE),
(4, 'need', 1, 'Szukam pomocy przy generalnych porządkach', 'Szukam pomocy przy generalnych porządkach przed świętami: okna, szafy i kuchnia. Wystarczy jeden dzień.', 'fixed', 1300, 4, 51.1079, 17.0385, '2026-12-22', '2027-01-12', 'active', NOW() - INTERVAL 2703 MINUTE),
(2, 'offer', 9, 'Pieczenie ciast i tortów', 'Piekę ciasta i torty na urodziny i święta, także bezglutenowe. Zamówienia przyjmuję z kilkudniowym wyprzedzeniem.', 'exchange', NULL, 3, 51.7592, 19.456, NULL, '2027-01-27', 'active', NOW() - INTERVAL 14232 MINUTE),
(1, 'offer', 6, 'Opieka nad dziećmi popołudniami', 'Zajmuję się dziećmi popołudniami po szkole i przedszkolu: obiad, lekcje i zabawa. Mam doświadczenie i referencje.', 'fixed', 390, 4, 51.1079, 17.0385, NULL, '2027-01-26', 'active', NOW() - INTERVAL 22195 MINUTE),
(8, 'need', 2, 'Szukam kogoś do powieszenia półek', 'Szukam kogoś do powieszenia kilku półek i luster w mieszkaniu. Potrzebna wiertarka i poziomica.', 'fixed', 1950, 5, 52.4064, 16.9252, '2026-12-03', '2027-01-05', 'active', NOW() - INTERVAL 593 MINUTE),
(2, 'offer', 5, 'Naprawa i konfiguracja komputerów', 'Naprawiam i konfiguruję komputery: czyszczenie, wymiana dysku i instalacja programów. Doradzam też przy zakupie sprzętu.', 'negotiable', NULL, 4, 51.1079, 17.0385, '2026-12-07', '2026-12-14', 'taken', NOW() - INTERVAL 26104 MINUTE);
INSERT INTO votes (user_id, listing_id, value) VALUES
(6, 1, -1),
(7, 1, -1),
(2, 1, -1),
(10, 1, 1),
(9, 1, 1),
(3, 1, -1),
(1, 1, -1),
(8, 1, -1),
(6, 2, 1),
(7, 2, 1),
(3, 2, 1),
(1, 2, -1),
(8, 2, 1),
(9, 2, 1),
(6, 3, -1),
(7, 3, -1),
(2, 3, 1),
(5, 3, -1),
(2, 5, -1),
(5, 6, 1),
(6, 6, 1),
(1, 7, 1),
(8, 7, -1),
(5, 7, 1),
(9, 7, -1),
(2, 7, -1),
(10, 7, 1),
(3, 8, 1),
(10, 8, -1),
(4, 8, 1),
(8, 8, 1),
(9, 8, 1),
(5, 8, 1),
(2, 8, 1),
(6, 8, 1),
(5, 9, 1),
(5, 10, 1),
(9, 10, 1),
(4, 10, -1),
(10, 10, 1),
(7, 10, 1),
(2, 10, -1),
(8, 10, 1),
(1, 10, 1),
(7, 11, 1),
(4, 11, -1),
(9, 11, 1),
(3, 11, -1),
(6, 11, -1),
(1, 11, -1),
(6, 12, -1),
(9, 13, 1),
(8, 13, -1),
(4, 13, -1),
(2, 13, -1),
(3, 13, 1),
(7, 13, 1),
(9, 14, -1),
(5, 14, -1),
(8, 14, -1),
(1, 14, -1),
(2, 14, -1),
(6, 14, -1),
(7, 14, -1),
(4, 16, 1),
(1, 16, 1),
(10, 17, 1),
(8, 17, 1),
(7, 17, -1),
(1, 17, 1),
(1, 18, 1),
(9, 18, 1),
(5, 18, -1),
(9, 19, -1),
(4, 19, -1),
(5, 19, -1),
(9, 21, 1),
(7, 21, 1),
(1, 21, -1),
(1, 22, 1),
(6, 22, 1),
(9, 22, -1),
(4, 22, 1),
(3, 22, 1),
(7, 22, 1),
(10, 22, 1),
(9, 23, 1),
(5, 23, 1),
(4, 23, -1),
(4, 24, 1),
(9, 24, -1),
(8, 25, -1),
(1, 25, -1),
(1, 26, 1),
(10, 26, -1),
(2, 26, -1),
(4, 26, 1),
(6, 26, 1),
(3, 26, -1),
(1, 27, -1),
(5, 27, 1),
(6, 27, 1),
(7, 27, 1),
(4, 27, -1),
(3, 27, -1),
(2, 27, -1),
(7, 28, 1),
(6, 28, 1),
(8, 28, 1),
(5, 28, 1),
(1, 28, 1),
(9, 28, 1),
(4, 30, 1),
(7, 30, -1),
(1, 30, -1),
(9, 30, -1),
(8, 30, -1),
(6, 30, -1),
(1, 31, -1),
(5, 31, 1),
(6, 31, -1),
(7, 31, -1),
(3, 31, -1),
(9, 33, 1),
(5, 34, 1),
(7, 34, -1),
(8, 34, -1),
(4, 34, -1),
(2, 34, -1),
(6, 34, -1),
(9, 35, -1),
(6, 35, 1),
(7, 35, 1),
(5, 35, 1),
(1, 35, -1),
(10, 36, 1),
(7, 36, 1),
(3, 36, -1),
(5, 36, -1),
(1, 36, 1),
(6, 36, 1),
(8, 36, 1),
(9, 36, -1),
(2, 37, 1),
(5, 37, 1),
(3, 37, 1),
(8, 37, 1),
(9, 37, 1),
(6, 37, -1),
(10, 37, 1),
(4, 37, 1),
(5, 38, -1),
(10, 38, -1),
(7, 38, 1),
(1, 38, 1),
(7, 39, 1),
(1, 39, -1),
(3, 39, 1),
(2, 39, 1),
(9, 39, 1),
(6, 39, 1),
(4, 39, 1),
(5, 41, 1),
(1, 41, -1),
(4, 41, 1),
(8, 41, 1),
(2, 41, -1),
(8, 42, 1),
(7, 42, 1),
(2, 42, 1),
(6, 42, 1),
(3, 42, 1),
(3, 43, -1),
(2, 43, 1),
(6, 43, 1),
(8, 43, -1),
(4, 43, -1),
(10, 43, 1),
(7, 43, 1),
(5, 43, -1),
(7, 44, -1),
(10, 44, 1),
(2, 44, 1),
(8, 45, 1),
(3, 46, -1),
(9, 46, 1),
(1, 46, -1),
(7, 46, -1),
(5, 46, -1),
(2, 46, 1),
(8, 46, 1),
(3, 47, -1),
(2, 47, 1),
(1, 47, -1),
(4, 47, 1),
(7, 47, 1),
(9, 47, 1),
(5, 47, 1),
(8, 47, 1),
(4, 48, -1),
(8, 48, 1),
(4, 49, 1),
(1, 49, -1),
(3, 50, 1),
(4, 50, -1),
(10, 50, -1),
(7, 50, 1),
(8, 50, -1),
(9, 51, 1),
(5, 51, 1),
(6, 51, 1),
(4, 51, 1),
(3, 51, 1),
(2, 51, 1),
(4, 52, 1),
(8, 52, 1),
(7, 52, 1),
(5, 52, 1),
(10, 52, -1),
(2, 52, -1),
(6, 52, -1),
(3, 53, 1),
(7, 53, 1),
(8, 54, -1),
(4, 54, 1),
(2, 54, -1),
(10, 54, -1),
(6, 54, 1),
(7, 54, 1),
(5, 54, -1),
(9, 54, 1),
(3, 55, -1),
(6, 55, 1),
(5, 55, 1),
(10, 55, -1),
(6, 56, 1),
(5, 56, 1),
(3, 56, 1),
(7, 57, 1),
(8, 57, -1),
(3, 57, -1),
(4, 57, -1),
(10, 58, -1),
(3, 58, -1),
(4, 58, 1),
(6, 58, -1),
(5, 58, 1),
(8, 58, 1),
(9, 58, -1),
(7, 58, 1),
(5, 59, -1),
(6, 59, -1),
(9, 59, -1),
(1, 59, -1),
(7, 60, 1),
(1, 60, 1),
(3, 60, 1),
(5, 60, 1),
(8, 60, 1),
(9, 60, -1),
(10, 60, -1),
(4, 60, 1);
UPDATE listings l SET
  upvotes = (SELECT COUNT(*) FROM votes v WHERE v.listing_id = l.id AND v.value = 1),
  downvotes = (SELECT COUNT(*) FROM votes v WHERE v.listing_id = l.id AND v.value = -1);
-- Zrealizowane wcześniej płatne zlecenia (61–63, status 'taken'); nie są widoczne w wyszukiwarce (tylko 'active').
INSERT INTO listings (id, user_id, type, category_id, title, description, price_type, price_amount, city_id, lat, lng, available_from, available_to, status, created_at) VALUES
(61, 9, 'need', 2, 'Szukam pomocy przy skręceniu szafy', 'Szukam kogoś do skręcenia nowej szafy z paczek i przykręcenia jej do ściany. Mam wkrętarkę i instrukcję.', 'fixed', 78, 2, 50.0647, 19.945, NULL, NULL, 'taken', NOW() - INTERVAL 11 DAY),
(62, 8, 'offer', 2, 'Drobne naprawy rowerów', 'Wymieniam dętki, reguluję hamulce i przerzutki, smaruję łańcuch. Naprawiam na miejscu, u Ciebie pod blokiem.', 'fixed', 52, 2, 50.0647, 19.945, NULL, NULL, 'taken', NOW() - INTERVAL 10 DAY),
(63, 3, 'offer', 12, 'Pomoc w pisaniu CV i listu motywacyjnego', 'Pomogę przygotować przejrzyste CV i list motywacyjny pod konkretną ofertę pracy. Spotkanie na żywo lub online.', 'fixed', 65, 3, 51.7592, 19.456, NULL, NULL, 'taken', NOW() - INTERVAL 10 DAY);
-- Otwarte płatne przejęcia muszą być wykonalne: płacący (biorący ofertę / autor potrzeby) ma dość SC.
-- Potrzeby 38 (Piotr) i 51 (Jan) kosztują 130 SC; ich autorzy wcześniej zarobili na zleceniach 61 i 62.
INSERT INTO takeovers (listing_id, user_id, message) VALUES
(20, 1, 'Chętnie się tym zajmę, odezwę się wieczorem.'),
(24, 1, 'Mogę zacząć od jutra, daj znać.'),
(30, 1, 'Mam wolny weekend, pasuje?'),
(38, 1, 'Super, biorę to!'),
(60, 1, 'Wezmę to, proszę o kontakt.'),
(61, 2, 'Skręcę szafę, mam doświadczenie z meblami z paczek.'),
(62, 10, 'Mam rower do przeglądu przed zimą, pasuje?'),
(63, 10, 'Potrzebuję CV na przyszły tydzień, dziękuję!');

-- ---------------------------------------------------------------------------
-- Swapcoiny: kody polecające, polecenia, zrealizowane zlecenia i księga SC.
-- Kolejność: dane użytkowników -> wiersze księgi (bez salda) -> saldo bieżące
-- (balance_after) i users.sc_balance liczone jako suma księgi.
-- ---------------------------------------------------------------------------
UPDATE users SET referral_code = CASE id
  WHEN 1 THEN 'ANNAK7W2' WHEN 2 THEN 'PTRN4X9M' WHEN 3 THEN 'MRTW3H6Q' WHEN 4 THEN 'TMSZ8D2K' WHEN 5 THEN 'KSKL5V7R'
  WHEN 6 THEN 'MCHK9B4N' WHEN 7 THEN 'ALWC6P3T' WHEN 8 THEN 'JANK2F8Y' WHEN 9 THEN 'EWAM7G5S' WHEN 10 THEN 'BRTK4J9E'
END;

-- Anna poleciła sześć osób (Piotr … Ola). Bonus 150 SC dostaje dopiero, gdy polecony zrealizuje pierwszą płatną transakcję
-- (cena > 0 SC) z kimś, kto nie jest Anną ani inną osobą poleconą przez Annę.
-- Nagrodzeni: Piotr (61), Tomasz (30), Marta (63). Michał (tylko zlecenie z Anną), Kasia i Ola czekają.
UPDATE users SET referred_by = 1 WHERE id BETWEEN 2 AND 7;

-- Zrealizowane zlecenia (ceny i płatności w księdze niżej):
--  20: oferta Piotra (wymiana, bez ceny) przejęta przez Martę: oboje poleceni przez Annę i darmowe, więc bez bonusu,
--  30: oferta Bartka (do negocjacji, 65 SC) przejęta przez Tomasza: Anna dostaje 150 SC za Tomasza,
--  61: potrzeba Ewy (78 SC) zrealizowana przez Piotra: Anna dostaje 150 SC za Piotra, Piotr ma z czego zapłacić za 38,
--  62: oferta Jana (52 SC) przejęta przez Bartka: bez poleceń, Jan ma z czego zapłacić za 51,
--  63: oferta Marty (65 SC) przejęta przez Bartka: Anna dostaje 150 SC za Martę,
--  24: oferta Michała (260 SC) przejęta przez Annę w poprzednim tygodniu; Michał nie liczy się do polecenia (kontrahentem jest Anna).
SET @purchase_at = NOW() - INTERVAL 7 DAY;
UPDATE takeovers SET user_id = 3, created_at = NOW() - INTERVAL 13 DAY, completed_at = NOW() - INTERVAL 12 DAY WHERE listing_id = 20;
UPDATE takeovers SET user_id = 4, created_at = NOW() - INTERVAL 11 DAY, completed_at = NOW() - INTERVAL 10 DAY WHERE listing_id = 30;
UPDATE takeovers SET created_at = NOW() - INTERVAL 10 DAY, completed_at = NOW() - INTERVAL 9 DAY WHERE listing_id = 61;
UPDATE takeovers SET created_at = NOW() - INTERVAL 9 DAY, completed_at = NOW() - INTERVAL 8 DAY - INTERVAL 12 HOUR WHERE listing_id = 62;
UPDATE takeovers SET created_at = NOW() - INTERVAL 9 DAY, completed_at = NOW() - INTERVAL 8 DAY WHERE listing_id = 63;
UPDATE takeovers SET created_at = NOW() - INTERVAL 8 DAY, completed_at = @purchase_at WHERE listing_id = 24;

-- Pierwsza kwalifikująca się realizacja każdego poleconego (ta sama reguła co ReferralService::onFirstCompletion).
CREATE TEMPORARY TABLE referral_first AS
SELECT u.id, MIN(t.completed_at) AS rewarded_at
FROM users u
JOIN takeovers t ON t.completed_at IS NOT NULL
JOIN listings l ON l.id = t.listing_id AND (t.user_id = u.id OR l.user_id = u.id)
JOIN users c ON c.id = IF(t.user_id = u.id, l.user_id, t.user_id)
WHERE u.referred_by IS NOT NULL
  AND l.price_type IN ('fixed', 'negotiable') AND l.price_amount > 0
  AND c.id <> u.referred_by AND (c.referred_by IS NULL OR c.referred_by <> u.referred_by)
GROUP BY u.id;
UPDATE users u JOIN referral_first r ON r.id = u.id SET u.referral_rewarded_at = r.rewarded_at;
DROP TEMPORARY TABLE referral_first;

CREATE TEMPORARY TABLE sc_seed (
  seq INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  amount INT NOT NULL,
  kind VARCHAR(20) NOT NULL,
  description VARCHAR(200) NOT NULL,
  listing_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL
);

INSERT INTO sc_seed (user_id, amount, kind, description, listing_id, created_at)
SELECT id, 100, 'signup_bonus', 'Bonus powitalny za założenie konta', NULL, created_at FROM users;

-- Płatne realizacje: płacący (biorący ofertę / autor potrzeby) płaci wykonawcy cenę zlecenia, bez żadnego bonusu.
INSERT INTO sc_seed (user_id, amount, kind, description, listing_id, created_at)
SELECT IF(l.type = 'offer', t.user_id, l.user_id), -l.price_amount, 'order_payment', CONCAT('Opłata za „', l.title, '”'), l.id, t.completed_at
FROM takeovers t JOIN listings l ON l.id = t.listing_id
WHERE t.completed_at IS NOT NULL AND l.price_type IN ('fixed', 'negotiable') AND l.price_amount > 0 ORDER BY t.completed_at;
INSERT INTO sc_seed (user_id, amount, kind, description, listing_id, created_at)
SELECT IF(l.type = 'offer', l.user_id, t.user_id), l.price_amount, 'order_earning', CONCAT('Zapłata za realizację „', l.title, '”'), l.id, t.completed_at
FROM takeovers t JOIN listings l ON l.id = t.listing_id
WHERE t.completed_at IS NOT NULL AND l.price_type IN ('fixed', 'negotiable') AND l.price_amount > 0 ORDER BY t.completed_at;

-- Bonus za polecenie: w tej samej chwili co realizacja, po płatności (jak w CompletionService).
INSERT INTO sc_seed (user_id, amount, kind, description, listing_id, created_at)
SELECT referred_by, 150, 'referral_bonus', CONCAT('Polecenie: ', display_name, ' dołącza do Swap it'), NULL, referral_rewarded_at
FROM users WHERE referred_by IS NOT NULL AND referral_rewarded_at IS NOT NULL;

-- Zadanie tygodniowe z poprzedniego tygodnia ISO: Anna zrealizowała wtedy zakup (zlecenie 24, ten sam moment @purchase_at),
-- więc „Skorzystaj z 1 oferty” jest uzasadnione; period_key, nagroda i created_at liczone z tej samej chwili.
-- Bieżący tydzień zostaje do odebrania na żywo (np. „Oceń 3 ogłoszenia”: Anna ma w tym tygodniu głosy).
INSERT INTO quest_claims (user_id, quest_key, period_key, reward, created_at)
VALUES (1, 'weekly_purchase', DATE_FORMAT(@purchase_at, '%x-W%v'), 20, @purchase_at);
INSERT INTO sc_seed (user_id, amount, kind, description, listing_id, created_at)
VALUES (1, 20, 'quest_reward', 'Zadanie: Skorzystaj z 1 oferty', NULL, @purchase_at);

INSERT INTO sc_transactions (user_id, amount, balance_after, kind, description, listing_id, created_at)
SELECT user_id, amount, SUM(amount) OVER (PARTITION BY user_id ORDER BY created_at, seq), kind, description, listing_id, created_at
FROM sc_seed ORDER BY created_at, seq;

DROP TEMPORARY TABLE sc_seed;

UPDATE users u JOIN (SELECT user_id, SUM(amount) AS total FROM sc_transactions GROUP BY user_id) s ON s.user_id = u.id
SET u.sc_balance = s.total;

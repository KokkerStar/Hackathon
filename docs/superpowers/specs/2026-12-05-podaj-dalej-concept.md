# Podaj Dalej – koncepcja robocza (ZAŁOŻENIE, niepotwierdzone)

> Ten dokument zastępuje spec, którego jeszcze nie ma. To propozycja do potwierdzenia przez zespół.
> Każdą decyzję oznaczoną **[ZAŁ]** można zmienić bez przebudowy planu – plan wskazuje, którego zadania dotyczy.

## Hasło i cel
Hackathon, kategoria klasyczna: „Nie marnuj – podaj dalej”. Aplikacja szybko i wygodnie łączy osoby,
które czegoś potrzebują, z osobami, które mogą to zaoferować.

## Produkt
**Podaj Dalej** – lokalna (sąsiedzka) platforma do dzielenia się **rzeczami, umiejętnościami i czasem**.

## Funkcje (MVP)
1. **Ogłoszenie „Oddam/Oferuję” lub „Potrzebuję”** ze zdjęciem, typem (rzecz / umiejętność / czas), kategorią i lokalizacją.
2. **Feed + mapa okolicy** – lista ogłoszeń posortowana po odległości oraz mapa z pinezkami, filtry typu i kategorii.
3. **AI dopasowanie** – dla każdego ogłoszenia lista najlepiej pasujących ogłoszeń przeciwnego rodzaju (potrzeba ↔ oferta) z krótkim uzasadnieniem po polsku (Claude API). Bez AI działa dopasowanie heurystyczne.
4. **AI opis ze zdjęcia** – użytkownik robi zdjęcie, AI proponuje tytuł, opis, kategorię i typ.
5. **Czat w czasie rzeczywistym** między autorem ogłoszenia a zainteresowaną osobą.
6. **Licznik wpływu** – kg CO₂ zaoszczędzone (rzeczy) i godziny podarowane (umiejętności/czas), osobisty i dla całej okolicy.
7. **Lekka grywalizacja** – punkty za przekazania i odznaki.

## Technologia **[ZAŁ]**
Next.js (App Router, TypeScript) + Tailwind + shadcn/ui jako mobile-first PWA; Supabase (auth, Postgres + PostGIS, Storage, Realtime);
mapa Leaflet + OpenStreetMap (bez klucza API); Claude API (`@anthropic-ai/sdk`); deploy na Vercel.

## Ramy czasowe **[ZAŁ]**
Hackathon 24 h (czas trwania niepotwierdzony). Działające demo jak najwcześniej, potem realny czas na UI/UX (30 pkt).

## Kryteria oceny (punkty)
Zgodność z tematem 10 · główna funkcjonalność 10 · zaawansowanie technologii 10 · UI/UX 30 · innowacyjność 15 · potencjał rozwoju i sprzedaży 15.

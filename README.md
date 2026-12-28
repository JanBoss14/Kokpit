# Kokpit

Ekran do auta na tablet: mapa, prędkość i muzyka obok siebie, z przesuwanym podziałem. Statystyki trasy zostają na tablecie. Mapa ulic pobiera się z OpenFreeMap (dane OpenStreetMap), więc wymaga internetu, np. z hotspotu telefonu.

## Nawigacja

„Dokąd jedziemy?” → wpisz adres → Szukaj → wybierz cel → Jedź. Cel wyszukuje Nominatim (OpenStreetMap), a trasę liczy Valhalla (FOSSGIS). Wpisany adres trafia do pierwszej usługi, a pozycja startowa i cel do drugiej. Obie są bezpłatne i działają bez gwarancji, do prywatnego użytku. Trasa nie uwzględnia korków ani objazdów, których nie ma w OpenStreetMap.

## Uruchomienie przez GitHub

1. Utwórz repozytorium i wgraj zawartość tego folderu na gałąź `main` (razem z ukrytym folderem `.github`).
2. W **Settings → Pages → Source** wybierz **GitHub Actions**. Na darmowym koncie repozytorium musi być publiczne.
3. W **Actions** uruchom „Strona i APK”.
4. **Tablet z Androidem:** pobierz `kokpit-apk`, rozpakuj i zainstaluj APK (Android 8 lub nowszy).
5. **iPad lub szybki test:** otwórz adres strony z zadania `strona` i dodaj ją do ekranu głównego.

## Muzyka na Androidzie

W panelu muzyki dotknij „Połącz z odtwarzaczem” i włącz „Kokpit: sterowanie muzyką”. Android nazywa to dostępem do powiadomień; aplikacja używa go tylko do tytułu, okładki i przycisków odtwarzacza. Na Androidzie 13+ system może to najpierw zablokować dla aplikacji spoza sklepu: wejdź w Ustawienia → Aplikacje → Kokpit → menu ⋮ → „Zezwól na ustawienia z ograniczeniami”.

Na iPadzie i w wersji na stronie działają pliki z tabletu oraz przycisk otwierający Spotify. Apple nie pozwala sterować tam innymi odtwarzaczami.

## iPad jako aplikacja

Potrzebny jest Mac z Xcode: `npm ci && npx cap sync ios && npx cap open ios`.

## Pliki

- `www/core.js` – pomiar trasy, testy: `npm test`
- `www/nav.js` – prowadzenie po trasie
- `www/app.js`, `www/index.html` – ekran
- `android/app/src/main/java/pl/kokpit/app/` – muzyka i otwieranie aplikacji na Androidzie
- `android/app/debug.keystore` – klucz testowy, nie do publikacji w Google Play

Po zmianie plików w `www` zwiększ numer w `www/sw.js`.

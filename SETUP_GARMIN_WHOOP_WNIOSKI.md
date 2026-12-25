# Wnioski o dostęp do API — Garmin, Whoop, Coros (+ Apple/Samsung natywnie)

Prosta instrukcja krok po kroku. Rejestracja i złożenie wniosku nic nie kosztują, ale uwaga: program Garmina jest przeznaczony do użytku biznesowego i dostęp do części metryk może wiązać się z opłatami licencyjnymi lub wymogami dotyczącymi liczby urządzeń — ostateczne warunki poznasz po kontakcie z Garminem. Wniosek wymaga Twojego konta i akceptacji przez firmę, dlatego składamy go teraz, a apka w międzyczasie działa na Health Connect, Polarze i imporcie .fit.

Po akceptacji wracamy do kodu i robimy przycisk „Połącz z Garminem / Whoop” działający dla użytkownika tak samo prosto, jak dziś „Połącz z Polarem”.

---

## GARMIN — PLAN POŁĄCZENIA (stan na 14.11.2026)

**Program jest znowu otwarty.** Garmin wznowił przyjmowanie wniosków 21.10.2026 po około
siedmiu miesiącach przerwy. Sprawdzone na oficjalnej stronie programu
(https://developer.garmin.com/gc-developer-program/overview/) — są trzy progi:

| Próg | Dla kogo | Interfejsy | Dostawa danych | Historia | Ilu zawodników | Cena |
|---|---|---|---|---|---|---|
| **Personal** | jedna osoba, własne dane | Activity, Health, Women's Health | tylko pobieranie | — | własne konto | darmowy |
| **Starter** | firmy i twórcy na starcie | Activity, Health, Training, Courses, Women's Health | tylko wypychanie (push) | **brak** | „ograniczona" (wg DC Rainmaker ok. 1000) | darmowy |
| **Enterprise** | duża skala | to samo + Golf | push albo ping/pull | od 1 miesiąca | bez limitu | wg doniesień 1000 USD wpisowego + opłata za aktywnego zawodnika |

Ceny Enterprise i limit Startera pochodzą z doniesień (DC Rainmaker), nie ze strony Garmina.
Garmin nie publikuje listy metryk w każdym progu — **czy HRV i Body Battery są w Starterze,
okaże się dopiero po pierwszym prawdziwym pakiecie danych.**

### Kolejność — trzy kroki, każdy daje dowód potrzebny w następnym

**Krok 1 — klucz osobisty (dziś, 15 minut, bez wniosku).**
Zaloguj się na stronie Garmin Connect i utwórz własny klucz API. Token żyje 24 godziny,
klucz od 30 dni do roku, odświeżania nie ma. To NIE jest droga dla użytkowników velm
(klucz jest tylko do własnych danych) — to sposób, żeby na Twoim koncie zobaczyć prawdziwy
kształt danych i odpowiedzieć na pytania, na które Garmin nie odpowiada: czy przychodzi HRV,
czy czas jest „w ruchu", czy dystans jest w sesji. Tego dotąd nie wiedzieliśmy o żadnym źródle.

**Krok 2 — wniosek o Starter (złożyć od razu, równolegle).**
Formularz jest dla „firm, organizacji i innych podmiotów komercyjnych" i składa go ten,
kto jest właścicielem aplikacji. Pyta o: adres polityki prywatności (mamy: `/privacy.html`),
model biznesowy, spodziewaną liczbę użytkowników w 12 miesięcy (wpisz 100–1000) oraz
**zewnętrzne usługi, które będą przetwarzać dane z Garmina** — tu trzeba wpisać Anthropic,
Supabase i Railway. Aplikacja ma znaczek „niezweryfikowana", dopóki Garmin jej nie przejrzy.

**Krok 3 — budowa (po akceptacji, ok. 3–5 dni pracy).** Szczegóły niżej.

### Trzy warunki umowy, które dotyczą velm wprost

Z umowy deweloperskiej (wersja B, marzec 2026), wg streszczenia — **przed podpisaniem
przeczytać oryginał**:

1. **Punkt 15.10 — sztuczna inteligencja.** Użycie danych zawodnika w AI wymaga
   **widocznej informacji o AI i wyraźnej, odwoływalnej zgody**. velm wysyła dane do
   Claude, więc przy przycisku „Połącz z Garminem" musi stanąć osobna zgoda (nie ukryta
   w regulaminie) i przycisk jej cofnięcia. Polityka prywatności już opisuje Anthropic —
   brakuje samego ekranu zgody.
2. **Punkt 6.4 — oznaczenie źródła.** Wszędzie, gdzie pokazujemy dane z Garmina, także
   wyliczone z nich wskaźniki (Forma, gotowość), musi być dopisek o Garminie według ich
   wytycznych graficznych.
3. **Punkty 9.2 i 10.1 — niepewność.** Garmin może wypowiedzieć umowę z 30-dniowym
   terminem i wprowadzić opłaty z 30-dniowym uprzedzeniem. Dlatego Garmin nie może być
   jedynym kanałem — Health Connect zostaje jako droga zapasowa.

### Co zbudować po akceptacji

Większość już stoi — warstwa z `velm-backend/lib/` (wrzesień 2026) była pisana pod wiele źródeł:

| Element | Stan | Do zrobienia |
|---|---|---|
| Tabele `connections`, `activities`, `wellness`, `sync_log` | są na produkcji | — |
| Odsiewanie duplikatów między źródłami (`lib/dedup.js`) | jest, 132 testy | dopisać `garmin` do `source_priority` nad `health_connect` |
| Pomijanie biegów przekazanych przez telefon (`RELAY_PACKAGES`) | jest | — |
| Logowanie OAuth 2.0 (`/api/garmin/connect`, `/callback`) | **brak** | wzór: Polar w `server.js` (jednorazowy `state`, token w bazie) |
| Odbiornik danych `POST /api/garmin/webhook` | **brak** | Starter działa TYLKO na wypychaniu — to jest serce integracji |
| Tłumacz ładunku Garmina na wspólny kształt (`lib/canonical.js`) | **brak** | `fromGarminActivity`, `fromGarminDaily` (sen, HRV, tętno spoczynkowe) |
| Rozłączenie + usunięcie danych na żądanie Garmina | **brak** | Garmin wysyła powiadomienie o cofnięciu zgody — trzeba je obsłużyć |
| Ekran zgody na AI + dopisek o źródle | **brak** | patrz warunki 1 i 2 wyżej |

**Trzy rzeczy, o których łatwo zapomnieć:**

- **Starter nie daje historii.** Nowy zawodnik po połączeniu ma w velm pusto, dopóki nie
  pobiegnie. Pierwszy plan trzeba więc dalej układać z ankiety, a na ekranie powiedzieć
  wprost „dane zaczną spływać od następnego treningu" — inaczej wygląda to na awarię.
- **Odbiornik musi odpowiadać natychmiast** (200 w ułamku sekundy) i przetwarzać w tle.
  Garmin wyłącza odbiorniki, które się spóźniają. Ładunek zapisać, potem dopiero analizować.
- **Z plików aktywności zniknęły VO2 max, czas regeneracji i „performance condition"**
  (Runalyze, 6.10.2026) — Garmin wycina pola nieudokumentowane. Nie planować na nich niczego.

### Co z dotychczasowymi drogami

- **Health Connect** — zostaje jako darmowa droga na Androidzie i jedyna dla Samsunga.
  Nadal ani razu nie uruchomiony na prawdziwym telefonie; to wciąż pierwszy test do zrobienia.
- **intervals.icu** — przestaje być konieczny jako przekaźnik Garmina. Zostawić kod, nie rozwijać.
- **Agregator (Terra, ok. 399 USD/mies.)** — niepotrzebny, dopóki Starter wystarcza.
- **Strava** — usunięta z velm 25.12.2026. Regulamin jej API zabrania używania danych w modelach AI.

### Stare kroki wniosku (formularz wygląda dziś inaczej — traktować jako ściągę z opisem aplikacji)

1. Wejdź na **https://developer.garmin.com/gc-developer-program/**
2. Kliknij **„Request Now”** przy progu Starter.
3. Zaloguj się swoim kontem Garmin (tym samym co w zegarku) albo załóż nowe na firmę.
4. Wypełnij formularz zgłoszeniowy. Co wpisać:
   - **Company/App name:** velm
   - **Website:** https://velm-frontend.vercel.app
   - **App description (po angielsku):**
     > velm is an AI-powered running coach app (PWA + mobile). It creates weekly training plans and adapts them using the runner's daily wellness data. We request Health API access to read sleep, resting heart rate, Body Battery, stress and HRV so our AI coach can adjust training load and recovery recommendations.
   - **Use case:** Health & Fitness / Training optimization
   - **Ilość użytkowników:** wpisz szczerze (np. „pre-launch, expected <1000 in first year”)
5. Wyślij i czekaj na maila. Garmin nie podaje terminu rozpatrzenia. (Dawne „2 dni robocze" z FAQ okazało się nieaktualnym szablonem — nie planować pod tę liczbę.)
6. Po otrzymaniu akceptacji dostaniesz Consumer Key + Secret. **Nie wklejaj ich nigdzie do kodu** — wrzucimy je jako zmienne środowiskowe na Railway (tak jak klucze Polara).

## WHOOP (Developer Platform)

Co dostaniemy: recovery score, strain, sen, HRV.

1. Wejdź na **https://developer.whoop.com/**
2. Kliknij **„Get Started” / „Sign up”** i załóż konto deweloperskie (może być Twój zwykły mail).
3. W panelu utwórz aplikację (**Create App**):
   - **App name:** velm
   - **Redirect URI:** `https://velm-backend-production.up.railway.app/api/whoop/callback`
     (endpoint zrobimy w kodzie — analogicznie do Polara)
   - **Scopes (uprawnienia):** zaznacz `read:recovery`, `read:sleep`, `read:workout`, `read:profile` oraz **`offline`** — bez `offline` Whoop nie wyda refresh tokena, access token wygaśnie i automatyczna synchronizacja przestanie działać.
   - **Opis (po angielsku):** ten sam co dla Garmina powyżej.
4. Whoop często daje klucze **od razu** (sandbox/limitowany dostęp), a o wyższy limit użytkowników wnioskuje się później — czyli może pójść szybciej niż Garmin.
5. Dostaniesz Client ID + Client Secret → **nie wklejaj do kodu**, dodamy na Railway.

## COROS (Open Platform)

Co dostaniemy: treningi (bieg, tempo, tętno, przewyższenia) prosto z zegarków COROS.

1. Wejdź na **https://open.coros.com/** (COROS Open Platform).
2. Kliknij **Apply / Register** i wypełnij wniosek partnerski:
   - **App name:** velm
   - **Website:** https://velm-frontend.vercel.app
   - **Redirect URI:** `https://velm-backend-production.up.railway.app/api/coros/callback`
   - **Opis (po angielsku):** ten sam co dla Garmina powyżej.
3. COROS rozpatruje wnioski mailowo — czasem dopytują o szczegóły produktu. Po akceptacji dostaniesz Client ID + Secret (OAuth, schemat jak Polar).
4. Kluczy **nie wklejaj do kodu** — dodamy na Railway.

## APPLE HEALTH i SAMSUNG HEALTH — tylko natywnie (osobny etap)

Te dwie NIE mają web-API — żaden serwer nie może pobrać danych „z chmury".
Dostęp jest możliwy wyłącznie z natywnej aplikacji zainstalowanej na telefonie:

- **Apple Health (iOS):** HealthKit — czytamy sen/HRV/tętno/treningi bezpośrednio
  na iPhonie. Wymaga zapakowania velm w Capacitora (mamy już `capacitor.config.json`),
  pluginu HealthKit i publikacji w App Store.
- **Samsung Health (Android):** najlepsza droga to **Health Connect** (systemowy
  magazyn zdrowia Androida) — Samsung Health, Garmin i inni synchronizują do niego
  dane, a my czytamy jednym pluginem Capacitora. Jedna integracja = Samsung + inni.

  > **Potwierdzone 2026-08-31 (źródła zewnętrzne, nie na urządzeniu):** Garmin Connect
  > pisze do Health Connect sen, tętno, tętno spoczynkowe, kroki, dystans, SpO2
  > **i sesje treningowe** (rodzaj, czas, dystans) — czyli dokładnie to, czego velm
  > potrzebuje. **NIE pisze**: HRV, Body Battery, stresu, obciążenia i efektu
  > treningowego, mocy biegowej, kadencji ani śladu GPS. Synchronizacja jest
  > jednokierunkowa i **zawodnik musi ją sam włączyć w aplikacji Garmin Connect** —
  > bez tego velm nie dostanie nic. Dlatego kanał treningów (v110) obejmuje Garmina,
  > ale HRV z Garmina nie będzie **nigdy** tą drogą.

Czyli: **jedna robota natywna (Capacitor + 2 pluginy) załatwia Apple i Samsunga naraz.**
Wniosków składać nie trzeba — to czysto nasza praca inżynierska + konta developerskie
Apple (99 USD/rok) i Google Play (25 USD jednorazowo), które i tak są potrzebne do sklepów.

## Po akceptacji (moja robota, nie Twoja)

- Backend: OAuth flow `/api/garmin/*` i `/api/whoop/*` według wspólnego schematu OAuth znanego ze Stravy (server.js), z dostosowaniem do wymagań każdego dostawcy — w tym zapisywanie access + refresh tokenów w bazie i automatyczne odświeżanie ich przed wygaśnięciem.
- Frontend: przyciski „Połącz z Garminem” / „Połącz z Whoop” w Ustawieniach → Połączenia.
- Dane snu/HRV/gotowości zasilą zakładkę LABORATORIUM.

## Status

- [ ] Wniosek Garmin złożony — data: ______
- [ ] Wniosek Whoop złożony — data: ______
- [ ] Wniosek Coros złożony — data: ______
- [ ] Garmin zaakceptowany — klucze na Railway
- [ ] Whoop zaakceptowany — klucze na Railway
- [ ] Coros zaakceptowany — klucze na Railway
- [ ] Konto Apple Developer (99 USD/rok) — potrzebne do App Store + HealthKit
- [ ] Konto Google Play (25 USD) — potrzebne do sklepu + Health Connect

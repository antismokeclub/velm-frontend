        // ── JEDNOSTKI: KILOMETRY ALBO MILE ────────────────────────────────────
        //
        // W bazie, w planie i w rozmowach agentów są ZAWSZE kilometry. Mile istnieją
        // tylko tutaj, w chwili pokazywania i wpisywania. Dzięki temu zmiana ustawienia
        // nie rusza żadnej liczby w planie (kiedyś mnożyła kilometraż przez 1,6).
        //
        // Pokazujesz dystans albo tempo → dyst(), tempo(), tekstJedn().
        // Czytasz liczbę wpisaną przez zawodnika → doKm().
        const KM_NA_MILE = 1.609344;
        function wMilach() {
            const o = window._userOnb;
            if (o) return o.jednostki === 'mi';
            try { return localStorage.getItem('velm_jednostki') === 'mi'; } catch (e) { return false; }   // zanim wróci profil
        }
        function jednDyst() { return wMilach() ? 'mi' : 'km'; }
        function jednTempo() { return wMilach() ? 'min/mi' : 'min/km'; }
        function zKm(km) { return wMilach() ? km / KM_NA_MILE : km; }
        function doKm(x) { return wMilach() ? x * KM_NA_MILE : x; }
        // Skrócona liczba w zapisie języka: „7,5" po polsku, „7.5" po angielsku.
        function liczba(x, miejsc = 1) {
            const n = Number(x);
            if (!Number.isFinite(n)) return '—';
            try { return n.toLocaleString(_appLang, { maximumFractionDigits: miejsc, useGrouping: false }); }
            catch (e) { return String(Math.round(n * 10) / 10); }
        }
        function dyst(km, miejsc = 1) { return km == null || km === '' || isNaN(km) ? '—' : liczba(zKm(Number(km)), miejsc); }
        function dystTxt(km, miejsc = 1) { return km == null || km === '' || isNaN(km) ? '—' : dyst(km, miejsc) + '\u00a0' + jednDyst(); }
        // Sekundy na kilometr → sekundy na milę. Do wykresów i średnich.
        function zSek(sek) { return sek && wMilach() ? Math.round(sek * KM_NA_MILE) : sek; }
        // Krok licznika: pół kilometra albo pół mili, zawsze na okrągłej wartości. Wynik w kilometrach.
        function krokDyst(km, polowki) { return doKm(Math.max(0.5, Math.round((zKm(km) + polowki * 0.5) * 2) / 2)); }

        // „5:30" na kilometr → „8:51" na milę. Sekundy zaokrąglone do pełnych.
        function _tempoNaMile(mmss) {
            const [m, s] = mmss.split(':').map(Number), sek = Math.round((m * 60 + s) * KM_NA_MILE);
            return Math.floor(sek / 60) + ':' + String(sek % 60).padStart(2, '0');
        }
        // Tempo z planu: „5:30-5:40", „5:30", „5:30/km". Bez jednostki w wyniku.
        function tempo(t) {
            const s = String(t ?? '').replace(/\s*(min)?\s*\/\s*km/gi, '').replace(/\s*[-–—]\s*/g, '–').trim();
            if (!s) return '—';
            return wMilach() ? s.replace(/\d{1,2}:\d{2}/g, _tempoNaMile) : s;
        }
        // Tekst od agentów i opisy z planu: „8 km", „8-10 km", „5:30-5:40/km", „w tempie 5:30".
        function tekstJedn(tekst) {
            const s = String(tekst ?? '');
            if (!wMilach() || !s) return s;
            const L = '\\d+(?:[.,]\\d+)?', T = '\\d{1,2}:\\d{2}';
            const mile = x => liczba(Number(String(x).replace(',', '.')) / KM_NA_MILE);
            return s
                .replace(new RegExp(`(${T})(?:(\\s*[-–—]\\s*)(${T}))?(\\s*(?:min)?\\s*/\\s*)km\\b`, 'gi'), (_, a, m, b, j) => '\u0001' + _tempoNaMile(a) + (b ? m + _tempoNaMile(b) : '') + j + 'mi')
                // Tempo bez jednostki, ale po słowie, które mówi, że to tempo.
                .replace(new RegExp(`((?:temp\\S*|pace|allure|ritmo|po|w|at|à|a|in)\\s+(?:ok\\. |ca\\. |około |around |about )?)(${T})(?:(\\s*[-–—]\\s*)(${T}))?(?!\\s*(?:min)?\\s*/\\s*mi|\\d|:)`, 'gi'), (c, slowo, a, m, b) => {
                    const [mi] = a.split(':').map(Number);
                    if (mi < 3 || mi > 11 || !/temp|pace|allure|ritmo/i.test(slowo)) return c;
                    return slowo + '\u0001' + _tempoNaMile(a) + (b ? m + _tempoNaMile(b) : '');
                })
                .replace(new RegExp(`(${L})(\\s*[-–—]\\s*)(${L})\\s*km\\b`, 'gi'), (_, a, m, b) => mile(a) + m + mile(b) + ' mi')
                .replace(new RegExp(`(${L})\\s*km\\b`, 'gi'), (_, a) => mile(a) + ' mi')
                .replace(/\/\s*km\b/gi, '/mi').replace(/\u0001/g, '');   // znacznik „już przeliczone"
        }
        // Napisy interfejsu: „km łącznie" → „mi łącznie". Nazwy startów („10 km") zostają.
        function _napisJedn(s) { return wMilach() && s.indexOf('km') >= 0 ? s.replace(/(^|[^\d\s]|[^\d]\s)km\b/g, '$1mi') : s; }

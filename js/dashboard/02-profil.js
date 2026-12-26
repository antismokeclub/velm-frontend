        // --- State ---
        let currentUserId = localStorage.getItem('velm_user_id') || null;
        let selectedAgent = 'szef_sztabu';
        let userAge = parseInt(localStorage.getItem('velm_age') || '30');

        // ── STREFY TĘTNA ──────────────────────────────────────────────────────
        // Liczy je backend i oddaje razem z planem, więc Dom, kalendarz i trener
        // mówią to samo. Tutaj było 220 − wiek: Dom pokazywał 113–132 tam, gdzie
        // trener w czacie podawał 132–145.
        let _strefyTetna = null;
        try { _strefyTetna = JSON.parse(localStorage.getItem('velm_strefy') || 'null'); } catch (e) { /* zostaje null */ }
        function zapiszStrefy(odpowiedzPlanu) {
            if (!odpowiedzPlanu || odpowiedzPlanu.strefyTetna === undefined) return;
            _strefyTetna = odpowiedzPlanu.strefyTetna;
            try { localStorage.setItem('velm_strefy', JSON.stringify(_strefyTetna)); } catch (e) { /* tryb prywatny */ }
        }
        const _STREFY_TYPU = { easy: [2, 2], walkrun: [1, 2], cross: [2, 2], long: [2, 3], tempo: [3, 4], interval: [4, 5] };
        // Strefa dnia: { nazwa: 'Z2', bpm: '132–145' }. Najpierw to, co wpisał trener
        // („80% Z2, 20% Z1"), dopiero potem domyślna dla typu treningu. Przy mocnej sesji
        // liczy się najwyższa strefa (rozgrzewka zajmuje więcej czasu niż praca), przy
        // spokojnej ta, w której biegnie się najdłużej.
        function strefaDnia(day) {
            if (!day || !day.typ || day.typ === 'rest') return null;
            const tekst = String(day.strefy || '');
            const zProcentem = [...tekst.matchAll(/(\d+)\s*%\s*Z([1-5])/gi)].map(m => ({ ile: +m[1], z: +m[2] }));
            const zakres = tekst.match(/Z([1-5])\s*[–-]\s*Z?([1-5])/i);
            const same = [...tekst.matchAll(/Z([1-5])/gi)].map(m => +m[1]);
            const mocna = day.typ === 'tempo' || day.typ === 'interval';
            let od, doo;
            if (zProcentem.length) od = doo = mocna ? Math.max(...zProcentem.map(x => x.z)) : zProcentem.reduce((a, b) => (b.ile > a.ile ? b : a)).z;
            else if (zakres) { od = +zakres[1]; doo = +zakres[2]; }
            else if (same.length) od = doo = mocna ? Math.max(...same) : same[0];
            else [od, doo] = _STREFY_TYPU[day.typ] || [2, 2];
            const a = _strefyTetna?.['Z' + od], b = _strefyTetna?.['Z' + doo];
            return { nazwa: od === doo ? 'Z' + od : 'Z' + od + '–' + doo, bpm: a && b ? a[0] + '–' + b[1] : null };
        }

        // Data startu (albo celu) z profilu. Każdy ekran zapisuje ją pod inną nazwą,
        // a miejsca, które ją czytały, miały cztery różne kolejności. Tu jest ta sama
        // co w backendzie (resolveRaceDate w lib/racePrediction.js): `time_race_target`
        // aktualizuje każda późniejsza zmiana, `distance_race_target` tylko rejestracja.
        // „2027-01-24" z bazy → ten dzień w strefie zawodnika. Samo new Date('2027-01-24')
        // to północ UTC, czyli na zachód od Greenwich wciąż 23 stycznia.
        function dzienLokalny(iso) { return new Date(String(iso).slice(0, 10) + 'T00:00:00'); }

        // Pełne lata z daty urodzenia. Sama różnica roczników zawyżała wiek każdemu,
        // kto urodzin w tym roku jeszcze nie miał.
        function wiekZProfilu(onb) {
            const o = onb || {}, rok = parseInt(o.dob_y);
            if (!rok) return null;
            const dzis = new Date(), m = parseInt(o.dob_m), d = parseInt(o.dob_d);
            const przed = m && (dzis.getMonth() + 1 < m || (dzis.getMonth() + 1 === m && d && dzis.getDate() < d));
            return dzis.getFullYear() - rok - (przed ? 1 : 0);
        }

        function dataStartu(onb) {
            const o = onb || {};
            return o.time_race_target || o.time_race_date || o.dist_goal_date || o.distance_race_target || null;
        }

        // --- Sleep Ring ---
        function getRecommendedSleep(age) {
            if (age < 6)  return 12;
            if (age < 14) return 10;
            if (age < 18) return 9;
            if (age < 26) return 8;
            if (age < 65) return 8;
            return 7.5;
        }

        function parseSleepHours(str) {
            const h = (str.match(/(\d+)h/) || [])[1] || 0;
            const m = (str.match(/(\d+)m/) || [])[1] || 0;
            return parseInt(h) + parseInt(m) / 60;
        }

        // Godziny snu (ułamek z bazy) → „7h 20m". Check-in wybiera minuty co 10,
        // a kolumna sleep_hours ma jedno miejsce po przecinku, więc 7h 20m wracało
        // jako 7,3 i pokazywało się „7h 18m". Zaokrąglenie do 5 minut odtwarza
        // dokładnie to, co człowiek wpisał.
        function formatSleepHours(godziny) {
            const min = Math.round(Number(godziny) * 60 / 5) * 5;
            return Math.floor(min / 60) + 'h ' + (min % 60) + 'm';
        }

        function updateSleepRing() {
            const arc    = document.getElementById('sleep-ring-arc');
            const pctEl  = document.getElementById('sleep-ring-pct');
            const timeEl = document.getElementById('sleep-ring-time');
            if (!arc || !pctEl || !timeEl) return;

            // Bez danych pierścień zostaje pusty z „—". Stało tu „7h 24m" na sztywno,
            // więc każdy bez wpisu widział wymyślony sen i procent od niego.
            const sleepText  = document.getElementById('sleep-today')?.textContent || '';
            if (!sleepText) return;
            const sleepH     = parseSleepHours(sleepText);
            const recommended = getRecommendedSleep(userAge);
            const pct        = Math.round((sleepH / recommended) * 100);
            const fillFrac   = Math.min(pct / 100, 1);

            // circumference = 2π × 50 ≈ 314.16
            const C = 2 * Math.PI * 50;
            arc.style.strokeDashoffset = C * (1 - fillFrac);

            // Color: matte status colors
            const ringColor = pct >= 85 ? '#6B8F71' : pct >= 60 ? '#C4A35A' : '#C07264';
            arc.setAttribute('stroke', ringColor);
            arc.removeAttribute('filter');

            timeEl.textContent = sleepText;
            pctEl.textContent  = pct + '%';
        }

        async function loadUserProfile() {
            if (!currentUserId) return;
            try {
                let res = await authFetch(`${API_BASE}/api/user/${currentUserId}`, { headers: authHeaders() });
                // Wartownik sesji: 401 → spróbuj odświeżyć token i powtórz; jak dalej 401,
                // sesja jest martwa → pokaż logowanie (inaczej cała apka po cichu nie działa)
                if (res.status === 401) {
                    const nt = await refreshAccessToken();
                    if (nt) res = await authFetch(`${API_BASE}/api/user/${currentUserId}`, { headers: authHeaders() });
                }
                if (res.status === 401) { forceReauth(t('err.session.relogin')); return; }
                const data = await res.json();
                const u = data?.user;
                zapiszStanZgod(data?.zgody);
                // Onboarding globalnie — check-in musi wiedzieć, czy DZIŚ jest dzień
                // startu, a _settingsOnb zapełnia się dopiero po wejściu w ustawienia.
                window._userOnb = u?.onboarding_data ?? null;
                // Strefa z telefonu. Serwer poznawał ją dopiero przy pierwszej rozmowie z Trenerem,
                // a do tego czasu liczył „dziś" według Warszawy, także komuś w Nowym Jorku.
                const strefa = Intl.DateTimeFormat().resolvedOptions().timeZone;
                if (u && strefa && u.timezone !== strefa) {
                    authFetch(`${API_BASE}/api/user/${currentUserId}`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ timezone: strefa }) }).catch(() => {});
                }
                // dob_y przechowywane w onboarding_data, nie na poziomie wiersza
                const age = wiekZProfilu(u?.onboarding_data);
                if (age) {
                    userAge = age;
                    localStorage.setItem('velm_age', String(age));
                }
                const avatarEl = document.getElementById('user-avatar-initials');
                if (avatarEl && u) {
                    const name = u.onboarding_data?.name || u.name || '';
                    avatarEl.textContent = name ? name.charAt(0).toUpperCase() : '?';
                }
                // Język całej apki z profilu (żeby UI zmieniło się na wybrany język od razu na starcie)
                if (u?.onboarding_data?.language) setAppLanguage(u.onboarding_data.language);
                // Email verification banner — only if user has email_verified=false (column may not exist on legacy rows → undefined; treat undefined as verified)
                if (u && u.email_verified === false) {
                    showEmailVerifyBanner(u.email);
                } else {
                    hideEmailVerifyBanner();
                }
            } catch(e) { /* zostaje domyślne 190 */ }
            updateSleepRing();
            loadReadinessDelta();
            loadSleepFromAPI();
            loadRestingHRFromAPI();
        }

        function showEmailVerifyBanner(email) {
            if (document.getElementById('email-verify-banner')) return;
            if (sessionStorage.getItem('velm_email_verify_dismissed') === '1') return;
            const banner = document.createElement('div');
            banner.id = 'email-verify-banner';
// Karta na górze Domu, nie pasek przyklejony do ekranu: zasłaniał nagłówek i logo
            // na każdej zakładce każdemu, kto właśnie założył konto.
            banner.style.cssText = 'background:#FFF7ED;border:1px solid #FED7AA;border-radius:16px;color:#9A3412;padding:12px 14px;margin-bottom:18px;font-size:13px;font-weight:500;display:flex;align-items:center;gap:10px;font-family:Inter,sans-serif;';
            banner.innerHTML = `
                <span style="flex:1;line-height:1.4;">${t('verify.banner.a')} <strong style="font-weight:600;">${(email || '').replace(/[<>"']/g, '')}</strong> ${t('verify.banner.b')}</span>
                <button id="email-verify-resend-btn" style="background:#1A1A1A;color:#fff;border:none;padding:6px 14px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;">${t('verify.resend')}</button>
                <button id="email-verify-dismiss-btn" style="background:none;border:none;color:#9A3412;font-size:18px;cursor:pointer;padding:0 4px;line-height:1;" aria-label="${t('com.close')}">&times;</button>`;
            (document.getElementById('view-home') || document.body).prepend(banner);
            document.getElementById('email-verify-resend-btn').onclick = async () => {
                const btn = document.getElementById('email-verify-resend-btn');
                btn.disabled = true; btn.textContent = '…';
                try {
                    const res = await authFetch(`${API_BASE}/api/email/send-verification`, { method: 'POST', headers: authHeaders() });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok) {
                        btn.textContent = t('verify.sent') + ' ✓';
                        setTimeout(() => hideEmailVerifyBanner(), 2500);
                    } else {
                        btn.textContent = t('com.error');
                        btn.disabled = false;
                        console.warn('verify resend błąd:', data);
                    }
                } catch (e) {
                    btn.textContent = t('com.error');
                    btn.disabled = false;
                }
            };
            document.getElementById('email-verify-dismiss-btn').onclick = () => {
                sessionStorage.setItem('velm_email_verify_dismissed', '1');
                hideEmailVerifyBanner();
            };
        }

        function hideEmailVerifyBanner() {
            const el = document.getElementById('email-verify-banner');
            if (el) el.remove();
        }

        async function loadSleepFromAPI() {
            if (!currentUserId) return;
            try {
                const res = await authFetch(`${API_BASE}/api/health/${currentUserId}?type=sleep&days=1`, { headers: authHeaders() });
                const data = await res.json();
                const metrics = data?.metrics;
                if (!metrics?.length) return;
                const latest = metrics[metrics.length - 1];
                // Prawdziwe godziny z check-inu albo z zegarka. Wcześniej stała tu
                // tablica [null,'5h 0m','6h 0m','7h 0m','7h 45m','8h 30m'] i ocena
                // 1-5 wybierała z niej pozycję — czyli apka POKAZYWAŁA WYMYŚLONY
                // CZAS SNU, mając prawdziwy w tym samym wierszu bazy.
                const godziny = Number(latest.value);
                if (!Number.isFinite(godziny) || godziny <= 0) return;
                const timeStr = formatSleepHours(godziny);
                const el = document.getElementById('sleep-today');
                if (el) { el.textContent = timeStr; updateSleepRing(); }
            } catch(e) { /* zostaje domyślne */ }
        }

        async function loadRestingHRFromAPI() {
            if (!currentUserId) return;
            try {
                const res = await authFetch(`${API_BASE}/api/health/${currentUserId}?type=hr&days=7`, { headers: authHeaders() });
                const data = await res.json();
                const metrics = data?.metrics;
                if (!metrics?.length) return;
                const latest = metrics[metrics.length - 1];
                const bpm = Math.round(latest.value);
                if (!bpm || bpm <= 0) return;
                const el = document.getElementById('home-resting-hr-value');
                if (el) el.textContent = bpm;
            } catch(e) { /* zostaje domyślne */ }
        }

        async function loadReadinessDelta() {
            if (!currentUserId) return;
            try {
                const res = await authFetch(`${API_BASE}/api/health/${currentUserId}?type=readiness&days=2`, { headers: authHeaders() });
                const data = await res.json();
                const metrics = data?.metrics;
                if (!metrics || metrics.length === 0) return;
                const today = Math.round(metrics[metrics.length - 1].value);
                updateReadiness(today);
                const deltaEl = document.getElementById('readiness-delta');
                if (!deltaEl) return;
                if (metrics.length >= 2) {
                    const yesterday = Math.round(metrics[metrics.length - 2].value);
                    const diff = today - yesterday;
                    if (diff > 0) {
                        deltaEl.textContent = `+${diff}% ${t('home.vs.yesterday')}`;
                        deltaEl.style.color = '#6B8F71';
                    } else if (diff < 0) {
                        deltaEl.textContent = `${diff}% ${t('home.vs.yesterday')}`;
                        deltaEl.style.color = '#C07264';
                    } else {
                        deltaEl.textContent = `0% ${t('home.vs.yesterday')}`;
                        deltaEl.style.color = '#6B6B6B';
                    }
                }
            } catch(e) {}
        }


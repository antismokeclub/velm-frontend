        // --- Theme — Cal AI: czarno-biały, bez kolorowych akcentów ---
        function applyTheme(name) {
            const r = document.documentElement;
            r.style.setProperty('--primary-color', '#1A1A1A');
            r.style.setProperty('--accent-color',  '#1A1A1A');
            r.style.setProperty('--surface-alt',   '#F0EDE8');
            r.style.setProperty('--text-secondary', '#6B6B6B');
            document.body.setAttribute('data-theme', 'cal');
            // Kolory treningowe — stałe, niezależne od tematu
            TYPE_COLORS.easy     = '#6B8F71';  // sage — regeneracja
            TYPE_COLORS.walkrun  = '#8BA896';  // light sage
            TYPE_COLORS.long     = '#7B98B0';  // steel — długi
            TYPE_COLORS.cross    = '#7B98B0';  // steel
            TYPE_COLORS.tempo    = '#C4A35A';  // amber — tempo
            TYPE_COLORS.interval = '#C07264';  // terracotta — interwały
            TYPE_COLORS.rest     = '#E5E5E5';  // ash — odpoczynek
        }

        applyTheme('cal');

        const INTENSITY_MAP = {
            easy:     { poziom: 'niska' },
            walkrun:  { poziom: 'niska' },
            cross:    { poziom: 'srednia' },
            long:     { poziom: 'srednia' },
            tempo:    { poziom: 'wysoka' },
            interval: { poziom: 'maks' },
        };
        // Backend zapisuje poziom po polsku („niska"), a etykiety typów też były tu
        // wpisane po polsku, więc Anglik widział „Niska". Oba idą teraz przez t().
        function intensywnoscTxt(day) {
            const p = String(day?.intensywnosc || INTENSITY_MAP[day?.typ]?.poziom || '').toLowerCase();
            return ['niska', 'srednia', 'wysoka', 'maks'].includes(p) ? t('intens.' + p) : '—';
        }

        // Siedem dni planu nad kartą dnia. Stuknięcie otwiera ten dzień w kalendarzu.
        function _pasekTygodnia(dni) {
            const el = document.getElementById('home-week'), dzis = todayStr();
            if (!el) return;
            const ma = dni?.length && dni.some(d => d.data === dzis);
            el.hidden = !ma;
            if (!ma) { el.innerHTML = ''; return; }
            el.innerHTML = dni.slice(0, 7).map(d => {
                const dt = dzienLokalny(d.data), wolne = !d.typ || d.typ === 'rest', dz = d.data === dzis;
                const opis = `${_i18nDate(dt, { weekday: 'long' })}, ${TYPE_LABEL(d.typ || 'rest')}${wolne ? '' : ' ' + dystTxt(d.dystans_km)}`;
                return `<button type="button" class="${dz ? 'dzis' : ''}" data-d="${d.data}" aria-label="${sanitizeHTML(opis)}"${dz ? ' aria-current="date"' : ''}>
                    <span>${_i18nDate(dt, { weekday: 'short' }).replace('.', '')}</span><b>${wolne ? '–' : dyst(d.dystans_km)}</b><i style="background:${wolne ? 'transparent' : TYPE_COLORS[d.typ] || '#6B8F71'}"></i></button>`;
            }).join('');
            el.querySelectorAll('button').forEach(b => { b.onclick = () => { calDayClick(b.dataset.d); switchView('calendar'); }; });
        }

        /** Rysuje kartę dnia. Wszystkie stany idą tędy, więc nic nie zostaje po poprzednim. */
        function _kartaDnia({ tytul, obok, km, kafelki, opis, przyciski }) {
            const el = document.getElementById('home-main-workout-card');
            if (!el) return;
            el.innerHTML = `
                <div class="n-dzis-glowa"><h1>${sanitizeHTML(tytul)}</h1>${obok ? `<span>${sanitizeHTML(obok)}</span>` : ''}</div>
                ${km ? `<div class="n-duza">${dyst(km)}<small>${jednDyst()}</small></div>` : ''}
                ${kafelki?.length ? `<div class="n-kafelki">${kafelki.map(k => `<div><span>${sanitizeHTML(k.n)}</span><b>${sanitizeHTML(k.w)}</b></div>`).join('')}</div>` : ''}
                ${opis ? `<p>${sanitizeHTML(tekstJedn(opis))}</p>` : ''}
                <div class="n-przyciski"></div>`;
            const box = el.querySelector('.n-przyciski');
            (przyciski || []).forEach((p, i) => {
                if (p.gotowe) { box.insertAdjacentHTML('beforeend', `<div class="n-gotowe">✓ ${t(p.gotowe)}</div>`); return; }
                const b = document.createElement('button');
                b.type = 'button'; b.textContent = t(p.t); b.onclick = p.f;
                b.className = i === 0 && !p.drugi ? 'n-glowny' : 'n-drugi';
                box.appendChild(b);
            });
        }

        const _zapytajTrenera = day => ({ t: 'home.ask', drugi: true, f: () => enterCoachWithContext({ source: 'home_today', date: todayStr(), trainingRef: day ? (day.dystans_km || '') + 'km ' + day.typ : null }) });
        let _dniDomu = null;

        function _fillTodayCard(dni) {
            _dniDomu = dni;
            _pasekTygodnia(dni);
            const bezBiegu = () => { window._todayTyp = 'rest'; window._todayKm = 0; window._todayStruktura = null; window._todayPace = ''; };
            const nowyPlan = { t: 'home.newplan', f: () => generateNewPlan() }, spozaPlanu = { t: 'home.extra', drugi: true, f: () => openCheckinSpozaPlanu(todayStr()) };

            if (!dni?.length) {
                bezBiegu();
                _kartaDnia({ tytul: t('today.noplan'), przyciski: [nowyPlan, spozaPlanu] });
                return _odswiezForme();
            }

            // NIE `const todayStr = todayStr()` — lokalne wiązanie przesłoniłoby funkcję
            // globalną i dało ReferenceError przy każdym rysowaniu karty.
            const todayIso = todayStr();
            const day = dni.find(d => d.data === todayIso);
            // Plan się skończył albo jeszcze nie zaczął: nie zgadujemy cudzego dnia jako dzisiejszego.
            if (!day) {
                bezBiegu();
                _kartaDnia({ tytul: t('today.planexpired'), opis: t('today.planexpired.d'), przyciski: [nowyPlan, spozaPlanu] });
                return _odswiezForme();
            }

            if (!day.typ || day.typ === 'rest') {
                bezBiegu();
                _kartaDnia({ tytul: t('wtype.rest'), opis: day.opis || t('cal.rest.a'), przyciski: [_zapytajTrenera(null), spozaPlanu] });
                return _odswiezForme();
            }

            window._todayTyp = day.typ;
            window._todayKm  = day.dystans_km || 0;
            // Realna struktura treningu (powtórzenia, odcinek, tempo odcinka) — ta sama, którą
            // pokazuje kalendarz. Bez niej check-in proponował sztywne 8 × 400 m.
            window._todayStruktura = day.struktura || null;
            window._todayPace = day.tempo_min_km || '';

            const strefa = strefaDnia(day), czas = _calcMinuty(day.dystans_km, day.tempo_min_km);
            const zrobione = localStorage.getItem('velm_checkin_post_done') === todayIso;
            _kartaDnia({
                tytul: TYPE_LABEL(day.typ) || day.typ,
                obok: czas ? t('home.approx').replace('{t}', czas) : '',
                km: day.dystans_km,
                kafelki: [
                    day.tempo_min_km ? { n: t('home.pace') + ', ' + jednTempo(), w: tempo(day.tempo_min_km) } : null,
                    strefa ? (strefa.bpm ? { n: t('home.hr'), w: strefa.bpm } : { n: t('home.hrzone'), w: strefa.nazwa }) : null
                ].filter(Boolean),
                opis: day.opis,
                przyciski: [zrobione ? { gotowe: 'home.saved' } : { t: 'home.save', f: () => openCheckin('post', window._todayTyp, window._todayKm) }, _zapytajTrenera(day)]
            });
            _odswiezForme();
        }
        // Rada przy gotowości zależy od dzisiejszego treningu, więc rysuje się po karcie dnia.
        function _odswiezForme() { if (window._lab) _rysujForme(window._lab); }
        // Po zapisanym check-inie przycisk „Zapisz trening" zmienia się w potwierdzenie.
        function updatePostCheckinBanner() { if (_dniDomu) _fillTodayCard(_dniDomu); }


        async function loadTodayCard() {
            if (!currentUserId) return;

            let dni = calendarPlan?.dni;

            if (!dni?.length) {
                try {
                    // apiFetch zamiast gołego fetch: daje darmowe odświeżenie tokenu
                    // po 401 i ROZRÓŻNIA awarię sieci (brak .status) od odpowiedzi
                    // serwera z kodem (.status). Wcześniej `await res.json()` rzucało
                    // na każdej odpowiedzi nie-JSON (np. stronie błędu Railway przy
                    // zimnym starcie), a catch pokazywał „Brak połączenia z serwerem".
                    const data = await apiFetch(`/api/plan/${currentUserId}`);
                    zapiszStrefy(data);
                    // Obiekt błędu (bez .dni) nie może trafić do WSPÓLNEGO calendarPlan —
                    // Dom ma własny fallback więc pokazywał coś (mylące „działa"),
                    // ale Kalendarz dziedziczył „plan" bez dni i renderował pustą siatkę.
                    const plan = data?.plan?.plan ?? data?.plan ?? null;
                    dni = plan?.dni;
                    if (plan?.dni && !calendarPlan) calendarPlan = plan;
                } catch (e) {
                    console.error('loadTodayCard: pobranie planu —', e?.status || '(sieć)', e?.message || e);
                    _kartaDnia({ tytul: e?.status ? t('err.server') : t('err.noserver'), przyciski: [{ t: 'com.retry', f: loadTodayCard }] });
                    return;
                }
            }

            // Render trzymamy POZA catchem sieciowym: błąd rysowania to nie jest
            // awaria połączenia i nie wolno go tak podpisywać. Wcześniej wspólny
            // catch zamieniał każdy wyjątek w „Brak połączenia z serwerem" i przy
            // okazji połykał go bez logu, więc nie dało się tego zdiagnozować.
            try {
                _fillTodayCard(dni);
                updatePostCheckinBanner();
            } catch (e) {
                console.error('loadTodayCard: render —', e?.message || e, e);
            }
        }

        // --- Plan Changes ---
        async function loadPlanChanges() {
            if (!currentUserId) return;
            try {
                const res = await authFetch(`${API_BASE}/api/plan-changes/${currentUserId}`, { headers: authHeaders() });
                const data = await res.json();
                const changes = data.changes || [];
                const section = document.getElementById('plan-changes-section');
                const list = document.getElementById('plan-changes-list');
                if (!section || !list) return;

                if (!changes.length) { section.style.display = 'none'; return; }

                section.style.display = 'block';
                list.innerHTML = changes.map(c => {
                    const fromEmoji = TYPE_EMOJI[c.original_typ] || velmIkona('nieznane', 11);
                    const toEmoji = TYPE_EMOJI[c.new_typ] || velmIkona('nieznane', 11);
                    const fromLabel = TYPE_LABEL(c.original_typ) || c.original_typ || '—';
                    const toLabel = TYPE_LABEL(c.new_typ) || c.new_typ || '—';
                    const hasChange = c.new_day && c.new_day !== c.original_day;
                    // „2026-12-26" to zapis z bazy, nie dla człowieka → „sob., 26 gru".
                    const dzienTxt = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '')
                        ? new Date(d + 'T12:00:00').toLocaleDateString(_appLang, { weekday: 'short', day: 'numeric', month: 'short' })
                        : sanitizeHTML(d || '—');
                    // Ten sam dzień, inny trening (interwały → lekki bieg). Wcześniej
                    // każda taka zmiana podpisywana była jako „pominięty".
                    const innyTrening = !hasChange && c.new_typ && c.new_typ !== 'rest' && c.new_typ !== c.original_typ;

                    return `<div style="background:var(--surface-color);border:1px solid rgba(235,235,235,0.5);border-left:3px solid var(--primary-color);border-radius:14px;box-shadow:0 2px 12px rgba(0,0,0,0.03);padding:12px 14px;animation:fadeInUp 0.25s ease both;">
                        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
                            <span style="font-size:11px;font-weight:700;color:#6B6B6B;text-transform:uppercase;letter-spacing:0.08em;">${t('today.planchange')}</span>
                            <span style="font-size:11px;color:#C8C2B8;">${new Date(c.created_at).toLocaleDateString(_appLang,{day:'numeric',month:'short'})}</span>
                        </div>
                        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;font-size:14px;">
                            <span style="font-weight:600;color:#111;">${dzienTxt(c.original_day)}</span>
                            <span style="color:#6B6B6B;">${fromEmoji} ${sanitizeHTML(fromLabel)}</span>
                            ${hasChange || innyTrening ? `<span style="color:#C8C2B8;">→</span>${hasChange ? `<span style="font-weight:600;color:#111;">${dzienTxt(c.new_day)}</span>` : ''}${hasChange && c.new_typ === c.original_typ ? '' : `<span style="color:#6B6B6B;">${toEmoji} ${sanitizeHTML(toLabel)}</span>`}` : `<span style="color:#C8C2B8;font-size:12px;">${t('today.skipped')}</span>`}
                        </div>
                        ${c.reason ? `<div style="font-size:12px;color:#6B6B6B;margin-top:4px;line-height:1.4;">${sanitizeHTML(c.reason)}</div>` : ''}
                    </div>`;
                }).join('');
            } catch(e) { console.error('loadPlanChanges:', e); }
        }

        // ── GOTOWOŚĆ I START ──────────────────────────────────────────────────
        //
        // Jedno zapytanie do /api/lab zamiast czterech do /api/health: gotowość, sen, tętno
        // i prognoza mają na Domu i w Laboratorium te same liczby, bo to te same dane.
        let _labKiedy = 0;
        /** `skok`: zawodnik właśnie coś zapisał, więc pokazujemy, jak zmieniła się Dyscyplina. 'wstecz' = dopisał miniony dzień. */
        async function loadHomeForma(odNowa, skok) {
            if (!currentUserId) return;
            if (!odNowa && window._lab && Date.now() - _labKiedy < 60000) return _rysujForme(window._lab);
            try {
                const przed = window._lab?.dyscyplina?.wynik, d = await apiFetch('/api/lab/' + currentUserId);
                window._lab = d; _labKiedy = Date.now();
                _rysujForme(d);
                if (skok) _dysSkok(przed, d.dyscyplina, skok !== 'wstecz');
                if (odNowa && document.getElementById('view-charts')?.classList.contains('active')) loadLab();
            } catch (e) { console.error('loadHomeForma:', e?.message || e); }
        }

        const KOLOR_FORMY = s => (s >= 70 ? '#4A6B50' : s >= 45 ? '#8A6A1F' : '#A4513F');
        const senTxt = h => { const m = Math.round(Number(h) * 12) * 5; return Math.floor(m / 60) + '\u00a0h' + (m % 60 ? ' ' + (m % 60) + '\u00a0min' : ''); };   // do 5 minut, jak w check-inie

        /** Dlaczego gotowość jest taka: dwa, trzy krótkie zdania z prawdziwych danych. */
        function powodyGotowosci(r) {
            const d = r?.dane || {}, z = [];
            if (d.sen) {
                const roz = d.senBaza ? d.sen - d.senBaza : 0;
                z.push(t('rd.sleep').replace('{h}', senTxt(d.sen)) + (roz <= -0.5 ? t('rd.sleep.less') : roz >= 0.5 ? t('rd.sleep.more') : '') + '.');
            }
            const tetnoW = d.tetno && d.tetnoBaza ? Math.round(d.tetno - d.tetnoBaza) : null, hrvN = d.hrv && d.hrvBaza ? d.hrv < d.hrvBaza * 0.9 : null;
            if (tetnoW >= 4) z.push(t('rd.hr.up').replace('{n}', tetnoW));
            if (hrvN) z.push(t('rd.hrv.down'));
            if (!(tetnoW >= 4) && !hrvN) { if (tetnoW != null && hrvN != null) z.push(t('rd.both.ok')); else if (tetnoW != null) z.push(t('rd.hr.ok')); }
            if (r?.karaObciazenie >= 8) z.push(t('rd.hardyday'));
            return z.length ? z.slice(0, 3).join(' ') : t('rd.energy');
        }

        async function porannyCheckin() { if (maZgodeZdrowie() || await poprosOZgodeZdrowie('zg.po.checkin')) openCheckin('morning'); }

        function _radaDnia(score) {
            const typ = window._todayTyp, mocny = typ === 'tempo' || typ === 'interval';
            if (!typ || typ === 'rest') return t(score >= 45 ? 'rd.rest.hi' : 'rd.rest.lo');
            if (score >= 70) return t(mocny ? 'rd.hard.hi' : 'rd.easy.hi');
            if (score < 45) return t('rd.lo');
            if (mocny) return t('rd.hard.mid');
            const wolniej = tempo(window._todayPace).split('–').pop();
            return /\d:\d/.test(wolniej) ? t('rd.easy.mid').replace('{p}', wolniej) : t('rd.easy.mid0');
        }

        function _rysujForme(d) {
            const el = document.getElementById('home-ready'), r = d?.readiness;
            _dysPasekDomu(d?.dyscyplina);
            _pushPytanie(d?.dyscyplina);
            if (_pushWtyczka()) _pushZaplanuj(d?.dyscyplina).catch(e => console.error('powiadomienia:', e?.message || e));
            if (el) {
                const swieze = r && r.date === todayStr();
                if (swieze) {
                    el.innerHTML = `<button type="button" class="n-gotowosc"><span class="n-liczba" style="color:${KOLOR_FORMY(r.score)}"><b>${r.score}</b><small>${t('lab.ready.title').toLowerCase()}</small></span>
                        <span class="n-opis"><strong>${sanitizeHTML(_radaDnia(r.score))}</strong><span>${sanitizeHTML(powodyGotowosci(r))}</span></span></button>`;
                    el.firstChild.onclick = () => openMetricDetails('body');
                    el.hidden = false;
                } else if (_juzRano() && localStorage.getItem('velm_checkin_morning_done') !== todayStr()) {
                    // Bez dzisiejszego check-inu stara liczba udawałaby dzisiejszą.
                    el.innerHTML = `<div class="n-pytanie"><strong>${t('rd.none')}</strong><span>${t('rd.none.d')}</span><button type="button" class="n-drugi obrys">${t('home.checkin.start')}</button></div>`;
                    el.querySelector('button').onclick = porannyCheckin;
                    el.hidden = false;
                } else { el.hidden = true; el.innerHTML = ''; }
            }
            _rysujStart(d?.racePrediction);
        }

        function _rysujStart(rp) {
            const el = document.getElementById('home-race'), o = window._userOnb;
            if (!el) return;
            const pokaz = (html, klik) => { el.innerHTML = `<button type="button" class="n-start">${html}</button>`; el.firstChild.onclick = klik; el.hidden = false; };
            const data = dataStartu(o), dni = data ? Math.round((dzienLokalny(data) - dzienLokalny(todayStr())) / 86400000) : null;
            if (dni === 0) return pokaz(`<span class="n-wiersz"><strong>${t('race.today')}</strong></span><span class="n-szary">${t('race.today.sub')}</span>`, () => switchView('coach'));
            // Cel „dla zdrowia" i powrót nie mają startu, więc o niego nie pytamy.
            if (!['time', 'distance'].includes(o?.goalId) && !(dni > 0)) { el.hidden = true; return; }
            if (!(dni > 0)) return pokaz(`<span class="n-wiersz"><strong>${t('rc.add')}</strong><span aria-hidden="true">→</span></span><span class="n-szary">${t('rc.add.d')}</span>`, () => { switchView('settings'); openSettingsPane('cel'); });

            const nazwa = _labDystans(rp) || t('rc.race'), wielka = nazwa.charAt(0).toUpperCase() + nazwa.slice(1);
            const tytul = dni === 1 ? t('rc.tomorrow').replace('{d}', wielka) : t('rc.in').replace('{d}', wielka).replace('{n}', dni);
            const cel = rp?.goalTimeSec, teraz = rp?.current?.predictedSec, roz = cel && teraz ? teraz - cel : null;
            pokaz(`<span class="n-wiersz"><strong>${tytul}</strong>${cel ? `<span class="n-szary">${t('rc.goal').replace('{t}', _labFmtRaceTime(cel))}</span>` : ''}</span>` + (teraz
                ? `<span class="n-wiersz"><b class="n-czas">${_labFmtRaceTime(teraz)}</b>${roz == null ? `<span class="n-szary">${t('rc.now')}</span>`
                    : `<span class="n-roznica ${roz > 0 ? 'brak' : ''}">${t(roz > 0 ? 'rc.short' : 'rc.ahead').replace('{t}', _labFmtRaceTime(Math.abs(roz)))}</span>`}</span>`
                : `<span class="n-szary">${t('rc.nopred')}</span>`), () => switchView('charts'));
        }

        async function loadStreak() {
            if (!currentUserId) return;
            try {
                const data = await apiFetch(`/api/streak/${currentUserId}`);
                // API oddaje obiekt { current, longest }. Czytany jak liczba dawał „[object
                // Object] dni" i karta nigdy się nie pokazywała.
                const streak = Number(data.streak?.current) || 0;
                // Seria zapamiętana globalnie — ekran powitalny Trenera pokazuje ją bez własnego zapytania.
                window.currentStreak = streak;
                const card = document.getElementById('streak-card');
                if (card) { card.textContent = t('home.streak.row').replace('{n}', streak); card.hidden = streak < 2; }
            } catch(e) {}
        }

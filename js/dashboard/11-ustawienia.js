        // Konto: rozwijane formularze (email / hasło) pod wierszami listy
        function toggleAccountSection(id) {
            const el = document.getElementById(id);
            if (!el) return;
            const willOpen = el.style.display === 'none';
            document.querySelectorAll('#s-pane-konto .sd-acc-form').forEach(f => { if (f !== el) f.style.display = 'none'; });
            el.style.display = willOpen ? 'block' : 'none';
        }

        function _celDistLabel(onb) {
            const map = { '5k':'5 km', '10k':'10 km', 'half':t('dist.half'), 'marathon':t('dist.marathon'), 'ultra':t('dist.ultra.full'), 'other':t('dist.own.full') };
            // Dystans TEGO celu, który jest ustawiony. Stare pola zostają w profilu, więc po zmianie
            // z półmaratonu na maraton stał tu dalej półmaraton, a po rejestracji na maraton „10 km".
            const czas = onb.goalId === 'time', dystans = onb.goalId === 'distance';
            if (!czas && !dystans) return onb.goalId ? t('gw.type.' + onb.goalId) : t('set.plan.running');
            const d = czas ? onb.time_distance : (onb.endurance_dist || onb.distance_distance);
            const wlasny = czas ? onb.time_custom_dist : (onb.endurance_dist ? onb.customDist ?? onb.distance_custom_dist : onb.distance_custom_dist);
            if ((d === 'other' || d === 'other_dist') && wlasny) return dystTxt(Number(wlasny));
            return map[d] || t('set.plan.running');
        }
        // Etykieta celu dopasowana do typu: cel czasowy → "10 km · 45:00", dystansowy → sam dystans.
        function _celGoalLabel(onb) {
            const dist = _celDistLabel(onb);
            const h = parseInt(onb.time_target_hours) || 0;
            const m = parseInt(onb.time_target_mins);
            const s = parseInt(onb.time_target_secs) || 0;
            const maCzas = onb.goalId === 'time' || (onb.goalId === 'distance' && !onb.distance_time_none);
            if (maCzas && !isNaN(m) && (h > 0 || m > 0)) {
                const t = h > 0
                    ? h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
                    : m + ':' + String(s).padStart(2, '0');
                return dist + ' · ' + t;
            }
            return dist;
        }
        function _fmtPlDate(d) {
            try { return dzienLokalny(d).toLocaleDateString(_appLang, { day:'numeric', month:'long', year:'numeric' }); }
            catch(e) { return '—'; }
        }
        function _setText(ids, txt) {
            ids.forEach(id => { const el = document.getElementById(id); if (el) el.textContent = txt; });
        }

        // Wypełnia panele "Cel i plan" + "Twój cel" realnymi danymi (bez zmyślania —
        // brak daty zawodów => myślnik/CTA, postęp = kalendarzowy do dnia startu).
        async function renderGoalPanes(user, planData) {
            const onb = user?.onboarding_data ?? {};
            window._settingsOnb = onb;
            // Zapamiętane argumenty — po zmianie języka _refreshActiveView()
            // przerysowuje ten panel bez wołania loadSettings() (patrz 12-i18n.js).
            window._settingsGoalArgs = { user, planData };
            const raceDate = dataStartu(onb);
            _setText(['cel-sum-dist','cel-d-dist'], _celGoalLabel(onb));

            // Cel „dla zdrowia" i powrót nie mają zawodów, więc nie prosimy o ich datę.
            let dateTxt = '—', leftTxt = ['time', 'distance'].includes(onb.goalId) ? t('set.setracedate') : '—', pct = null;
            if (raceDate) {
                dateTxt = _fmtPlDate(raceDate);
                const now = new Date(); now.setHours(0,0,0,0);
                const target = dzienLokalny(raceDate);
                const daysLeft = Math.round((target - now) / 86400000);
                if (daysLeft > 0) {
                    const weeks = Math.round(daysLeft / 7);
                    leftTxt = weeks >= 1 ? tp('set.weeks', weeks) : tp('set.days', daysLeft);
                    let start = user?.created_at ? new Date(user.created_at) : null;
                    if (!start || isNaN(start.getTime()) || start >= target) start = new Date(target.getTime() - 180 * 86400000);
                    const total = target - start;
                    pct = total > 0 ? Math.min(100, Math.max(0, Math.round((now - start) / total * 100))) : null;
                } else {
                    leftTxt = daysLeft === 0 ? t('set.raceday') : t('set.racepast');
                    pct = 100;
                }
            }
            _setText(['cel-sum-date','cel-d-date'], dateTxt);
            _setText(['cel-sum-left','cel-d-left'], leftTxt);

            const pctTxt = pct === null ? '—' : pct + '%';
            _setText(['cel-sum-pct','cel-ring-pct'], pctTxt);
            window._celPct = pct;
            const bar = document.getElementById('cel-sum-bar');
            if (bar) setTimeout(() => { bar.style.width = (pct === null ? 0 : pct) + '%'; }, 60);
            const ring = document.getElementById('cel-ring-fill');
            if (ring) setTimeout(() => { ring.style.strokeDashoffset = (395.8 * (1 - (pct === null ? 0 : pct) / 100)).toFixed(1); }, 60);
            const motiv = document.getElementById('cel-d-motiv');
            if (motiv && pct !== null) motiv.textContent = t(pct >= 75 ? 'goal.motiv.high' : pct >= 40 ? 'goal.motiv.mid' : 'goal.motiv.low');

            // Ten tydzień — realne treningi (Pn–Nd zawierający dziś)
            try {
                const uid = localStorage.getItem('velm_user_id');
                const res = await authFetch(`${API_BASE}/api/workouts/${uid}?days=14`, { headers: authHeaders() });
                const data = res.ok ? await res.json() : {};
                const workouts = data.workouts ?? [];
                const today = new Date(); today.setHours(0,0,0,0);
                const dow = (today.getDay() + 6) % 7; // 0=Pn
                const monday = addDays(today, -dow);
                const weekEnd = addDays(monday, 7);
                const doneDays = new Set();
                workouts.forEach(w => {
                    const ds = w.date || (w.logged_at ? w.logged_at.split('T')[0] : null);
                    if (!ds) return;
                    const wd = dzienLokalny(ds);
                    if (wd >= monday && wd < weekEnd) doneDays.add((wd.getDay() + 6) % 7);
                });
                const plannedSet = new Set(_daysToIdx(onb.selectedDays));
                const planned = plannedSet.size || onb.daysPerWeek || doneDays.size;
                const countEl = document.getElementById('cel-d-week-count');
                if (countEl) countEl.textContent = t('set.weekdone').replace('{a}', doneDays.size).replace('{b}', planned);
                const wk = document.getElementById('cel-d-week');
                if (wk) {
                    const labels = _dayNamesShort();
                    wk.innerHTML = labels.map((lb, i) => {
                        const done = doneDays.has(i);
                        const isToday = i === dow;
                        const cls = 'sd-day' + (done ? ' done' : '') + (isToday ? ' today' : '');
                        const inner = done
                            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5F8368" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>'
                            : (plannedSet.has(i)
                                ? '<span style="width:6px;height:6px;border-radius:50%;background:#C9C0B2;"></span>'
                                : '<span style="color:#C9C0B2;font-size:12px;line-height:1;">–</span>');
                        return `<div class="${cls}"><span class="sd-day-lbl">${lb}</span><span class="sd-day-dot">${inner}</span></div>`;
                    }).join('');
                }
            } catch(e) { /* zostaw myślniki */ }
        }

        async function loadSettings() {
            const userId = localStorage.getItem('velm_user_id');
            if (!userId) return;
            backToSettingsMenu();   // wejście w ustawienia zawsze pokazuje menu
            // PRZED fetchem: gdy zapytanie padnie, wiersze profilu zostawały na
            // polskich wartościach domyślnych z markupu (te elementy wypełnia JS,
            // więc nie mają data-i18n). _refreshProfilRows ma własny fallback z t().
            _refreshProfilRows();
            loadSubscriptionSection();
            try {
                const [userRes, planRes] = await Promise.all([
                    authFetch(`${API_BASE}/api/user/${userId}`, { headers: authHeaders() }),
                    authFetch(`${API_BASE}/api/plan/${userId}`, { headers: authHeaders() })
                ]);
                const { user } = userRes.ok ? await userRes.json() : {};
                const planData = planRes.ok ? await planRes.json() : {};
                const onb = user?.onboarding_data ?? {};
                const raceDate = dataStartu(onb);

                // Profil — avatar initials + editable fields
                const name = user?.name ?? onb.name ?? '—';
                const sName = document.getElementById('settings-name-display');
                if (sName) sName.textContent = name;
                const editName = document.getElementById('settings-edit-name');
                if (editName) editName.value = onb.name ?? user?.name ?? '';
                const editWeight = document.getElementById('settings-edit-weight');
                if (editWeight && onb.weight) editWeight.value = onb.weight;
                const editHeight = document.getElementById('settings-edit-height');
                if (editHeight && onb.height) editHeight.value = onb.height;
                const sInitials = document.getElementById('settings-initials');
                if (sInitials) sInitials.textContent = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?';
                const sEmail = document.getElementById('settings-email');
                if (sEmail) sEmail.textContent = user?.email ?? '—';
                const kEmail = document.getElementById('konto-email');
                if (kEmail) kEmail.textContent = user?.email ?? '—';
                const sId = document.getElementById('settings-user-id');
                if (sId) sId.textContent = userId.slice(0, 8) + '...';

                // Nowe pola profilu
                const editAge = document.getElementById('settings-edit-age');
                const wiek = wiekZProfilu(onb);
                if (editAge && wiek) { editAge.value = wiek; editAge.dataset.bylo = wiek; }
                const editSex = document.getElementById('settings-edit-sex');
                // Rejestracja zapisuje płeć jako male/female/other, ten ekran jako M/K/I.
                if (editSex) editSex.value = onb.sex || ({ male: 'M', female: 'K', other: 'I' })[onb.gender] || '';
                _settingsSelectedDays = _daysToIdx(onb.selectedDays);
                document.querySelectorAll('.s-day-btn').forEach((btn, i) => {
                    btn.classList.toggle('selected', _settingsSelectedDays.includes(i));
                });
                selectSettingsLang(onb.language ?? 'pl');

                // Twój cel — inputs
                const editRaceDate = document.getElementById('settings-edit-race-date');
                const editTimeGoal = document.getElementById('settings-edit-time-goal');
                const editWeeklyKm = document.getElementById('settings-edit-weekly-km');
                if (editRaceDate && raceDate) editRaceDate.value = raceDate;
                if (editTimeGoal && onb.time_target_mins) {
                    const tg = onb.time_target_hours
                        ? onb.time_target_hours + ':' + String(onb.time_target_mins).padStart(2,'0') + ':' + String(onb.time_target_secs || 0).padStart(2,'0')
                        : onb.time_target_mins + ':' + String(onb.time_target_secs || 0).padStart(2,'0');
                    editTimeGoal.value = tg;
                }
                if (editWeeklyKm && onb.weekly_km) editWeeklyKm.value = onb.weekly_km;

                // Plan treningowy — cel tygodnia
                const planGoalEl = document.getElementById('settings-plan-goal');
                const plan = planData?.plan?.plan;
                if (planGoalEl) {
                    planGoalEl.textContent = plan?.cel_tygodnia || t('set.noplan');
                }

                // Cel i plan / Twój cel — realne dane (ring, podsumowanie, ten tydzień)
                renderGoalPanes(user, planData);
                _refreshProfilRows();
            } catch (e) { /* zostaw placeholdery */ }
        }

        function copyUserId() {
            const userId = localStorage.getItem('velm_user_id');
            if (!userId) return;
            navigator.clipboard.writeText(userId).then(() => {
                const el = document.getElementById('settings-user-id');
                if (el) { const orig = el.textContent; el.textContent = t('com.copied'); setTimeout(() => el.textContent = orig, 1500); }
            }).catch(() => {});
        }

        async function saveProfileSettings() {
            const userId = localStorage.getItem('velm_user_id');
            if (!userId) return;
            // Bez ani jednego dnia zapis pomijał dni po cichu i mówił „Zapisano".
            if (document.querySelector('.s-day-btn') && !_settingsSelectedDays.length) { showVelmToast(t('prof.days.min'), true); return; }
            const updates = {};
            const nameVal = document.getElementById('settings-edit-name')?.value?.trim();
            const weightVal = parseFloat(document.getElementById('settings-edit-weight')?.value);
            const heightVal = parseFloat(document.getElementById('settings-edit-height')?.value);
            if (nameVal) updates.name = nameVal;
            if (weightVal && weightVal > 0) updates.weight = weightVal;
            if (heightVal && heightVal > 0) updates.height = heightVal;
            const ageVal = parseInt(document.getElementById('settings-edit-age')?.value);
            // Rocznik tylko po zmianie wieku, i taki, żeby wiek wyszedł dokładnie ten wpisany.
            const wiekBylo = parseInt(document.getElementById('settings-edit-age')?.dataset.bylo);
            if (ageVal >= 10 && ageVal <= 99 && ageVal !== wiekBylo) {
                const rok = new Date().getFullYear() - ageVal, o = window._userOnb || window._settingsOnb || {};
                updates.dob_y = wiekZProfilu({ ...o, dob_y: rok }) === ageVal ? rok : rok - 1;
            }
            const sexVal = document.getElementById('settings-edit-sex')?.value;
            if (sexVal) updates.sex = sexVal;
            if (_settingsSelectedDays.length > 0) { updates.selectedDays = _idxToDays(_settingsSelectedDays); updates.daysPerWeek = _settingsSelectedDays.length; }
            if (_settingsLang) updates.language = _settingsLang;
            if (Object.keys(updates).length === 0) return;
            try {
                const res = await authFetch(`${API_BASE}/api/user/${userId}`, {
                    method: 'PUT', headers: authHeaders(),
                    body: JSON.stringify(updates)
                });
                const data = await res.json();
                if (!data.success) throw new Error(apiErr(data));
                if (data.onboarding_data) window._userOnb = data.onboarding_data;
                const poleWieku = document.getElementById('settings-edit-age');
                if (poleWieku && ageVal) poleWieku.dataset.bylo = ageVal;
                showVelmToast(t('com.saved'), false);   // toast — działa z każdego podekranu profilu
                _refreshProfilRows();                // odśwież podglądy w menu profilu (bez resetu widoku)
            } catch(e) {
                showVelmToast(t('set.saveerr') + ' ' + e.message, true);
            }
        }

        // Podglądy wartości w wierszach menu Profilu ("więcej się dzieje").
        function _refreshProfilRows() {
            const LANG = { pl:'Polski', en:'English', fr:'Français', es:'Español', de:'Deutsch' };
            const nm = document.getElementById('settings-edit-name')?.value?.trim();
            const rn = document.getElementById('profil-row-name');
            if (rn) rn.textContent = nm || t('prof.name.sub');
            zapiszStanZgod(_zgody);
            const rd = document.getElementById('profil-row-dni');
            if (rd) rd.textContent = _settingsSelectedDays.length ? tp('prof.days.count', _settingsSelectedDays.length) : t('prof.days.sub');
            const rl = document.getElementById('profil-row-lang');
            if (rl) rl.textContent = (LANG[_settingsLang] || 'Polski') + ' · ' + t(wMilach() ? 'prof.mi' : 'prof.km').toLowerCase();
            document.querySelectorAll('[data-jedn-opt]').forEach(b => b.classList.toggle('sel', b.dataset.jednOpt === jednDyst()));
        }

        function toggleSettingsDay(btn, idx) {
            const pos = _settingsSelectedDays.indexOf(idx);
            if (pos >= 0) _settingsSelectedDays.splice(pos, 1);
            else _settingsSelectedDays.push(idx);
            btn.classList.toggle('selected', _settingsSelectedDays.includes(idx));
        }

        // ── ZGODY ────────────────────────────────────────────────
        // Regulamin jest konieczny, dane o zdrowiu dobrowolne. Prawdę trzyma serwer
        // (lib/zgody.js), tu jest tylko kopia, żeby nie pytać o coś, co już wiadomo.
        // Brak kopii (null) = nie wiemy, więc niczego nie blokujemy: serwer i tak odpowie 403.
        let _zgody = null;
        function zapiszStanZgod(z) {
            if (!z || typeof z !== 'object') return;
            _zgody = z;
            const w = document.getElementById('profil-row-zgody');
            if (w) w.textContent = t(z.zdrowie ? 'zg.row.on' : 'zg.row.off');
        }
        const maZgodeZdrowie = () => !_zgody || _zgody.zdrowie === true;

        async function _wyslijZgody(decyzja) {
            const d = await apiFetch('/api/user/' + currentUserId + '/consents', { method: 'PUT', body: decyzja });
            zapiszStanZgod(d?.zgody);
            return d?.zgody;
        }

        // Okno w stylu velmKomunikat. `budowa(karta, zamknij)` dokłada treść; wynik zamknij() wraca z obietnicy.
        function _oknoZgod(tytul, budowa) {
            return new Promise(gotowe => {
                document.getElementById('velm-zgody')?.remove();
                const tlo = document.createElement('div');
                tlo.className = 'velm-kom';
                tlo.id = 'velm-zgody';
                tlo.setAttribute('role', 'dialog');
                tlo.setAttribute('aria-modal', 'true');
                tlo.setAttribute('aria-labelledby', 'velm-zgody-t');
                const karta = document.createElement('div');
                karta.className = 'velm-kom-karta';
                const h = document.createElement('h2');
                h.id = 'velm-zgody-t';
                h.textContent = tytul;
                karta.appendChild(h);
                budowa(karta, wynik => { tlo.remove(); gotowe(wynik); });
                tlo.appendChild(karta);
                document.body.appendChild(tlo);
                (karta.querySelector('button, input') || karta).focus?.({ preventScroll: true });
            });
        }
        function _zgAkapit(karta, tekst, klasa) {
            const p = document.createElement('p');
            if (klasa) p.className = klasa;
            p.textContent = tekst;
            karta.appendChild(p);
            return p;
        }
        function _zgPrzycisk(karta, tekst, klasa, akcja) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = klasa;
            b.textContent = tekst;
            b.onclick = akcja;
            karta.appendChild(b);
            return b;
        }
        // „Akceptuję {r} i {p}." z linkami. Teksty są nasze, ale i tak składamy z węzłów, nie z HTML.
        function _zgRegulamin(cel) {
            const jez = _appLang === 'pl' ? 'pl' : 'en';
            const linki = { '{r}': ['/terms.html', 'zg.reg.r'], '{p}': ['/privacy.html', 'zg.reg.p'] };
            for (const kawalek of t('zg.reg').split(/(\{[rp]\})/)) {
                const l = linki[kawalek];
                if (!l) { cel.appendChild(document.createTextNode(kawalek)); continue; }
                const a = document.createElement('a');
                a.href = l[0] + '?lang=' + jez;
                a.target = '_blank';
                a.rel = 'noopener';
                a.textContent = t(l[1]);
                cel.appendChild(a);
            }
        }
        function _zgPole(karta, wypelnij) {
            const l = document.createElement('label');
            l.className = 'zg-pole';
            const c = document.createElement('input');
            c.type = 'checkbox';
            const s = document.createElement('span');
            wypelnij(s);
            l.append(c, s);
            karta.appendChild(l);
            return c;
        }

        // Konta sprzed regulaminu albo z jego starą wersją. Bez decyzji nie idziemy dalej,
        // ale zawsze można się wylogować albo usunąć konto.
        function ekranZgod() {
            return _oknoZgod(t('zg.scr.t'), (karta, zamknij) => {
                _zgAkapit(karta, t('zg.scr.p'));
                const reg = _zgPole(karta, _zgRegulamin);
                let zdr = null;
                if (!_zgody?.zdrowie) zdr = _zgPole(karta, s => {
                    s.appendChild(document.createTextNode(t('zg.zdr')));
                    const m = document.createElement('small');
                    m.textContent = t('zg.zdr.h');
                    s.appendChild(m);
                });
                const blad = _zgAkapit(karta, '', 'zg-blad');
                blad.setAttribute('role', 'alert');
                const dalej = _zgPrzycisk(karta, t('zg.scr.ok'), 's-btn-primary', async () => {
                    blad.textContent = '';
                    if (!reg.checked) { blad.textContent = t('zg.scr.need'); return; }
                    if (zdr && !zdr.checked && !confirm(t('zg.scr.bez'))) return;
                    dalej.disabled = true;
                    try {
                        await _wyslijZgody(zdr ? { terms: true, health: zdr.checked } : { terms: true });
                        zamknij(true);
                    } catch (e) {
                        blad.textContent = apiErr(e?.data, 'err.noserver');
                        dalej.disabled = false;
                    }
                });
                _zgPrzycisk(karta, t('acc.logout'), 's-btn-ghost', () => doLogout());
                _zgPrzycisk(karta, t('acc.delete'), 's-btn-ghost zg-maly', () => deleteAccount());
            });
        }

        /** Pyta o zgodę na dane o zdrowiu w miejscu, w którym jest potrzebna. true = jest zgoda. */
        async function poprosOZgodeZdrowie(powod) {
            if (_zgody?.zdrowie === true) return true;
            return _oknoZgod(t('zg.ask.t'), (karta, zamknij) => {
                if (powod) _zgAkapit(karta, t(powod));
                _zgAkapit(karta, t('zg.zdr'));
                _zgAkapit(karta, t('zg.zdr.h'), 'zg-drobne');
                const blad = _zgAkapit(karta, '', 'zg-blad');
                blad.setAttribute('role', 'alert');
                const tak = _zgPrzycisk(karta, t('zg.yes'), 's-btn-primary', async () => {
                    tak.disabled = true;
                    try { await _wyslijZgody({ health: true }); zamknij(true); }
                    catch (e) { blad.textContent = apiErr(e?.data, 'err.noserver'); tak.disabled = false; }
                });
                _zgPrzycisk(karta, t('zg.no'), 's-btn-ghost', () => zamknij(false));
            }).then(ok => ok === true);
        }

        // Opcje → Konto → Zgody
        function otworzZgody() {
            return _oknoZgod(t('zg.set.t'), (karta, zamknij) => {
                const z = _zgody || {};
                _zgAkapit(karta, t('zg.set.reg').replace('{v}', z.wersja || '2026-12-26'));
                const od = z.zdrowieOd ? new Date(z.zdrowieOd) : null;
                _zgAkapit(karta, z.zdrowie
                    ? t('zg.set.on').replace('{d}', od && !isNaN(od) ? od.toLocaleDateString(_appLang, { day: 'numeric', month: 'long', year: 'numeric' }) : '')
                    : t('zg.set.off'));
                if (z.zdrowie) {
                    const w = _zgPrzycisk(karta, t('zg.wd'), 's-btn-secondary', async () => {
                        if (!confirm(t('zg.wd.confirm'))) return;
                        w.disabled = true;
                        try {
                            await _wyslijZgody({ health: false });
                            // Kopie w telefonie też znikają, a ekrany czytają świeże dane.
                            for (const k of ['velm_checkin_morning_done', 'velm_strefy', 'velm_watch_connected', 'velm_watch_last_sync']) localStorage.removeItem(k);
                            zamknij(true);
                            showVelmToast(t('zg.wd.done'));
                            setTimeout(() => window.location.reload(), 1600);
                        } catch (e) { showVelmToast(apiErr(e?.data, 'err.noserver'), true); w.disabled = false; }
                    });
                } else {
                    _zgPrzycisk(karta, t('zg.yes'), 's-btn-secondary', async () => {
                        zamknij(true);
                        if (await poprosOZgodeZdrowie()) showVelmToast(t('zg.saved'));
                    });
                }
                _zgPrzycisk(karta, t('com.close'), 's-btn-ghost', () => zamknij(false));
            });
        }

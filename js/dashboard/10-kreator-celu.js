        // ── Kreator "Zmień cel" (kafelki typu → parametry → zapis do /goal) ──
        // Funkcje, nie stale: jezyk moze sie zmienic w trakcie sesji, a stala
        // policzona przy ladowaniu pliku zamrozilaby napisy z momentu startu.
        function _gwTypes() {
            const o = {};
            ['time','distance','health','comeback','start','walkrun'].forEach(k => {
                o[k] = { t: t('gw.type.' + k), d: t('gw.type.' + k + '.d') };
            });
            return o;
        }
        function _gwDist() {
            return [['5k','5 km'],['10k','10 km'],['half',t('dist.half')],['marathon',t('dist.marathon')],['ultra',t('dist.ultra')],['other',t('dist.own')]];
        }
        let _goalWiz = null;

        function resetGoalWiz() {
            _goalWiz = { stepId:'type', goalId:null, dist:null, customDist:10, raceDate:'', hasRace:true, timeGoal:'', pb:'', pbNone:false, injArea:'', injNotes:'', injState:null, injDoctor:null, healthFocus:null, comebackReason:null, comebackSince:null, startFocus:null };
            renderGoalWiz();
        }
        
        function _wizGoalIds() {
            const cat = (window._settingsOnb || {}).goal_category;
            return (cat === 'advanced' || !cat)
                ? ['time','distance','health','comeback']
                : ['start','walkrun','health','comeback'];
        }
        
        
        

        function _obCard(title, sub, selected, onclick, icon) {
            // classList.add('picked') daje krótkie potwierdzenie wyboru zanim ekran
            // odjedzie — bez tego kliknięcie i przejście zlewają się w jeden przeskok.
            return '<button class="ob-cc' + (selected ? ' s' : '') +
                '" onclick="this.classList.add(\'picked\');' + onclick + '">' +
                (icon ? '<span class="ob-ci">' + icon + '</span>' : '') +
                '<span class="ob-cv"><span class="ob-ct" style="display:block;">' + title + '</span>' +
                (sub ? '<span class="ob-cs" style="display:block;">' + sub + '</span>' : '') + '</span>' +
                '<svg class="ob-ck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></button>';
        }

        
        function _wizStepReady() {
            const w = _goalWiz;
            if (!w) return false;
            if (w.goalId === 'time') return !!(w.dist && w.raceDate);
            if (w.goalId === 'distance') return !!(w.dist && (!w.hasRace || w.raceDate));
            if (w.goalId === 'health') return !!w.healthFocus;
            if (w.goalId === 'comeback') {
                if (!(w.comebackReason && w.comebackSince)) return false;
                // Przy powrocie po kontuzji szczegóły są WYMAGANE — fizjo nie ma
                // ich skąd wziąć, a od nich zależy, czy plan w ogóle jest bezpieczny.
                if (w.comebackReason === 'injury') return !!(w.injArea && w.injState);
                return true;
            }
            if (w.goalId === 'start' || w.goalId === 'walkrun') return !!w.startFocus;
            return false;
        }

        // Rekord życiowy — pole opcjonalne, ale cenne: sztab czyta je jako `pb`
        // w profilu zawodnika. NIE da się go odtworzyć z historii treningów, bo
        // zwykle pochodzi sprzed korzystania z apki.
        

        // Szczegóły kontuzji. Świadomie NIE pytamy tu o objętość ani typ treningu —
        // to mamy z historii. Pytamy wyłącznie o to, czego w danych nie ma.
        
        

        // Ikony typów celu — te same kształty co w onboardingu (cel, dystans, serce, powrót)
        function _wizGoalIcon(id) {
            const w = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">';
            if (id === 'time')     return w + '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
            if (id === 'distance') return w + '<path d="M3 18h4l3-12 4 16 3-8h4"/></svg>';
            if (id === 'health')   return w + '<path d="M20.8 5.6a5 5 0 00-7.1 0L12 7.3l-1.7-1.7a5 5 0 10-7.1 7.1L12 21.5l8.8-8.8a5 5 0 000-7.1z"/></svg>';
            if (id === 'comeback') return w + '<path d="M3 12a9 9 0 109-9"/><path d="M3 4v5h5"/></svg>';
            return w + '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/></svg>';
        }
        // Ile kilometrów ma wybrany dystans. Bez tego nie wiadomo, czym jest „1:45".
        function _wizKm(w) {
            return ({ '5k': 5, '10k': 10, half: 21.0975, marathon: 42.195, ultra: 50 })[w.dist]
                || (w.dist === 'other' ? parseFloat(String(w.customDist).replace(',', '.')) || null : null);
        }
        // Czas z pola tekstowego → { h, m, s } albo null, gdy nie da się go sensownie odczytać.
        // „1:45" na półmaratonie to godzina czterdzieści pięć, a na piątce minuta czterdzieści
        // pięć, czyli bzdura. Zapisywaliśmy je zawsze jako minuty i sekundy, więc cel po cichu
        // znikał z planu. Reguły i granice tempa te same co w backendzie (_czasCelu).
        function _wizCzas(tekst, km) {
            const m = String(tekst || '').trim().match(/^(\d{1,3})(?:[:.,](\d{1,2}))?(?:[:.,](\d{1,2}))?$/);
            if (!m) return null;
            const a = +m[1], b = m[2] == null ? null : +m[2], c = m[3] == null ? null : +m[3];
            if ((b != null && b > 59) || (c != null && c > 59)) return null;
            const sek = c != null ? a * 3600 + b * 60 + c
                : b == null ? a * 60
                : (km >= 10 && a <= 6) ? a * 3600 + b * 60 : a * 60 + b;
            if (!sek || (km && (sek / km < 150 || sek / km > 720))) return null;
            return { h: Math.floor(sek / 3600), m: Math.floor(sek % 3600 / 60), s: sek % 60 };
        }
        function _wizCzasTxt(c) {
            const d = n => String(n).padStart(2, '0');
            return c.h ? c.h + ':' + d(c.m) + ':' + d(c.s) : c.m + ':' + d(c.s);
        }
        // Podpis pod polem: jak zrozumieliśmy wpis. Zawodnik widzi pomyłkę od razu, a nie w planie.
        function _wizPodpisCzasu(tekst) {
            const el = document.getElementById('wiz-czas');
            if (!el) return;
            const pusty = !String(tekst || '').trim(), c = pusty ? null : _wizCzas(tekst, _wizKm(_goalWiz));
            el.textContent = pusty ? '' : c ? t('gw.time.read') + ' ' + _wizCzasTxt(c) : t('gw.time.bad');
            el.style.color = pusty || c ? '#5C6B85' : '#C07264';
        }

        // Rekord życiowy z pola tekstowego ("21:30" / "1:45:00") na pola onboardingu.
        // Puste albo "nie mam" -> zapisujemy flagę, nie zmyślamy zera.
        function _wizApplyPb(u, w, kind) {
            const pfx = kind === 'time' ? 'time_pb' : 'distance_pb';
            const c = w.pbNone ? null : _wizCzas(w.pb, _wizKm(w));
            u[pfx + '_none'] = !c;
            if (c) { u[pfx + '_hours'] = c.h; u[pfx + '_mins'] = c.m; u[pfx + '_secs'] = c.s; }
        }

function _wizSteps() {
            // Kroki mini-onboardingu. Każdy = JEDNO pytanie na ekran, dokładnie jak
            // w index.html. `skip` wycina to, czego dla danego celu nie pytamy —
            // i wszystko o bieżącym treningu, bo to mamy z historii.
            const w = _goalWiz || {};
            const isTime = w.goalId === 'time', isDist = w.goalId === 'distance';
            return [
                { id:'type',     cta:false },
                { id:'dist',     cta:true,  skip:() => !(isTime || isDist) },
                { id:'hasrace',  cta:false, skip:() => !isDist },
                { id:'racedate', cta:true,  skip:() => !(isTime || (isDist && w.hasRace)) },
                { id:'target',   cta:true,  skip:() => !isTime },
                { id:'pb',       cta:true,  skip:() => !(isTime || isDist) },
                { id:'health',   cta:false, skip:() => w.goalId !== 'health' },
                { id:'cbreason', cta:false, skip:() => w.goalId !== 'comeback' },
                { id:'cbsince',  cta:false, skip:() => w.goalId !== 'comeback' },
                { id:'injwhat',  cta:true,  skip:() => !(w.goalId === 'comeback' && w.comebackReason === 'injury') },
                { id:'injstate', cta:false, skip:() => !(w.goalId === 'comeback' && w.comebackReason === 'injury') },
                { id:'injdoc',   cta:false, skip:() => !(w.goalId === 'comeback' && w.comebackReason === 'injury') },
                { id:'start',    cta:false, skip:() => !(w.goalId === 'start' || w.goalId === 'walkrun') },
                { id:'done',     cta:true },
            ].filter(st => !st.skip || !st.skip());
        }

        // Czy z danego kroku wolno iść dalej (odpowiednik cant() z onboardingu).
        function _wizCant(id) {
            const w = _goalWiz;
            if (id === 'dist')     return !w.dist || (w.dist === 'other' && !(_wizKm(w) >= 1));
            if (id === 'target')   return !!(w.timeGoal || '').trim() && !_wizCzas(w.timeGoal, _wizKm(w));
            if (id === 'pb')       return !w.pbNone && !!(w.pb || '').trim() && !_wizCzas(w.pb, _wizKm(w));
            if (id === 'racedate') return !w.raceDate || w.raceDate <= todayStr();   // start, który już był, nie jest celem
            if (id === 'injwhat')  return !(w.injArea || '').trim();
            return false;   // reszta to karty (auto-przejście) albo pola opcjonalne
        }

        function wizNext() {
            const steps = _wizSteps();
            const i = steps.findIndex(st => st.id === _goalWiz.stepId);
            if (i < 0 || i >= steps.length - 1) return;
            const scr = document.querySelector('#goal-wiz .ob-screen');
            const go = () => { _goalWiz.stepId = steps[i + 1].id; renderGoalWiz(); };
            if (scr) { scr.classList.add('leaving'); setTimeout(go, 160); } else { go(); }
        }

        function goalWizBack() {
            if (!_goalWiz) { openSettingsPane('cel'); return; }
            const steps = _wizSteps();
            const i = steps.findIndex(st => st.id === _goalWiz.stepId);
            if (i <= 0) { openSettingsPane('cel'); return; }
            _goalWiz.stepId = steps[i - 1].id;
            renderGoalWiz();
        }

        // Wybór karty przesuwa dalej sam — jak w onboardingu (setTimeout(next,190)).
        async function wizPickAdvance(field, val) {
            if (field === 'comebackReason' && val === 'injury' && !maZgodeZdrowie()
                && !(await poprosOZgodeZdrowie('zg.po.kontuzja'))) val = 'break';
            _goalWiz[field] = val;
            renderGoalWiz();
            setTimeout(wizNext, 190);
        }
        function wizPickType(id) {
            // Zmiana typu czyści pola należące do innych typów. Bez tego kreator
            // pokazywał na ekranie podsumowania "Dystans: 10 km / Data startu"
            // przy celu zdrowotnym — dane, których i tak nie zapiszemy.
            if (_goalWiz.goalId && _goalWiz.goalId !== id) {
                Object.assign(_goalWiz, { dist:null, customDist:10, raceDate:'', hasRace:true,
                    timeGoal:'', pb:'', pbNone:false, injArea:'', injNotes:'', injState:null,
                    injDoctor:null, healthFocus:null, comebackReason:null, comebackSince:null,
                    startFocus:null });
            }
            _goalWiz.goalId = id; renderGoalWiz(); setTimeout(wizNext, 190);
        }
        function wizSetHasRace(v) { _goalWiz.hasRace = v; renderGoalWiz(); setTimeout(wizNext, 190); }
        function wizPickDist(id) { _goalWiz.dist = id; renderGoalWiz(); }

        function renderGoalWiz() {
            const host = document.getElementById('goal-wiz');
            if (!host || !_goalWiz) return;
            const titleEl = document.getElementById('goal-wiz-title');
            if (titleEl) titleEl.textContent = '';

            const steps = _wizSteps();
            let i = steps.findIndex(st => st.id === _goalWiz.stepId);
            if (i < 0) { _goalWiz.stepId = steps[0].id; i = 0; }
            const step = steps[i];
            const pct = Math.round((i / Math.max(steps.length - 1, 1)) * 100);

            const head = (title, sub) => '<h1 class="ob-hl">' + title + '</h1>' +
                (sub ? '<div class="ob-sub">' + sub + '</div>' : '');
            const cards = (field, opts) => '<div class="ob-list">' + opts.map(([v, l, d]) =>
                _obCard(l, d || '', _goalWiz[field] === v, "wizPickAdvance('" + field + "','" + v + "')")
            ).join('') + '</div>';

            let body = '';
            switch (step.id) {
                case 'type':
                    body = head(t('gw.q.type'), t('gw.q.type.sub')) +
                        '<div class="ob-list">' + _wizGoalIds().map(id => {
                            const g = _gwTypes()[id];
                            return _obCard(g.t, g.d, _goalWiz.goalId === id, "wizPickType('" + id + "')", _wizGoalIcon(id));
                        }).join('') + '</div>';
                    break;
                case 'dist':
                    body = head(t('gw.q.dist')) +
                        '<div class="ob-grid">' + _gwDist().map(([v, l]) =>
                            '<button class="ob-tile' + (_goalWiz.dist === v ? ' s' : '') + '" onclick="wizPickDist(\'' + v + '\')">' + l + '</button>'
                        ).join('') + '</div>' +
                        (_goalWiz.dist === 'other'
                            ? '<div style="margin-top:16px;"><label class="ob-label">' + t('gw.q.km') + '</label>' +
                              '<input type="number" min="1" max="200" class="ob-txt" value="' + (_goalWiz.customDist ? Math.round(zKm(_goalWiz.customDist) * 10) / 10 : '') + '" oninput="_goalWiz.customDist=doKm(parseFloat(this.value.replace(\',\',\'.\')));_wizSyncCta()"></div>'
                            : '');
                    break;
                case 'hasrace':
                    body = head(t('gw.q.hasrace')) +
                        '<div class="ob-list">' +
                        _obCard(t('gw.hasrace.yes'), '', _goalWiz.hasRace === true, 'wizSetHasRace(true)') +
                        _obCard(t('gw.hasrace.no'), t('gw.hasrace.no.sub'), _goalWiz.hasRace === false, 'wizSetHasRace(false)') +
                        '</div>';
                    break;
                case 'racedate':
                    body = head(t('gw.q.racedate'), t('gw.q.racedate.sub')) +
                        '<input type="date" class="ob-txt" min="' + toDateStr(addDays(new Date(), 1)) + '" value="' + _goalWiz.raceDate + '" oninput="_goalWiz.raceDate=this.value;_wizSyncCta()" onchange="_goalWiz.raceDate=this.value;_wizSyncCta()">';
                    break;
                case 'target':
                    body = head(t('gw.q.target'), t('gw.q.target.sub')) +
                        '<input type="text" class="ob-txt" inputmode="text" placeholder="' + (_wizKm(_goalWiz) >= 15 ? '1:45:00' : '45:00') + '" value="' + sanitizeHTML(_goalWiz.timeGoal) + '" oninput="_goalWiz.timeGoal=this.value;_wizPodpisCzasu(this.value);_wizSyncCta()">' +
                        '<div id="wiz-czas" class="ob-note" style="min-height:20px;margin-top:8px;"></div>';
                    break;
                case 'pb':
                    body = head(t('gw.q.pb'), t('gw.q.pb.sub')) +
                        '<input type="text" class="ob-txt" placeholder="' + (_wizKm(_goalWiz) >= 15 ? '1:52:30' : '21:30') + '" value="' + sanitizeHTML(_goalWiz.pb || '') + '"' +
                        ' oninput="_goalWiz.pb=this.value;_wizPodpisCzasu(this.value);_wizSyncCta()" ' + (_goalWiz.pbNone ? 'disabled' : '') + '>' +
                        '<div id="wiz-czas" class="ob-note" style="min-height:20px;margin-top:8px;"></div>' +
                        '<div class="ob-list" style="margin-top:12px;">' +
                        _obCard(t('gw.pb.none'), '', !!_goalWiz.pbNone, '_goalWiz.pbNone=!_goalWiz.pbNone;renderGoalWiz()') +
                        '</div>';
                    break;
                case 'health':
                    body = head(t('gw.q.health')) +
                        cards('healthFocus', [['forma',t('gw.health.forma')],['waga',t('gw.health.waga')],['kondycja',t('gw.health.kondycja')],['energia',t('gw.health.energia')]]);
                    break;
                case 'cbreason':
                    body = head(t('gw.q.cbreason'), t('gw.q.cbreason.sub')) +
                        cards('comebackReason', [['injury',t('gw.cb.injury')],['break',t('gw.cb.break')]]);
                    break;
                case 'cbsince':
                    body = head(t('gw.q.cbsince')) +
                        cards('comebackSince', [['lt1',t('gw.cbsince.lt1')],['1_3',t('gw.cbsince.1_3')],['3_6',t('gw.cbsince.3_6')],['gt6',t('gw.cbsince.gt6')]]);
                    break;
                case 'injwhat':
                    body = head(t('gw.q.injwhat')) +
                        '<label class="ob-label">' + t('gw.inj.area') + '</label>' +
                        '<input type="text" class="ob-txt" style="margin-bottom:18px;" placeholder="' + t('gw.inj.area.ph') + '"' +
                        ' value="' + sanitizeHTML(_goalWiz.injArea || '') + '" oninput="_goalWiz.injArea=this.value;_wizSyncCta()">' +
                        '<label class="ob-label">' + t('gw.inj.notes') + '</label>' +
                        '<input type="text" class="ob-txt" placeholder="' + t('gw.inj.notes.ph') + '"' +
                        ' value="' + sanitizeHTML(_goalWiz.injNotes || '') + '" oninput="_goalWiz.injNotes=this.value">';
                    break;
                case 'injstate':
                    body = head(t('gw.q.injstate')) +
                        cards('injState', [['healed',t('gw.injstate.healed')],['mild',t('gw.injstate.mild')],['pain',t('gw.injstate.pain')]]);
                    break;
                case 'injdoc':
                    body = head(t('gw.q.injdoc')) +
                        cards('injDoctor', [['cleared',t('gw.injdoc.cleared')],['seen',t('gw.injdoc.seen')],['no',t('gw.injdoc.no')]]);
                    break;
                case 'start':
                    body = head(t('gw.q.start')) +
                        cards('startFocus', [['5k',t('gw.start.5k')],['30min',t('gw.start.30min')],['fit',t('gw.start.fit')]]);
                    break;
                case 'done':
                    body = head(t('gw.done'), t('gw.done.sub')) +
                        '<div class="ob-panel">' + _wizSummary() + '</div>';
                    break;
            }

            const isLast = step.id === 'done';
            const blocked = _wizCant(step.id);
            host.innerHTML =
                '<div class="ob-top">' +
                    '<button class="ob-bk' + (i === 0 ? '' : '') + '" onclick="goalWizBack()" aria-label="' + t('com.back') + '">' +
                        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>' +
                    '</button>' +
                    '<div class="ob-bar"><div class="ob-pf" style="width:' + pct + '%"></div></div>' +
                    '<span class="ob-pill">' + i + ' ' + t('com.of') + ' ' + (steps.length - 1) + '</span>' +
                '</div>' +
                '<div class="ob-screen">' + body +
                    (step.cta
                        // onclick MUSI być zawsze. Wcześniej dostawał go tylko przycisk
                        // odblokowany w momencie renderu — więc po wybraniu daty z kalendarza
                        // _wizSyncCta() zdejmowało `disabled`, ale kliknięcie nie miało czego
                        // wywołać i flow stawał w miejscu.
                        ? '<button class="ob-cta" id="wiz-cta" style="margin-top:22px;"' +
                          ' onclick="' + (isLast ? 'saveGoalWiz()' : 'wizNext()') + '"' +
                          (blocked ? ' disabled' : '') + '>' +
                          (isLast ? t('gw.save') : t('gw.next')) + '</button>'
                        : '') +
                    '<div id="goal-wiz-msg" class="s-msg" style="color:#6B8F71;"></div>' +
                '</div>';
            if (step.id === 'target') _wizPodpisCzasu(_goalWiz.timeGoal);
            if (step.id === 'pb' && !_goalWiz.pbNone) _wizPodpisCzasu(_goalWiz.pb);
        }

        // Odblokowanie CTA bez przerysowania ekranu — inaczej input traci focus przy pisaniu.
        function _wizSyncCta() {
            const btn = document.getElementById('wiz-cta');
            if (!btn || !_goalWiz) return;
            const steps = _wizSteps();
            const step = steps.find(st => st.id === _goalWiz.stepId);
            if (step) btn.disabled = _wizCant(step.id);
        }

        function _wizSummary() {
            const w = _goalWiz, L = [];
            const T = (_gwTypes()[w.goalId] || {}).t;
            if (T) L.push([t('gw.sum.goal'), T]);
            if (w.dist) L.push([t('home.dist'), (_gwDist().find(d => d[0] === w.dist) || [])[1] || w.dist]);
            if (w.raceDate) L.push([t('gw.sum.startdate'), w.raceDate]);
            const cel = _wizCzas(w.timeGoal, _wizKm(w)), pb = w.pbNone ? null : _wizCzas(w.pb, _wizKm(w));
            if (cel) L.push([t('gw.type.time'), _wizCzasTxt(cel)]);
            if (pb) L.push([t('gw.sum.pb'), _wizCzasTxt(pb)]);
            if (w.injArea) L.push([t('gw.sum.injury'), w.injArea]);
            return L.map(([k, v]) =>
                '<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid #EDE8DC;">' +
                '<span style="font-size:14px;color:#5C6B85;">' + k + '</span>' +
                '<span style="font-size:14px;font-weight:600;color:#111;text-align:right;">' + sanitizeHTML(v) + '</span></div>'
            ).join('') || '<div class="ob-note">' + t('gw.sum.empty') + '</div>';
        }

        // Pole pyta o kilometry, a backend czyta własny dystans w jednostce z profilu.
        function _wizWlasnyDystans(w) {
            const km = _wizKm(w);
            if (!km) return null;
            return ((window._settingsOnb || {}).unit === 'mi') ? Math.round(km / 1.609344 * 10) / 10 : Math.round(km * 10) / 10;
        }

        async function saveGoalWiz() {
            const userId = localStorage.getItem('velm_user_id');
            if (!userId || !_goalWiz || !_wizStepReady()) return;
            const w = _goalWiz;
            // Nowy cel zamyka stary: data startu i czas docelowy nie przechodzą dalej. Po zmianie
            // z półmaratonu 1:45 na maraton stało „Maraton 1:45:00", a po zmianie na cel zdrowotny
            // apka i sztab dalej odliczały dni do zawodów, których już nie ma.
            const u = {
                goalId: w.goalId,
                time_race_date: null, time_race_target: null, dist_goal_date: null, distance_race_target: null, distance_race_date: null,
                time_target_hours: null, time_target_mins: null, time_target_secs: null
            };
            if (w.goalId === 'time') {
                u.time_distance = w.dist;
                if (w.dist === 'other') u.time_custom_dist = _wizWlasnyDystans(w);
                u.time_race_date = w.raceDate; u.dist_goal_date = w.raceDate; u.time_race_target = w.raceDate;
                // Puste pole też zapisujemy: cel 45:00 z dziesiątki zostawał przy maratonie.
                const c = _wizCzas(w.timeGoal, _wizKm(w));
                u.time_target_hours = c ? c.h : null; u.time_target_mins = c ? c.m : null; u.time_target_secs = c ? c.s : null;
                _wizApplyPb(u, w, 'time');
            } else if (w.goalId === 'distance') {
                // Rejestracja zapisuje dystans w `distance_distance`, ten ekran w `endurance_dist`.
                // Bez obu część sztabu dalej planowała pod stary dystans.
                u.endurance_dist = w.dist; u.distance_distance = w.dist;
                if (w.dist === 'other') u.customDist = u.distance_custom_dist = _wizWlasnyDystans(w);
                u.dist_has_race = w.hasRace;
                // „Nie mam zawodów" czyści starą datę. Inaczej narada planowałaby
                // pod start, którego zawodnik właśnie się wyrzekł.
                const start = (w.hasRace && w.raceDate) ? w.raceDate : null;
                u.dist_goal_date = start; u.time_race_target = start; u.time_race_date = start;
                u.distance_time_none = true;   // ten ekran nie pyta o czas na dystansie
                _wizApplyPb(u, w, 'distance');
            } else if (w.goalId === 'health') {
                u.health_focus = w.healthFocus;
            } else if (w.goalId === 'comeback') {
                u.comeback_reason = w.comebackReason; u.comeback_last_train = w.comebackSince;
                if (w.comebackReason === 'injury') {
                    u.comeback_injury_area = (w.injArea || '').trim() || null;
                    u.comeback_injury_notes = (w.injNotes || '').trim() || null;
                    u.comeback_recovery = w.injState;      // healed | mild | pain
                    u.comeback_doctor = w.injDoctor;       // cleared | seen | no
                    // "Wciąż boli" to informacja dla fizjo, nie kosmetyka — bez tego
                    // sztab przy powrocie po kontuzji planowałby po omacku.
                    u.comeback_severity = w.injState === 'pain' ? 'active'
                                        : (w.injState === 'mild' ? 'residual' : 'resolved');
                }
            } else if (w.goalId === 'start' || w.goalId === 'walkrun') {
                u.start_focus = w.startFocus;
            }
            try {
                const res = await authFetch(`${API_BASE}/api/user/${userId}/goal`, { method: 'PUT', headers: authHeaders(), body: JSON.stringify(u) });
                const data = await res.json();
                if (data.success) {
                    if (data.onboarding_data) window._userOnb = data.onboarding_data;
                    showVelmToast(t(currentUserPremium ? 'gw.saved' : 'gw.saved.free'), false);
                    // Plan pod stary cel potrafił zostać jeszcze sześć dni: interwały po zgłoszeniu
                    // powrotu po kontuzji. Pytamy od razu, zawodnik decyduje.
                    setTimeout(() => { loadSettings(); openSettingsPane('cel'); if (currentUserPremium) showNaradaConfirm(); }, 900);
                } else {
                    showVelmToast(apiErr(data, 'gw.saveerr'), true);
                }
            } catch(e) {
                showVelmToast(t('com.err.conn'), true);
            }
        }


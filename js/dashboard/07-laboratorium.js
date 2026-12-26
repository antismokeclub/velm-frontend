        // Etykieta z serwera jest po polsku („półmaraton"), więc nazwę bierzemy z kilometrów.
        function _labDystans(rp) {
            const km = Number(rp?.goalDistanceKm);
            if (Math.abs(km - 21.0975) < 0.1) return t('dist.half');
            if (Math.abs(km - 42.195) < 0.1) return t('dist.marathon');
            return km ? dystTxt(km) : '';
        }



        // Wykres trendu — wzorowany 1:1 na karcie "Sen"/"Tętno Spoczynkowe"
        // (renderSimpleChart, ~5124: prawdziwa oś Y z wartościami, pionowe kreski
        // odniesienia do każdego punktu, kropki kolorowane statusem, aktywna kropka =
        // kolorowe wypełnienie + biały środek) — user explicite wskazał te dwie karty
        // jako wzór "jak ma wyglądać dobry wykres" w tej apce. Jedyna różnica: tu
        // tydzień bez wystarczających sygnałów to przerwa w linii (Sen/Tętno mają
        // zawsze komplet 7/7 dni), nigdy zmyślona/interpolowana wartość — ta sama
        // zasada co bramka ACWR dla obciążenia.
        // invert=true: wyższa wartość wyżej na wykresie.
        // invert=false: wyższa wartość NIŻEJ (czas wyścigu, gdzie mniej=lepiej — ten sam
        // trik co w _buildPaceSVG, gdzie szybsze tempo/mniej sekund samo wypada wyżej).
        // opts.tipId: włącza tappable kropki (reużywa .stats-tooltip + showStatsTip()
        // ze Statystyk). opts.dotColorFor(value): opcjonalny kolor per punkt (status),
        // domyślnie stały `color`. opts.refLine: opcjonalna pozioma kreska odniesienia
        // (cel usera z onboardingu) — rozciąga skalę tak, żeby zawsze się zmieściła.
        function _labTrendSVG(points, opts) {
            const { invert = true, color = '#1A1A1A', lineId, tipId, refLine, dotColorFor, yFmt } = opts || {};
            const W = 320, H = 172;
            const pL = yFmt ? 46 : 28, pR = 10, pT = 16, pB = 12;
            const cW = W - pL - pR, cH = H - pT - pB;
            const n = points.length;

            const validVals = points.filter(p => p.y != null).map(p => p.y);
            if (validVals.length < 2) return null;
            let minY = Math.min(...validVals), maxY = Math.max(...validVals);
            if (refLine && refLine.value != null) { minY = Math.min(minY, refLine.value); maxY = Math.max(maxY, refLine.value); }
            const pad = Math.max((maxY - minY) * 0.25, Math.abs(maxY) * 0.05, 1);
            const yLo = minY - pad, yHi = maxY + pad;
            const span = (yHi - yLo) || 1;

            const xAt = i => pL + (n <= 1 ? cW / 2 : (i / (n - 1)) * cW);
            const yAt = v => invert ? (pT + (1 - (v - yLo) / span) * cH) : (pT + ((v - yLo) / span) * cH);
            const baseline = pT + cH;
            const fmt = yFmt || (v => String(Math.round(v)));

            // Oś Y — jak w renderSimpleChart: 3 linie (dół/środek/góra) z prawdziwymi wartościami.
            const gridFracs = [0, 0.5, 1];
            const gridLines = gridFracs.map(f => {
                const y = pT + f * cH;
                return `<line x1="${pL}" y1="${y.toFixed(1)}" x2="${(pL + cW).toFixed(1)}" y2="${y.toFixed(1)}" stroke="#EDE8DC" stroke-width="0.8" stroke-dasharray="4 3"/>`;
            }).join('');
            const yLabels = gridFracs.map(f => {
                const y = pT + f * cH;
                const v = invert ? (yHi - f * span) : (yLo + f * span);
                return `<text x="${(pL - 6).toFixed(1)}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="11" fill="#6B6B6B" font-family="Inter,sans-serif">${fmt(v)}</text>`;
            }).join('');

            let segments = [], cur = [];
            points.forEach((p, i) => {
                if (p.y == null) { if (cur.length) segments.push(cur); cur = []; return; }
                cur.push([xAt(i), yAt(p.y)]);
            });
            if (cur.length) segments.push(cur);
            if (!segments.length) return null;

            // Krzywa (Catmull-Rom, ten sam _crSmooth co karty tygodniowe w Kalendarzu)
            // zamiast łamanej — kilka punktów po prostej wygląda toporne, wygładzona
            // linia czyta się jak dopracowany wykres, nie szkic.
            const linePD = segments.map(seg => _crSmooth(seg)).join(' ');

            // Przerwa (brak wystarczających danych w danym tygodniu) NIE jest ukrywana
            // ani zmyślana — ale goły odstęp w linii czyta się jak zepsuty wykres, nie
            // świadomy wybór. Łącznik: cienka, przerywana, wyraźnie odmienna od
            // properowej krzywej kreska między ostatnim realnym punktem a następnym —
            // sygnalizuje "tu nie wiemy", nie podaje żadnej wartości pośredniej.
            const gapConnectors = segments.slice(1).map((seg, i) => {
                const prevEnd = segments[i][segments[i].length - 1];
                const nextStart = seg[0];
                return `<line x1="${prevEnd[0].toFixed(1)}" y1="${prevEnd[1].toFixed(1)}" x2="${nextStart[0].toFixed(1)}" y2="${nextStart[1].toFixed(1)}" stroke="${color}" stroke-width="1.4" stroke-dasharray="1 4" stroke-linecap="round" opacity="0.4"/>`;
            }).join('');

            // Cień (wypełnienie) NIE może kończyć się urwanym pionowym uskokiem tam,
            // gdzie zaczyna się "główny" odcinek — to wygląda jak zepsuty render, nie
            // świadomy wybór (w przeciwieństwie do samej linii, gdzie przerwa MA być
            // widoczna). Cień idzie więc przez CAŁĄ szerokość — gładka krzywa w
            // odcinkach z danymi, prosta kreska (jak gapConnectors) w przerwach —
            // jeden ciągły kształt od pierwszego do ostatniego punktu.
            const fullPD = segments.map((seg, i) => {
                const d = _crSmooth(seg);
                return i === 0 ? d : d.replace(/^M/, 'L');
            }).join(' ');
            const firstPt = segments[0][0];
            const lastSeg = segments[segments.length - 1];
            const lastPt = lastSeg[lastSeg.length - 1];
            const areaPD = fullPD
                ? fullPD + ` L${lastPt[0].toFixed(1)},${baseline.toFixed(1)} L${firstPt[0].toFixed(1)},${baseline.toFixed(1)} Z`
                : '';

            // Pionowe kreski odniesienia od każdego ważnego punktu do linii bazowej —
            // dokładnie jak refLines w renderSimpleChart.
            const refTicks = points.map((p, i) => {
                if (p.y == null) return '';
                const x = xAt(i).toFixed(1), y = yAt(p.y).toFixed(1);
                return `<line x1="${x}" y1="${y}" x2="${x}" y2="${baseline.toFixed(1)}" stroke="#D8D2C4" stroke-width="0.7" stroke-dasharray="3 3"/>`;
            }).join('');

            const refLineHtml = (refLine && refLine.value != null) ? (() => {
                const ry = yAt(refLine.value).toFixed(1);
                const lbl = refLine.label ? `<text x="${(pL + cW).toFixed(1)}" y="${(parseFloat(ry) - 6).toFixed(1)}" text-anchor="end" font-size="12" fill="#8A6A1F" font-family="Inter,sans-serif" font-weight="700">${refLine.label}</text>` : '';
                return `<line x1="${pL}" y1="${ry}" x2="${(pL + cW).toFixed(1)}" y2="${ry}" stroke="#C4A35A" stroke-width="1.3" stroke-dasharray="5 3"/>${lbl}`;
            })() : '';

            // Kropki kolorowane statusem (jak getDotColor w renderSimpleChart); aktywna
            // (ostatnia ważna) = kolorowe wypełnienie + mały biały środek, nie osobny pierścień.
            let lastValidIdx = -1;
            for (let i = points.length - 1; i >= 0; i--) if (points[i].y != null) { lastValidIdx = i; break; }
            const dots = points.map((p, i) => {
                if (p.y == null) return '';
                const isLast = i === lastValidIdx;
                const x = xAt(i).toFixed(1), y = yAt(p.y).toFixed(1);
                const dotCol = dotColorFor ? dotColorFor(p.y) : color;
                const r = isLast ? 5 : 4;
                const inner = isLast ? `<circle cx="${x}" cy="${y}" r="1.8" fill="#FFFFFF" style="pointer-events:none;"/>` : '';
                const tapAttrs = (tipId && (p.label || p.sub))
                    ? ` onclick="showStatsTip('${tipId}',this,'${String(p.label || '').replace(/'/g, "\\'")}','${String(p.sub || '').replace(/'/g, "\\'")}','')" style="cursor:pointer;touch-action:manipulation;"`
                    : '';
                return `<circle cx="${x}" cy="${y}" r="${r}" fill="${dotCol}" stroke="#FFFFFF" stroke-width="1.5"${tapAttrs}/>${inner}`;
            }).join('');

            const gradId = lineId + '-grad';
            const tipHtml = tipId ? `<div id="s-${tipId}-tip" class="stats-tooltip"></div>` : '';
            return {
                html: `<div style="position:relative;">
                    <svg id="${lineId}" viewBox="0 0 ${W} ${H}" width="100%" style="display:block;overflow:visible;">
                        <defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stop-color="${color}" stop-opacity="0.2"/>
                            <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
                        </linearGradient></defs>
                        ${gridLines}${yLabels}
                        ${areaPD ? `<path d="${areaPD}" fill="url(#${gradId})"/>` : ''}
                        ${refTicks}
                        ${refLineHtml}
                        ${gapConnectors}
                        ${linePD ? `<path id="${lineId}-line" d="${linePD}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
                        ${dots}
                    </svg>
                    ${tipHtml}
                </div>`
            };
        }

        // Rysuje linię od lewej do prawej, tak jak wykres tempa w Statystykach.
        function _labRysujLinie(lineId) {
            const line = document.getElementById(lineId + '-line');
            if (!line || typeof line.getTotalLength !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
            const len = line.getTotalLength();
            if (!(len > 0)) return;
            line.style.strokeDasharray = len;
            line.style.strokeDashoffset = len;
            line.style.transition = 'stroke-dashoffset 900ms cubic-bezier(0.4,0,0.2,1)';
            requestAnimationFrame(() => requestAnimationFrame(() => { line.style.strokeDashoffset = '0'; }));
        }

        function _labFmtRaceTime(totalSec) {
            if (totalSec == null || !isFinite(totalSec)) return '—';
            const s = Math.max(0, Math.round(totalSec));
            const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
            return h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0') : m + ':' + String(sec).padStart(2, '0');
        }

        // ── PROGNOZA ──────────────────────────────────────────────────────────
        const _labDzien = d => _i18nDate(dzienLokalny(d), { day: 'numeric', month: 'long' });

        /** „zawody 10 km, 12 października i 3 mocne treningi, ostatni 22 grudnia" */
        function _labPodstawa(p) {
            return (p || []).map(x => x.rodzaj === 'zawody' ? t('lab.z.zawody').replace('{k}', dystTxt(x.km)).replace('{d}', _labDzien(x.data))
                : x.rodzaj === 'rekord' ? t('lab.z.rekord').replace('{k}', _labDystans({ goalDistanceKm: x.km }))
                : t('lab.z.ostatni').replace('{x}', tp('lab.z.sesje', x.ile)).replace('{d}', _labDzien(x.data))).join(' + ');
        }

        /** Ile uderzeń serca kosztuje kilometr, w jednym zdaniu. Tylko z zegarkiem i tylko przy wyraźnej zmianie. */
        function _labSerce(eff) {
            if (!eff?.beatsPerKm || !eff.delta || !['poprawa', 'pogorszenie'].includes(eff.kierunek)) return '';
            const na = x => Math.round(Math.abs(x) * (wMilach() ? KM_NA_MILE : 1));
            return `<p class="n-szary">${t(eff.kierunek === 'poprawa' ? 'lab.serce.mniej' : 'lab.serce.wiecej').replace('{n}', na(eff.beatsPerKm)).replace('{r}', na(eff.delta))}</p>`;
        }

        function _labRacePredictionCard(rp, dys, eff) {
            if (!rp) return '';
            const naglowek = `<h2>${_capFirst(t('lab.race.if').replace('{d}', _labDystans(rp)))}</h2>`;
            if (!rp.current) return `<section class="lab-card n-karta n-lab">${naglowek}<p class="n-szary">${t('lab.race.nodata.desc')}</p></section>`;

            const hist = rp.history || [], c = rp.current, teraz = c.predictedSec, cel = rp.goalTimeSec, akapit = (s, k = 'n-szary') => (s ? `<p class="${k}">${s}</p>` : '');
            const punkty = hist.map((h, i) => {
                const ile = hist.length - i;
                return { y: h.predictedSec, label: ile === 1 ? t('lab.weekago1') : t('lab.weeksago').replace('{n}', ile), sub: h.predictedSec != null ? _labFmtRaceTime(h.predictedSec) : t('lab.nodata.short') };
            });
            punkty.push({ y: teraz, label: t('lab.today'), sub: _labFmtRaceTime(teraz) });

            // Miesiąc temu z samego rekordu, dziś z treningów: to nie postęp, tylko inne źródło.
            const dawniej = hist.length >= 4 && hist[hist.length - 4].pewna && c.pewna ? hist[hist.length - 4].predictedSec : null, roz = dawniej != null ? dawniej - teraz : null;
            const zmiana = roz == null ? '' : Math.abs(roz) < Math.max(5, teraz * 0.003) ? akapit(t('lab.race.same'), 'n-roznica n-szara')
                : akapit(t(roz > 0 ? 'lab.race.faster' : 'lab.race.slower').replace('{t}', _labFmtRaceTime(Math.abs(roz))), 'n-roznica' + (roz < 0 ? ' brak' : ''));
            const wykres = punkty.filter(p => p.y != null).length < 3 ? null : _labTrendSVG(punkty, {
                invert: false, color: '#1A1A1A', lineId: 'lab-race-line', tipId: 'lab-race', yFmt: _labFmtRaceTime,
                refLine: cel != null ? { value: cel, label: t('lab.race.goal') + ' ' + _labFmtRaceTime(cel) } : undefined
            });

            let doCelu = '';
            if (cel && teraz <= cel) doCelu = t('lab.cel.jest').replace('{c}', _labFmtRaceTime(cel)).replace('{t}', _labFmtRaceTime(cel - teraz));
            else if (cel) {
                const tyg = rp.doCelu?.tygodnie, masz = rp.doCelu?.masz;
                doCelu = t('lab.cel.brak').replace('{c}', _labFmtRaceTime(cel)).replace('{t}', _labFmtRaceTime(teraz - cel));
                if (tyg) doCelu += ' ' + (tyg > 52 ? t('lab.cel.rok') : tp('lab.cel.tyg', tyg)) + (masz ? ' ' + t(masz >= tyg * 1.2 ? 'lab.cel.starczy' : masz >= tyg ? 'lab.cel.styk' : 'lab.cel.malo').replace('{n}', masz) : '');
            }
            const skad = [t('lab.race.from').replace('{x}', _labPodstawa(c.podstawa)), c.pewnosc === 'wysoka' ? '' : t('lab.race.slabe'),
                rp.goalDistanceKm > 21.2 && c.kmTydz ? t('lab.race.km').replace('{k}', dystTxt(c.kmTydz, 0)) : ''].filter(Boolean).join(' ');
            return `<section class="lab-card n-karta n-lab">${naglowek}<div class="n-lab-czas">${_labFmtRaceTime(teraz)}</div>${zmiana}${roz != null && dys?.srednia28 != null ? akapit(t('lab.race.dys').replace('{n}', dys.srednia28)) : ''}
                ${wykres ? wykres.html + `<div class="n-os"><span>${t('lab.chart.from')}</span><span>${t('lab.chart.today')}</span></div>` : ''}
                ${akapit(doCelu, 'n-cel')}<details class="n-reszta"><summary>${t('lab.race.skad')}</summary>${akapit(skad)}${_labSerce(eff)}</details></section>`;
        }

        // ── DYSCYPLINA ────────────────────────────────────────────────────────
        //
        // Liczy ją serwer (velm-backend/lib/dyscyplina.js), tu jest tylko obraz i słowa.
        // Te same zdania idą na Dom, więc nie da się przeczytać w dwóch miejscach dwóch powodów.
        const _znak = n => (n > 0 ? '+' : '−') + Math.abs(n);
        const _kolorZmiany = n => (n > 0 ? 'plus' : n < 0 ? 'minus' : '');
        const _dysTrening = z => (z.typ === 'race' || z.uwaga === 'zawody' ? _capFirst(t('lab.bt.race')) : TYPE_LABEL(z.typ) || _capFirst(t('lab.bt.run'))) + (z.km ? ' ' + dystTxt(z.km) : '');

        /** Jedno zdanie: dlaczego dziś jest inaczej niż wczoraj. */
        function _dysPowod(d) {
            if (d.stan === 'start') return t('dys.start');
            const z = [...(d.powody || [])].sort((a, b) => Math.abs(b.pkt) - Math.abs(a.pkt))[0];
            return _dysZdanie(d, z);
        }
        function _dysZdanie(d, z) {
            // Dzień bez wyraźnej zmiany, a z wyniku stale coś ucieka: powiedz co, bo to da się naprawić.
            const wyciek = (d.braki || []).find(b => b.kat !== 'start');
            if ((!z || Math.abs(z.pkt) < 3) && wyciek?.pkt >= 15) return t('dys.p.wyciek').replace('{k}', t('dys.k.' + wyciek.kat));
            if (!z) return t(d.wynik >= 85 ? 'dys.p.wysoko' : d.wynik >= 70 ? 'dys.p.solidnie' : d.wynik >= 45 ? 'dys.p.kratka' : 'dys.p.nisko');
            if (z.co === 'opuszczony') return t('dys.p.opuszczony').replace('{t}', _dysTrening(z));
            if (z.co === 'luka') return tp('dys.luka', z.dni) + '.';
            if (z.co === 'wolne') return t('dys.p.wolne');
            if (z.co === 'zlamane_wolne') return t(z.ciagiem ? 'dys.p.ciagiem' : 'dys.p.zlamane');
            if (z.co === 'dodatkowy') return _dysTrening(z) + ': ' + t('dys.s.dodatkowy') + '.';
            if (z.co === 'checkin') return t('dys.p.checkin');
            const zle = { za_szybko: 'dys.p.szybko', za_dlugo: 'dys.p.dlugo', za_krotko: 'dys.p.krotko', lzej: 'dys.p.lzej' }[z.uwaga];
            return z.pkt < 0 && zle ? t(zle) : t('dys.p.zrobione').replace('{t}', _dysTrening(z));
        }

        const _dysPlakietka = d => d.zmiana ? `<em class="n-zmiana-pkt ${_kolorZmiany(d.zmiana)}">${_znak(d.zmiana)} ${t('dys.odwczoraj')}</em>` : '';

        /** Co dziś da się zyskać i stracić. Nigdy nie namawia do biegania w zły dzień. */
        function _dysGra(d) {
            const g = d.dzis || {}, zdanie = s => `<div class="n-gra"><p>${s}</p></div>`;
            // Kto nie ma już wiadomości do trenera, nie może dostać rady, która kończy się ekranem płatności.
            const czat = currentUserPremium || currentTrialMessagesLeft > 0;
            const wyjscie = czat ? `${t('dys.przeloz.d')} <button type="button" onclick="_dysPrzeloz()">${t('dys.przeloz')}</button>` : d.bezLiczenia?.zostalo > 0 ? t('dys.przeloz.bez') : '';
            if (g.stan === 'trening') return `<div class="n-gra"><h3>${t('dys.gra')}: ${_dysTrening(g)}</h3>
                <div class="n-gra-dwa"><div><span>${t('dys.zrobisz')}</span><b class="plus">${g.zrobisz}</b></div><div><span>${t('dys.odpuscisz')}</span><b class="minus">${g.odpuscisz}</b></div></div>
                ${wyjscie ? `<p>${wyjscie}</p>` : ''}</div>`;
            if (g.stan === 'wolne') return zdanie(t('dys.g.wolne'));
            if (g.stan === 'lzej') return zdanie(t('dys.g.lzej'));
            if (g.stan === 'przerwa') return zdanie(t('dys.g.przerwa'));
            if (g.stan === 'bez_planu') return zdanie(t('dys.g.bezplanu').replace('{n}', g.zrobisz));
            return zdanie(t('dys.g.komplet'));
        }

        /** Wiadomość czeka w polu, wysyła ją zawodnik. */
        function _dysPrzeloz() {
            switchView('coach');
            setTimeout(() => {
                const p = document.getElementById('chat-input'); if (!p) return;
                p.value = t('dys.przeloz.msg'); updateSendBtn(); autoResizeInput(p); p.focus();
            }, 250);
        }

        /** Ostatnie cztery tygodnie dzień po dniu. Palec na wykresie pokazuje dzień i wynik. */
        function _dysWykres(h) {
            if (!h || h.length < 4) return '';
            const W = 320, H = 120, g = 10, dol = 8, v = h.map(x => x.wynik), lo = Math.max(0, Math.min(...v) - 6), hi = Math.min(100, Math.max(...v, lo + 24) + 4);
            const x = i => 4 + i / (h.length - 1) * (W - 10), y = n => g + (hi - n) / (hi - lo) * (H - g - dol);
            const linia = h.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(p.wynik).toFixed(1)).join(' '), k = h.length - 1;
            const spadki = h.map((p, i) => (i && h[i - 1].wynik - p.wynik >= 4 ? `<circle cx="${x(i).toFixed(1)}" cy="${y(p.wynik).toFixed(1)}" r="3.6" fill="#A4513F" stroke="#fff" stroke-width="1.5"/>` : '')).join('');
            return `<div class="n-dys-wykres"><svg id="dys-svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${h.map(p => p.wynik).join(', ')}" onpointerdown="_dysDotyk(event)" onpointermove="_dysDotyk(event)" onpointerleave="_dysDotyk()">
                <defs><linearGradient id="dys-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1A1A1A" stop-opacity=".13"/><stop offset="100%" stop-color="#1A1A1A" stop-opacity="0"/></linearGradient></defs>
                <path d="${linia} L${x(k).toFixed(1)},${H - dol} L${x(0).toFixed(1)},${H - dol} Z" fill="url(#dys-g)"/>
                <path id="dys-linia-line" d="${linia}" fill="none" stroke="#1A1A1A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${spadki}
                <line id="dys-kreska" y1="${g}" y2="${H - dol}" stroke="#1A1A1A" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
                <circle id="dys-kropka" cx="${x(k).toFixed(1)}" cy="${y(v[k]).toFixed(1)}" r="5" fill="#1A1A1A" stroke="#fff" stroke-width="2"/></svg>
                <div class="n-os"><span>${_i18nDate(dzienLokalny(h[0].data), { day: 'numeric', month: 'short' })}</span><span id="dys-dzien"></span><span>${t('lab.chart.today')}</span></div></div>`;
        }
        function _dysDotyk(ev) {
            const svg = document.getElementById('dys-svg'), h = window._lab?.dyscyplina?.historia, el = document.getElementById('dys-dzien'), kr = document.getElementById('dys-kreska'), kp = document.getElementById('dys-kropka');
            if (!svg || !h || !el || !kr || !kp) return;
            const v = h.map(p => p.wynik), lo = Math.max(0, Math.min(...v) - 6), hi = Math.min(100, Math.max(...v, lo + 24) + 4), r = svg.getBoundingClientRect();
            const i = ev ? Math.max(0, Math.min(h.length - 1, Math.round(((ev.clientX - r.left) / r.width * 320 - 4) / 310 * (h.length - 1)))) : h.length - 1;
            const cx = 4 + i / (h.length - 1) * 310;
            kp.setAttribute('cx', cx); kp.setAttribute('cy', 10 + (hi - h[i].wynik) / (hi - lo) * 102);
            kr.setAttribute('x1', cx); kr.setAttribute('x2', cx); kr.setAttribute('opacity', ev ? '.35' : '0');
            el.textContent = ev ? _i18nDate(dzienLokalny(h[i].data), { weekday: 'short', day: 'numeric', month: 'short' }) + ': ' + h[i].wynik : '';
        }

        function _dysKarta(d) {
            if (!d) return '';
            const tytul = `<h2>${t('dys.title')}</h2>`;
            if (d.wynik == null) return `<section class="lab-card n-karta n-lab">${tytul}<p class="n-wazne">${t('dys.odnowa')}</p><p class="n-szary">${t('dys.odnowa.d').replace('{n}', d.dni)}</p></section>`;
            const rek = d.rekord && d.historia.length >= 14 ? (d.wynik >= d.rekord.wynik ? t('dys.rekord.teraz') : t('dys.rekord').replace('{n}', d.rekord.wynik)) : '';
            return `<section class="lab-card n-karta n-lab n-dys"><div class="n-lab-glowa">${tytul}${rek ? `<span class="n-szary">${rek}</span>` : ''}</div>
                <div class="n-dys-wynik"><b id="dys-wynik">${d.wynik}</b>${_dysPlakietka(d)}</div><p class="n-wazne">${_dysPowod(d)}</p>
                ${_dysWykres(d.historia)}${_dysGra(d)}</section>`;
        }

        const _DYS_STATUS = { opuszczony: 'dys.s.opuszczony', przelozony: 'dys.s.przelozony', odrobiony: 'dys.s.odrobiony', ochrona: 'dys.s.ochrona', odpuszczony: 'dys.s.odpuszczony', nieliczony: 'dys.s.nieliczony', dodatkowy: 'dys.s.dodatkowy', zlamane_wolne: 'dys.s.zlamane', wolne: 'dys.s.wolne' };
        /** Jeden dzień = jeden wiersz: trening (albo wolne), pod nim ocena, z prawej punkty z całego dnia. */
        function _dysWiersz(data, zd, zostalo) {
            const z = zd.find(x => x.co !== 'checkin'), pkt = zd.reduce((s, x) => s + x.pkt, 0);
            const uw = z && { za_szybko: 'szybko', za_dlugo: 'dlugo', za_krotko: 'krotko', lzej: 'lzej', bol: 'bol' }[z.uwaga];
            const co = !z ? t('dys.checkin') : z.co === 'wolne' ? t('wtype.rest') : z.dni ? tp('dys.luka', z.dni) : _dysTrening(z);
            const st = !z ? t('dys.s.zrobione') : z.co === 'luka' ? '' : z.ciagiem ? t('dys.s.ciagiem') : _DYS_STATUS[z.co] ? t(_DYS_STATUS[z.co])
                : uw ? t('dys.s.' + uw) : z.odrobione ? t('dys.s.odrobione') : t(z.bezPlanu || z.uwaga === 'zawody' ? 'dys.s.zrobione' : 'dys.s.zplanem');
            // Przy samej górze dobry dzień nie dodaje już całego punktu. Zero wyglądałoby jak nagana.
            const dobrze = !z || (['trening', 'wolne'].includes(z.co) && !uw), guzik = (f, k) => `<button type="button" onclick="${f}">${t(k)}</button>`;
            const guziki = z?.co === 'nieliczony' ? guzik(`_dysNieLicz('${data}',true,this)`, 'dys.cofnij')
                : (z?.co === 'opuszczony' ? guzik(`_dysDopisz('${data}')`, 'dys.dopisz') : '') + (['opuszczony', 'luka'].includes(z?.co) && zostalo > 0 ? guzik(`_dysNieLicz('${data}',false,this)`, 'dys.nielicz') : '');
            return `<li><span class="n-dz">${_capFirst(_i18nDate(dzienLokalny(data), { weekday: 'short' }))}</span><span class="n-co"><b>${co}</b>${st ? `<small>${st}</small>` : ''}${guziki ? `<span class="n-guziki">${guziki}</span>` : ''}</span>${pkt ? `<em class="${_kolorZmiany(pkt)}">${_znak(pkt)}</em>` : dobrze ? `<em class="plus" aria-label="0">✓</em>` : '<em>0</em>'}</li>`;
        }
        /** Choroba albo coś ważnego: dzień wypada z rachunku. Bez pytania o powód i bez Premium. */
        async function _dysNieLicz(data, cofnij, guzik) {
            if (guzik) guzik.disabled = true;
            try {
                await apiFetch('/api/dyscyplina/' + currentUserId + '/nie-licz', { method: 'POST', body: { data, cofnij } });
                await loadHomeForma(true);
            } catch (e) {
                console.error('nie licz:', e?.message || e);
                showVelmToast(t('dys.nielicz.blad'), true);
                if (guzik) guzik.disabled = false;
            }
        }
        function _dysDopisz(data) {
            const p = window._lab?.dyscyplina?.dziennik?.find(x => x.data === data && x.dzien)?.dzien;
            if (p) openCheckin('post', p.typ, p.dystans_km, p); else openCheckinSpozaPlanu(data);
        }

        /** Rozkład drogi do 100 i dziennik. Suma braków zawsze daje dokładnie 100 minus wynik. */
        function _dysSkad(d) {
            if (!d || d.wynik == null || d.stan === 'start') return '';
            const KOL = { opuszczone: '#A4513F', za_mocno: '#C4A35A', niepelne: '#D9BE86', start: '#D8D2C4' }, br = d.braki || [];
            const pasek = `<div class="n-pasek" role="img" aria-label="${d.wynik}/100"><i style="width:${d.wynik}%;background:#1A1A1A"></i>${br.map(b => `<i style="width:${b.pkt}%;background:${KOL[b.kat]}"></i>`).join('')}</div>`;
            const rzedy = br.map(b => `<li><i style="background:${KOL[b.kat]}"></i><span class="n-co"><b>${t('dys.k.' + b.kat)}</b><small>${t('dys.k.' + b.kat + '.d')}</small></span><em>−${b.pkt}</em></li>`).join('');
            const dz = {}; (d.dziennik || []).forEach(z => (dz[z.data] = dz[z.data] || []).push(z));
            const bez = d.bezLiczenia || { zostalo: 0, limit: 5 }, ile = k => t(k).replace('{m}', bez.limit).replace('{n}', bez.zostalo);
            const wiersze = Object.entries(dz).map(([data, zd]) => _dysWiersz(data, zd, bez.zostalo)), oWyjsciu = (d.dziennik || []).some(z => ['opuszczony', 'luka', 'nieliczony'].includes(z.co));
            return `<section class="lab-card n-karta n-lab"><h2>${t('dys.skad').replace('{n}', d.wynik)}</h2>${pasek}
                ${br.length ? `<ul class="n-lista n-braki">${rzedy}</ul>` : `<p class="n-szary">${t('dys.pelne')}</p>`}
                ${wiersze.length ? `<h3>${t('dys.tydzien')}</h3><ul class="n-lista">${wiersze.join('')}</ul>${oWyjsciu ? `<p class="n-szary n-podlista">${ile('dys.nielicz.ile')}</p>` : ''}` : ''}
                <details class="n-reszta"><summary>${t('dys.jak')}</summary><p class="n-szary">${ile('dys.jak.d')}</p></details></section>`;
        }

        /** Pasek na Domu: pierwsza rzecz, którą widać po otwarciu apki. */
        function _dysPasekDomu(d) {
            const el = document.getElementById('home-dys');
            if (!el) return;
            if (!d || d.wynik == null) { el.hidden = true; el.innerHTML = ''; return; }
            el.innerHTML = `<button type="button"><span class="n-co"><strong>${t('dys.title')}</strong><small>${_dysPowod(d)}</small></span><span class="n-dys-maly"><b>${d.wynik}</b>${d.zmiana ? `<em class="${_kolorZmiany(d.zmiana)}">${_znak(d.zmiana)}</em>` : ''}</span></button>`;
            el.firstChild.onclick = () => switchView('charts');
            el.hidden = false;
        }

        /** Chwila po zapisaniu: stary wynik przechodzi w nowy. Znika sama, dotknięcie otwiera Laboratorium. */
        function _dysSkok(przed, d, zDzis = true) {
            if (przed == null || d?.wynik == null) return;
            document.getElementById('dys-skok')?.remove();
            // Zdanie o tym, co właśnie zapisano, nie o wczorajszej stracie, która dalej jest w powodach.
            const dzis = (d.dziennik || []).filter(x => x.data === todayStr()), nowe = dzis.find(x => x.co !== 'checkin') || dzis[0];
            const roz = d.wynik - przed, el = document.createElement('button'), opis = nowe && (zDzis || !roz) ? _dysZdanie({ ...d, braki: [] }, nowe) : roz > 0 ? t('dys.p.dopisane') : _dysPowod(d);
            el.type = 'button'; el.id = 'dys-skok'; el.className = 'n-skok'; el.setAttribute('aria-live', 'polite');
            el.innerHTML = `<b>${przed}</b><span class="n-co"><strong>${t('dys.title')} ${roz ? `<em class="${_kolorZmiany(roz)}">${_znak(roz)}</em>` : ''}</strong><small>${opis}</small></span>`;
            el.onclick = () => { el.remove(); switchView('charts'); };
            document.body.appendChild(el);
            const b = el.firstChild, start = performance.now() + 450;
            (function tick(n) { const p = Math.max(0, Math.min(1, (n - start) / 700)); b.textContent = Math.round(przed + roz * (1 - Math.pow(1 - p, 3))); if (p < 1 && el.isConnected) requestAnimationFrame(tick); })(performance.now());
            setTimeout(() => el.classList.add('znika'), 4600); setTimeout(() => el.remove(), 5000);
        }

        /** Sen, HRV i tętno względem własnej normy. Te same progi co zdanie na Domu. */
        function _labReadyCard(d) {
            const r = d.readiness, tytul = t('lab.ready.title');
            const dz = r?.dane || {}, w = [];
            const rzad = (nazwa, wartosc, ocena, uwaga, m) => w.push(`<button type="button" class="n-rzad" onclick="openMetricDetails('${m}')"><span>${nazwa}</span><b>${wartosc}</b><em${uwaga ? ' class="uwaga"' : ''}>${ocena}</em><i aria-hidden="true">›</i></button>`);
            if (dz.sen) {
                const roz = dz.senBaza ? dz.sen - dz.senBaza : null, krotko = dz.sen < 6, mniej = roz != null && roz <= -0.5;
                rzad(t('metric.sleep'), senTxt(dz.sen), t(krotko ? 'lab.r.short' : mniej ? 'lab.r.less' : 'lab.r.ok'), krotko || mniej, 'sleep');
            }
            if (dz.hrv) rzad('HRV', Math.round(dz.hrv) + ' ms', dz.hrvBaza ? t(dz.hrv < dz.hrvBaza * 0.9 ? 'lab.r.lower' : 'lab.r.ok') : '', dz.hrvBaza && dz.hrv < dz.hrvBaza * 0.9, 'hr');
            if (dz.tetno) rzad(t('lab.r.hr'), Math.round(dz.tetno), dz.tetnoBaza ? t(dz.tetno - dz.tetnoBaza >= 3.5 ? 'lab.r.higher' : 'lab.r.ok') : '', dz.tetnoBaza && dz.tetno - dz.tetnoBaza >= 3.5, 'hr');
            if (d.sleep?.srednioGodzin != null) rzad(t('lab.r.sleep7'), senTxt(d.sleep.srednioGodzin), t(d.sleep.srednioGodzin < 7 ? 'lab.r.short' : 'lab.r.ok'), d.sleep.srednioGodzin < 7, 'sleep');
            const rzedy = w.length ? `<div class="n-rzedy">${w.join('')}</div>` : '';
            if (!r || r.date !== todayStr()) {
                return `<section class="lab-card n-karta n-lab"><h2>${tytul}</h2><p class="n-szary">${r ? t('lab.ready.old').replace('{d}', _i18nDate(dzienLokalny(r.date), { day: 'numeric', month: 'long' })).replace('{n}', r.score) : t('rd.none.d')}</p>${rzedy}
                    ${_juzRano() ? `<button type="button" class="n-drugi obrys" onclick="porannyCheckin()">${t('home.checkin.start')}</button>` : ''}</section>`;
            }
            return `<section class="lab-card n-karta n-lab"><div class="n-lab-glowa"><h2>${tytul}</h2><b style="color:${KOLOR_FORMY(r.score)}">${r.score}</b></div><p class="n-szary">${sanitizeHTML(_radaDnia(r.score))}${r.karaObciazenie >= 8 ? '. ' + t('rd.hardyday') : ''}</p>${rzedy}</section>`;
        }

        // Cztery ostatnie siódemki dni. „27 km w 7 dni, zwykle robisz 33" mówi więcej niż ACWR 0,82.
        function _labLoadCard(load) {
            if (!load) return '';
            const s = load.tygodnie || [], max = Math.max(...s, 1);
            const STAN = { low: ['lab.load.low.short', ''], optimal: ['lab.load.optimal', ''], elevated: ['lab.load.elevated', 'uwaga'], high: ['lab.load.high', 'alarm'] }[load.status] || ['lab.load.optimal', ''];
            const slupki = s.length ? `<div class="n-slupki" role="img" aria-label="${s.map(x => dystTxt(x)).join(', ')}">${s.map((x, i) => `<div><b>${dyst(x, 0)}</b><i style="height:${Math.max(4, Math.round(x / max * 84))}px"${i === s.length - 1 ? ' class="teraz"' : ''}></i><span>${i === s.length - 1 ? t('lab.load.now') : t('lab.load.ago').replace('{n}', s.length - 1 - i)}</span></div>`).join('')}</div>` : '';
            return `<section class="lab-card n-karta n-lab"><div class="n-lab-glowa"><h2>${t('lab.load.title')}</h2><em class="${STAN[1]}">${t(STAN[0])}</em></div>${slupki}
                <p class="n-szary">${t('lab.load.say').replace('{a}', dystTxt(load.acuteKm)).replace('{b}', dystTxt(load.chronicKm))}</p></section>`;
        }

        let _labLoadGen = 0;
        async function loadLab() {
            const el = document.getElementById('lab-content');
            if (!el || !currentUserId) return;
            const gen = ++_labLoadGen; // strażnik: starsze odpowiedzi nie nadpisują nowszych
            try {
                const d = await apiFetch('/api/lab/' + currentUserId);
                if (gen !== _labLoadGen) return;
                window._lab = d;
                el.innerHTML = _dysKarta(d.dyscyplina) + _dysSkad(d.dyscyplina) + _labRacePredictionCard(d.racePrediction, d.dyscyplina, d.trends?.efficiency) + _labReadyCard(d) + _labLoadCard(d.load);
                _labRysujLinie('dys-linia'); _labRysujLinie('lab-race-line');
            } catch (e) {
                if (gen !== _labLoadGen) return;
                el.innerHTML = `<section class="n-karta n-lab"><h2>${t('lab.err.title')}</h2><p class="n-szary">${t('lab.err.desc')}</p><button type="button" class="n-drugi obrys" onclick="loadLab()">${t('com.retry')}</button></section>`;
                console.error('loadLab błąd:', e.message);
            }
        }

        function _labRing(score, color, id) {
            const r = 40, C = 2 * Math.PI * r;
            const has = score != null;
            return '<div style="position:relative;width:96px;height:96px;margin:8px auto 0;">' +
                '<svg width="96" height="96" viewBox="0 0 96 96" style="display:block;overflow:visible;">' +
                    '<circle cx="48" cy="48" r="' + r + '" fill="none" stroke="#EDE8DF" stroke-width="8"/>' +
                    (has ? '<circle id="' + id + '-arc" cx="48" cy="48" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="' + C.toFixed(2) + '" transform="rotate(-90 48 48)" style="transition:stroke-dashoffset 1.1s cubic-bezier(0.22,1,0.36,1);"/>' : '') +
                '</svg>' +
                '<div id="' + id + '-num" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:Outfit,sans-serif;font-size:26px;font-weight:800;font-variant-numeric:tabular-nums;color:' + (has ? '#1A1A1A' : '#C8C2B8') + ';">' + (has ? '0' : '—') + '</div>' +
                '</div>';
        }


        // Liczy od 0 do docelowej wartości z ease-out, jednocześnie z wypełnianiem
        // pierścienia (transition CSS na stroke-dashoffset robi samą kreskę).
        function _labAnimateRing(id, score) {
            const arc = document.getElementById(id + '-arc');
            const num = document.getElementById(id + '-num');
            if (!num || score == null) return;
            const r = 40, C = 2 * Math.PI * r, target = Math.max(0, Math.min(100, score));
            if (arc) requestAnimationFrame(() => requestAnimationFrame(() => {
                arc.style.strokeDashoffset = (C * (1 - target / 100)).toFixed(2);
            }));
            const duration = 1100, start = performance.now(), ease = t => 1 - Math.pow(1 - t, 3);
            (function tick(now) {
                const t = Math.min((now - start) / duration, 1);
                num.textContent = Math.round(target * ease(t));
                if (t < 1) requestAnimationFrame(tick);
            })(start);
        }

        // Obciążenie (ACWR) na pełną szerokość: pasek stref + trójkątny wskaźnik
        // pozycji. Skala 0-2.0 — realny ACWR prawie zawsze mieści się w tym zakresie,
        // progi 0.8/1.3/1.5 to te same wartości co status z backendu. Backend teraz
        // wymaga min. 4 treningów rozciągniętych na 14+ dni zanim w ogóle zwróci
        // load — bez tego 1-2 pierwsze biegi na świeżym koncie potrafiły podbić
        // ACWR do absurdalnych wartości (np. 4.0) i pokazać fałszywe "przeciążenie".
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
        // invert=true: wyższa wartość wyżej na wykresie (Forma, 0-100 gdzie więcej=lepiej).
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

        // Rysuje linię (stroke-dashoffset, jak pace-chart w Statystykach) + liczy w górę
        // wartość liczbową obok. formatFn opcjonalny — domyślnie zaokrąglona liczba
        // całkowita (Forma), dla czasu wyścigu przekazujemy formatter mm:ss.
        function _labAnimateTrendChart(lineId, numId, targetNum, formatFn) {
            const line = document.getElementById(lineId + '-line');
            if (line && typeof line.getTotalLength === 'function') {
                const len = line.getTotalLength();
                if (len > 0) {
                    line.style.strokeDasharray = len;
                    line.style.strokeDashoffset = len;
                    line.style.transition = 'stroke-dashoffset 900ms cubic-bezier(0.4,0,0.2,1)';
                    requestAnimationFrame(() => requestAnimationFrame(() => { line.style.strokeDashoffset = '0'; }));
                }
            }
            const num = numId && document.getElementById(numId);
            if (num && targetNum != null) {
                const fmt = formatFn || (v => String(Math.round(v)));
                const duration = 900, start = performance.now(), ease = t => 1 - Math.pow(1 - t, 3);
                (function tick(now) {
                    const t = Math.min((now - start) / duration, 1);
                    num.textContent = fmt(targetNum * ease(t));
                    if (t < 1) requestAnimationFrame(tick);
                })(start);
            }
        }

        function _labFmtRaceTime(totalSec) {
            if (totalSec == null || !isFinite(totalSec)) return '—';
            const s = Math.max(0, Math.round(totalSec));
            const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
            return h > 0 ? h + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0') : m + ':' + String(sec).padStart(2, '0');
        }

        // Forma: zastępuje surowy tekst AI ("Analiza AI") jedną policzoną wartością
        // 0-100 (nie samym kierunkiem tempa) — ważona kompozycja kilku sygnałów,
        // dokładnie jak Gotowość waży energię/sen/tętno. Wagi rozkładają się
        // dynamicznie na to, co faktycznie mamy (bez zegarka Tętno wypada, reszta
        // się przelicza) — ten sam wzorzec co backendowa formuła Gotowości.
        // Dokładniejsza wersja (konkretne interwały tydzień do tygodnia z danych
        // zegarka) czeka na rework trenerów — to jest v1 algorytmu na danych,
        // które już mamy, do skalibrowania później.
        function _labFormaScore(d) {
            const tr = d.trends || {};
            const parts = [];
            // Tempo: najważniejszy, bezpośredni sygnał fitness. ±20s/km od zera
            // to pełen zakres skali — szybciej niż -20s = 100, wolniej niż +20s = 0.
            if (tr.paceDeltaSec != null) {
                parts.push([clamp01(50 - tr.paceDeltaSec * 2.5), 0.35]);
            }
            // Tętno przy tym samym wysiłku: niższe = lepsza forma. Tylko z zegarka.
            if (tr.hrDelta != null) {
                parts.push([clamp01(50 - tr.hrDelta * 5), 0.20]);
            }
            // Obciążenie: kara za oddalenie od optymalnego ACWR (~1.05) w OBIE
            // strony — zarówno za mało, jak i za dużo obciążenia szkodzi formie.
            if (d.load && d.load.acwr != null) {
                parts.push([clamp01(100 - Math.abs(d.load.acwr - 1.05) * 100), 0.20]);
            }
            // Sen: trend regeneracji wspierający progres.
            if (d.sleep && d.sleep.trend != null) {
                parts.push([clamp01(50 + d.sleep.trend * 5), 0.15]);
            }
            // Gotowość: stan z dzisiejszego rana, mniejsza waga (to migawka, nie trend).
            if (d.readiness && d.readiness.score != null) {
                parts.push([d.readiness.score, 0.10]);
            }
            if (!parts.length) return null;
            const wSum = parts.reduce((s, [, w]) => s + w, 0);
            return Math.round(parts.reduce((s, [v, w]) => s + v * w, 0) / wSum);
        }

        function clamp01(v) { return Math.max(0, Math.min(100, v)); }

        // Plakietka z przezroczystym tłem koloru tekstu (8-cyfrowy hex-alfa — wspierane
        // od lat w Chrome/Safari mobile, cel PWA) — jedyne miejsce gdzie tło ma kolor,
        // reszta karty zostaje monochromatyczna.
        function _labPill(text, color) {
            return '<span style="display:inline-flex;align-items:center;padding:5px 12px;border-radius:20px;background:' + color + '1F;color:' + color + ';font-size:13px;font-weight:700;line-height:1.2;">' + text + '</span>';
        }

        function _labFormaTile(label, val, col, sub) {
            return `<div><span>${label}</span><b style="color:${col}">${val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
        }

        // ── EFEKTYWNOŚĆ BIEGU: ile uderzeń serca kosztuje kilometr ──────────
        //
        // Najczystszy sygnał, że trening działa — i jedyny, którego zawodnik nie
        // złoży sam. Dostawał osobno „tempo −8 s" i „tętno +3" i miał z tego
        // wywnioskować, że poprawa tempa została kupiona wyższym kosztem, więc
        // forma stoi. Nie wywnioskuje. Stosunek tych dwóch liczb mówi to wprost.
        //
        // Karta pojawia się TYLKO z zegarkiem — bez tętna nie ma czego liczyć,
        // a pusty kafelek z myślnikiem to gorsze niż jego brak.
        function _labEfficiencyCard(eff) {
            if (!eff || eff.beatsPerKm == null) return '';

            const KIER = {
                poprawa:     { col: '#4A6B50', txt: t('lab.eff.better'),  ikona: '▼' },
                pogorszenie: { col: '#A4513F', txt: t('lab.eff.worse'),   ikona: '▲' },
                stabilnie:   { col: '#6B6B6B', txt: t('lab.eff.stable'),  ikona: '—' }
            };
            const k = KIER[eff.kierunek] || KIER.stabilnie;
            // Delta ujemna = mniej uderzeń na kilometr = lepiej. Pokazujemy wartość
            // bezwzględną razem ze strzałką, żeby minus nie mylił się z „gorzej".
            const delta = eff.delta != null && eff.delta !== 0
                ? k.ikona + ' ' + Math.abs(wMilach() ? Math.round(eff.delta * 1.609344) : eff.delta) + ' ' + t('lab.eff.unit')
                : t('lab.eff.nodelta');

            return `<section class="lab-card n-karta n-lab"><div class="n-lab-glowa"><h2>${t('lab.eff.title')}</h2><em style="color:${k.col}">${delta}</em></div>
                <div class="n-lab-czas n-mniejszy">${wMilach() ? Math.round(eff.beatsPerKm * 1.609344) : eff.beatsPerKm}</div><p class="n-szary">${tekstJedn(t('lab.eff.sub'))}${eff.kierunek ? ' ' + tekstJedn(k.txt) : ''}</p></section>`;
        }

        function _labFormaCard(d) {
            const tr = d.trends || {};
            const hasPace = tr.paceSec != null && tr.paceDeltaSec != null;

            // Bez kilku tygodni biegania nie ma czego oceniać, a pusta karta tylko zajmuje miejsce.
            if (!hasPace) return '';

            const score = _labFormaScore(d);
            const col = score >= 70 ? '#4A6B50' : (score >= 45 ? '#8A6A1F' : '#A4513F');
            const verdict = score >= 70 ? t('lab.verdict.up') : (score >= 45 ? t('lab.verdict.stable') : t('lab.verdict.down'));

            const dl = tr.paceDeltaSec;
            const hasHr = tr.avgHr != null && tr.hrDelta != null;
            const loadStatusPl = { low: t('lab.load.low.short'), optimal: t('lab.load.optimal'), elevated: t('lab.load.elevated'), high: t('lab.load.high.short') };
            const loadCol = { low: '#6B6B6B', optimal: '#4A6B50', elevated: '#8A6A1F', high: '#A4513F' };
            const sleepT = d.sleep && d.sleep.trend != null ? d.sleep.trend : null;

            const tiles =
                _labFormaTile(t('home.pace'), (dl < 0 ? '▲' : dl > 0 ? '▼' : '=') + ' ' + Math.round(Math.abs(dl) * (wMilach() ? 1.609344 : 1)) + ' s', dl <= 0 ? '#4A6B50' : '#A4513F', t('lab.sub.vs2w')) +
                _labFormaTile(t('cal.hr'), hasHr ? (tr.hrDelta < 0 ? '▼' : tr.hrDelta > 0 ? '▲' : '=') + ' ' + Math.abs(tr.hrDelta) : '—',
                    hasHr ? (tr.hrDelta <= 0 ? '#4A6B50' : '#A4513F') : '#C8C2B8', hasHr ? t('lab.sub.sameeffort') : t('lab.sub.nowatch')) +
                _labFormaTile(t('lab.load.title'), d.load ? (loadStatusPl[d.load.status] || '—') : '—', d.load ? (loadCol[d.load.status] || '#6B6B6B') : '#C8C2B8', t('lab.sub.thisweek')) +
                _labFormaTile(t('metric.sleep'), sleepT != null ? (sleepT > 0 ? '▲ ' + sleepT : sleepT < 0 ? '▼ ' + Math.abs(sleepT) : '= 0') : '—',
                    sleepT != null ? (sleepT >= 0 ? '#4A6B50' : '#A4513F') : '#C8C2B8', t('lab.sub.vslastweek'));

            // User odrzucił pojedynczy pierścień — chce widzieć TREND w czasie ("czy
            // idzie w górę"). Wymóg ≥3 ważnych punktów (spośród 8 tyg. historii + dziś)
            // zanim w ogóle pokażemy wykres — inaczej fallback do pierścienia, żeby nie
            // pokazywać pewnie wyglądającej linii z 1-2 prawdziwych punktów.
            const points = _labFormaChartPoints(d.formaHistory, d);
            const validCount = points.filter(p => p.y != null).length;
            let bodyHtml;
            if (validCount >= 3) {
                const chart = _labTrendSVG(points, {
                    invert: true, color: '#1A1A1A', lineId: 'lab-forma-line', tipId: 'lab-forma',
                    dotColorFor: v => v >= 70 ? '#4A6B50' : (v >= 45 ? '#8A6A1F' : '#A4513F')
                });
                const firstValid = points.find(p => p.y != null);
                const delta = (firstValid && firstValid.y !== score) ? score - firstValid.y : null;
                const deltaPill = delta != null
                    ? _labPill((delta >= 0 ? '▲ +' : '▼ ') + Math.abs(delta), delta >= 0 ? '#4A6B50' : '#A4513F')
                    : '';
                bodyHtml =
                    '<div style="display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;">' +
                        '<span id="lab-forma-num" style="font-family:Outfit,sans-serif;font-size:38px;font-weight:800;color:' + col + ';font-variant-numeric:tabular-nums;line-height:1;">0</span>' +
                        _labPill(verdict, col) + deltaPill +
                    '</div>' +
                    '<div style="font-size:12px;color:#6B6B6B;margin:8px 0 4px;">' + t('lab.chart.hint') + '</div>' +
                    (chart ? chart.html : '') +
                    '<div style="display:flex;justify-content:space-between;font-size:11px;color:#B0A89E;margin-top:4px;"><span>' + t('lab.chart.from') + '</span><span>' + t('lab.chart.today') + '</span></div>';
            } else {
                bodyHtml = _labRing(score, col, 'lab-ring-forma') +
                    '<div style="margin-top:10px;">' + _labPill(verdict, col) + '</div>' +
                    '<div style="font-size:11.5px;color:#B0A89E;margin-top:10px;">' + t('lab.chart.soon') + '</div>';
            }

            return `<section class="lab-card n-karta n-lab"><h2>${t('lab.forma.title')}</h2><p class="n-szary">${t('lab.forma.sub')}</p>
                <div class="n-forma">${bodyHtml}</div><div class="n-kafelki n-forma-kafle">${tiles}</div></section>`;
        }

        // Surowe sygnały z backendu (formaHistory) → punkty wykresu, licząc KAŻDY
        // tydzień przez _labFormaScore() — te same wagi co "dziś", jedno miejsce,
        // bez ryzyka że backend i frontend policzą Formę inaczej. Tydzień bez
        // wystarczających sygnałów → _labFormaScore zwraca null → przerwa w linii.
        // label/sub zasilają tooltip po dotknięciu punktu (_labTrendSVG + showStatsTip).
        function _labFormaChartPoints(history, d) {
            const hist = history || [];
            const pts = hist.map((h, i) => {
                const y = _labFormaScore({
                    trends: { paceDeltaSec: h.paceDeltaSec, hrDelta: h.hrDelta },
                    load: h.acwr != null ? { acwr: h.acwr } : null,
                    sleep: h.sleepTrend != null ? { trend: h.sleepTrend } : null,
                    readiness: h.readiness != null ? { score: h.readiness } : null
                });
                const weeksAgo = hist.length - i;
                return { y, label: weeksAgo === 1 ? t('lab.weekago1') : t('lab.weeksago').replace('{n}', weeksAgo), sub: y != null ? y + ' ' + t('lab.pts') : t('lab.nodata.short') };
            });
            const today = _labFormaScore(d);
            pts.push({ y: today, label: t('lab.today'), sub: today != null ? today + ' ' + t('lab.pts') : '' });
            return pts;
        }

        const _LAB_RODZAJ = { 'interwały': () => TYPE_LABEL('interval').toLowerCase(), 'tempo': () => TYPE_LABEL('tempo').toLowerCase(), 'zawody': () => t('lab.bt.race'), 'bieg': () => t('lab.bt.run') };

        function _labBasedOnText(b) {
            if (!b) return '';
            const co = (_LAB_RODZAJ[b.type] || (() => sanitizeHTML(b.type || '')))();
            return [co + ' ' + dystTxt(b.distanceKm), b.date ? _i18nDate(dzienLokalny(b.date), { day: 'numeric', month: 'long' }) : ''].filter(Boolean).join(', ') + (b.confidence === 'low' ? t('lab.basedon.lowconf') : '');
        }

        // Pierwsza karta w Laboratorium: po to człowiek tu wchodzi, „ile bym dziś pobiegł".
        function _labRacePredictionCard(rp) {
            if (!rp) return '';
            const nazwa = _labDystans(rp), naglowek = `<h2>${_capFirst(t('lab.race.if').replace('{d}', nazwa))}</h2>`;
            if (!rp.current) return `<section class="lab-card n-karta n-lab">${naglowek}<p class="n-szary">${t('lab.race.nodata.desc')}</p></section>`;

            const hist = rp.history || [], teraz = rp.current.predictedSec, cel = rp.goalTimeSec;
            const opis = (s, b) => _labFmtRaceTime(s) + (b ? ' · ' + (_LAB_RODZAJ[b.type] || (() => b.type))() : '');
            const punkty = hist.map((h, i) => {
                const ile = hist.length - i;
                return { y: h.predictedSec, label: ile === 1 ? t('lab.weekago1') : t('lab.weeksago').replace('{n}', ile), sub: h.predictedSec != null ? opis(h.predictedSec, h.basedOn) : t('lab.nodata.short') };
            });
            punkty.push({ y: teraz, label: t('lab.today'), sub: opis(teraz, rp.current.basedOn) });

            const dawniej = hist.length >= 4 ? hist[hist.length - 4].predictedSec : null, roz = dawniej != null ? dawniej - teraz : null;
            const zmiana = roz == null ? '' : Math.abs(roz) < 20 ? `<p class="n-roznica n-szara">${t('lab.race.same')}</p>`
                : `<p class="n-roznica${roz < 0 ? ' brak' : ''}">${t(roz > 0 ? 'lab.race.faster' : 'lab.race.slower').replace('{t}', _labFmtRaceTime(Math.abs(roz)))}</p>`;
            const wykres = punkty.filter(p => p.y != null).length < 3 ? null : _labTrendSVG(punkty, {
                invert: false, color: '#1A1A1A', lineId: 'lab-race-line', tipId: 'lab-race', yFmt: _labFmtRaceTime,
                refLine: cel != null ? { value: cel, label: t('lab.race.goal') + ' ' + _labFmtRaceTime(cel) } : undefined
            });
            return `<section class="lab-card n-karta n-lab">${naglowek}<div class="n-lab-czas">${_labFmtRaceTime(teraz)}</div>${zmiana}
                ${wykres ? wykres.html + `<div class="n-os"><span>${t('lab.chart.from')}</span><span>${t('lab.chart.today')}</span></div>` : cel != null ? `<p class="n-szary">${t('lab.race.goal')}: ${_labFmtRaceTime(cel)}</p>` : ''}
                <p class="n-szary">${t('lab.race.from').replace('{x}', _labBasedOnText(rp.current.basedOn))}</p></section>`;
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
            if (d.sleep?.score != null && d.sleep.srednioGodzin != null) rzad(t('lab.r.sleep7'), senTxt(d.sleep.srednioGodzin), t('lab.r.score').replace('{n}', d.sleep.score), d.sleep.score < 45, 'sleep');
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
                el.innerHTML = _labRacePredictionCard(d.racePrediction) + _labReadyCard(d) + _labLoadCard(d.load) + _labEfficiencyCard(d.trends && d.trends.efficiency) + _labFormaCard(d);

                const forma = _labFormaScore(d);
                if (_labFormaChartPoints(d.formaHistory, d).filter(p => p.y != null).length >= 3) _labAnimateTrendChart('lab-forma-line', 'lab-forma-num', forma);
                else if (forma != null) _labAnimateRing('lab-ring-forma', forma);
                _labAnimateTrendChart('lab-race-line');
            } catch (e) {
                if (gen !== _labLoadGen) return;
                el.innerHTML = `<section class="n-karta n-lab"><h2>${t('lab.err.title')}</h2><p class="n-szary">${t('lab.err.desc')}</p><button type="button" class="n-drugi obrys" onclick="loadLab()">${t('com.retry')}</button></section>`;
                console.error('loadLab błąd:', e.message);
            }
        }

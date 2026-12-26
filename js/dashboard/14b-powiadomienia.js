        // ── POWIADOMIENIA ────────────────────────────────────────────────────
        // Jedno dziennie i tylko wtedy, gdy trening na dziś jeszcze czeka. O tym, czy i co wysłać,
        // decyduje serwer (velm-backend/lib/powiadomienia.js). Tu jest zgoda, godzina i wyłącznik.
        //
        // W apce z Google Play przeglądarkowych powiadomień nie ma, więc planuje je sam telefon
        // (wtyczka LocalNotifications), z planu, który już ma. Serwer o tym telefonie nie wie.

        const PUSH_GODZINA = 18, PUSH_ID = 7100;
        const _pushWtyczka = () => (_isNativeApp() && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) || null;
        const _pushWlaczone = () => !!currentUserId && localStorage.getItem('velm_push') === String(currentUserId);
        const _pushGodzina = () => Number(localStorage.getItem('velm_push_godz')) || PUSH_GODZINA;
        const _pushCzas = g => new Date(2026, 0, 1, g).toLocaleTimeString(_appLang, { hour: 'numeric', minute: '2-digit' });

        /** 'tak' = da się włączyć, 'zablokowane', 'dodaj' = iPhone poza ekranem początkowym, 'nie' */
        function _pushStan() {
            if (_isNativeApp()) return _pushWtyczka() ? (localStorage.getItem('velm_push_odmowa') ? 'zablokowane' : 'tak') : 'nie';
            const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            if (iphone && navigator.standalone !== true && !matchMedia('(display-mode: standalone)').matches) return 'dodaj';
            if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'nie';
            return Notification.permission === 'denied' ? 'zablokowane' : 'tak';
        }

        const _pushTrasa = () => '/api/powiadomienia/' + currentUserId;
        async function _pushAdres() {
            const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, x) => setTimeout(() => x(new Error('service worker')), 8000))]);
            return { reg, sub: await reg.pushManager.getSubscription() };
        }
        /** Podpina ten telefon na serwerze. Zakłada, że zgoda systemu już jest. */
        async function _pushPodepnij(godzina) {
            const { klucz } = await apiFetch(_pushTrasa()), a = await _pushAdres();
            const surowy = Uint8Array.from(atob(klucz.replace(/-/g, '+').replace(/_/g, '/')), z => z.charCodeAt(0));
            const stary = a.sub?.options?.applicationServerKey;
            // Inny klucz serwera = stary adres jest martwy, trzeba nowego.
            if (a.sub && stary && String(new Uint8Array(stary)) !== String(surowy)) { await a.sub.unsubscribe(); a.sub = null; }
            const sub = a.sub || await a.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: surowy });
            const r = await apiFetch(_pushTrasa(), { method: 'PUT', body: { subskrypcja: sub.toJSON(), ...(godzina ? { godzina } : {}) } });
            localStorage.setItem('velm_push', String(currentUserId)); localStorage.setItem('velm_push_godz', r.godzina); localStorage.setItem('velm_push_dzien', todayStr());
            return sub;
        }

        async function wlaczPowiadomienia(guzik) {
            if (guzik) guzik.disabled = true;
            try {
                // Pytanie systemu musi wyjść prosto z kliknięcia, inaczej iPhone go nie pokaże. Dlatego przed wszystkim innym.
                const w = _pushWtyczka(), zgoda = w ? (await w.requestPermissions()).display : await Notification.requestPermission();
                if (zgoda !== 'granted') {
                    if (w) localStorage.setItem('velm_push_odmowa', '1');
                    showVelmToast(t('push.odmowa'), true);
                } else if (w) {
                    localStorage.removeItem('velm_push_odmowa'); localStorage.setItem('velm_push', String(currentUserId));
                    await _pushZaplanuj(window._lab?.dyscyplina); showVelmToast(t('push.wlaczone').replace('{h}', _pushCzas(_pushGodzina())), false);
                } else {
                    const sub = await _pushPodepnij();
                    await wyslijProbne(sub.endpoint);
                }
            } catch (e) { console.error('powiadomienia:', e?.message || e); showVelmToast(t('push.blad'), true); }
            if (guzik) guzik.disabled = false;
            _pushOdrysuj();
        }
        async function wylaczPowiadomienia() {
            try {
                const w = _pushWtyczka();
                localStorage.removeItem('velm_push');
                if (w) await _pushZaplanuj(null);
                else {
                    const { sub } = await _pushAdres();
                    if (sub) { await apiFetch(_pushTrasa(), { method: 'DELETE', body: { endpoint: sub.endpoint } }); await sub.unsubscribe(); }
                }
            } catch (e) { console.error('powiadomienia:', e?.message || e); showVelmToast(t('push.blad'), true); }
            _pushOdrysuj();
        }
        /** Prawdziwe powiadomienie z serwera na ten telefon. Dowód, że cała droga działa. */
        async function wyslijProbne(endpoint) {
            try {
                const cel = endpoint || (await _pushAdres()).sub?.endpoint, r = await apiFetch(_pushTrasa() + '/proba', { method: 'POST', body: { endpoint: cel } });
                showVelmToast(r.success ? t('push.wlaczone').replace('{h}', _pushCzas(_pushGodzina())) : t('push.blad'), !r.success);
            } catch (e) { showVelmToast(e?.status === 429 ? t('push.chwila') : t('push.blad'), true); }
        }
        async function zmienGodzinePowiadomien(g) {
            const stara = _pushGodzina(); localStorage.setItem('velm_push_godz', g);
            try { if (_pushWtyczka()) await _pushZaplanuj(window._lab?.dyscyplina); else await apiFetch(_pushTrasa(), { method: 'PUT', body: { godzina: Number(g) } }); }
            catch (e) { localStorage.setItem('velm_push_godz', stara); showVelmToast(t('push.blad'), true); _pushOdrysuj(); }
        }

        /** Raz dziennie po cichu: adres telefonu potrafi się zmienić, a wylogowanie go odpina. `teraz` po zmianie hasła. */
        async function synchronizujPowiadomienia(teraz) {
            if (_isNativeApp() || !currentUserId || _pushStan() !== 'tak') return;
            try {
                const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription();
                if (!_pushWlaczone()) { if (sub) await sub.unsubscribe(); return; }       // telefon po kimś innym
                if (Notification.permission !== 'granted') { localStorage.removeItem('velm_push'); return; }
                if (teraz || !sub || localStorage.getItem('velm_push_dzien') !== todayStr()) await _pushPodepnij();
            } catch (e) { console.warn('powiadomienia, odświeżenie:', e?.message || e); }
        }
        /** Przed wylogowaniem: ten telefon nie ma już dostawać niczyich treningów. */
        async function odepnijPowiadomienia() {
            try {
                const w = _pushWtyczka(); if (w) return await _pushAnuluj(w);
                await (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription())?.unsubscribe();
            } catch (e) { /* bez sieci też się wylogowujemy, serwer odepnie telefon sam */ }
        }

        // ── Apka z Google Play: telefon planuje sam, z planu tygodnia ──
        const _pushAnuluj = w => w.cancel({ notifications: [0, 1, 2, 3, 4, 5, 6].map(i => ({ id: PUSH_ID + i })) });
        async function _pushZaplanuj(d) {
            const w = _pushWtyczka(); if (!w) return;
            await _pushAnuluj(w);
            if (!_pushWlaczone() || !d || d.wynik == null || d.zRzedu >= 3 || ['przerwa', 'lzej'].includes(d.dzis?.stan)) return;
            const start = dataStartu(window._userOnb), lista = [];
            for (let i = 0; i < 7; i++) {
                const kiedy = new Date(); kiedy.setDate(kiedy.getDate() + i); kiedy.setHours(_pushGodzina(), 0, 0, 0);
                const data = toDateStr(kiedy), p = (calendarPlan?.dni || []).find(x => x.data === data);
                if (kiedy <= new Date() || !p || !p.typ || p.typ === 'rest' || data === start || (i === 0 && d.dzis?.stan !== 'trening')) continue;
                lista.push({ id: PUSH_ID + i, title: t('push.tytul').replace('{t}', _dysTrening({ typ: p.typ, km: p.dystans_km })), smallIcon: 'ic_stat_velm',
                    isExactNotification: false,          // bez tego Android przy każdym planowaniu otwiera ekran z prośbą o dokładne budziki
                    // Na jutro nie znamy jeszcze wyniku, więc nie zmyślamy liczby.
                    body: i === 0 ? t('push.dzis').replace('{w}', d.wynik).replace('{z}', d.dzis.zrobisz).replace('{o}', d.dzis.odpuscisz) : t('push.potem'), schedule: { at: kiedy, allowWhileIdle: true } });
            }
            if (lista.length) await w.schedule({ notifications: lista });
        }

        // ── EKRANY ───────────────────────────────────────────────────────────
        /** Jedno pytanie na Domu, dopiero gdy zawodnik ma za sobą pierwszy trening. „Nie teraz" kończy temat na dobre. */
        function _pushPytanie(d) {
            const el = document.getElementById('home-push'); if (!el) return;
            const pytaj = d?.wynik != null && d.stan === 'gra' && !_pushWlaczone() && !localStorage.getItem('velm_push_nie') && _pushStan() === 'tak' && (_isNativeApp() || Notification.permission === 'default');
            el.hidden = !pytaj;
            el.innerHTML = pytaj ? `<div class="n-pytanie"><strong>${t('push.pyt')}</strong><span>${t('push.pyt.d').replace('{h}', _pushCzas(_pushGodzina()))}</span>
                <button type="button" class="n-drugi obrys" onclick="wlaczPowiadomienia(this)">${t('push.wlacz')}</button><button type="button" class="n-drugi n-nie" onclick="_pushNie()">${t('push.nie')}</button></div>` : '';
        }
        function _pushNie() { localStorage.setItem('velm_push_nie', '1'); _pushPytanie(null); showVelmToast(t('push.nie.d'), false); }

        function rysujPowiadomienia() {
            const el = document.getElementById('push-karta'); if (!el) return;
            const stan = _pushStan(), wl = _pushWlaczone() && stan === 'tak';
            // Zgoda mogła zostać przywrócona w ustawieniach telefonu.
            if (stan === 'zablokowane' && _pushWtyczka()) _pushWtyczka().checkPermissions().then(z => { if (z.display === 'granted' || z.display === 'prompt') { localStorage.removeItem('velm_push_odmowa'); rysujPowiadomienia(); } }).catch(() => {});
            if (stan !== 'tak') { el.innerHTML = `<p class="n-push-opis">${t('push.stan.' + stan)}</p>`; return; }
            const godziny = Array.from({ length: 16 }, (_, i) => i + 6).map(g => `<option value="${g}"${g === _pushGodzina() ? ' selected' : ''}>${_pushCzas(g)}</option>`).join('');
            el.innerHTML = `<div class="n-push-rzad"><strong id="push-et">${t('push.przyp')}</strong><button type="button" role="switch" class="n-przelacznik" aria-checked="${wl}" aria-labelledby="push-et" onclick="this.getAttribute('aria-checked') === 'true' ? wylaczPowiadomienia() : wlaczPowiadomienia(this)"><i></i></button></div>
                <p class="n-push-opis">${t('push.opis')}</p>
                ${wl ? `<label class="n-push-rzad n-push-godz"><span>${t('push.godz')}</span><select class="s-input" onchange="zmienGodzinePowiadomien(this.value)">${godziny}</select></label>
                ${_isNativeApp() ? '' : `<button type="button" class="n-drugi obrys" onclick="wyslijProbne()">${t('push.proba')}</button>`}` : ''}`;
        }
        function _pushOdrysuj() { rysujPowiadomienia(); _pushPytanie(window._lab?.dyscyplina); }

        // Stuknięcie w powiadomienie przy otwartej apce: pokaż dzisiejszy trening, a nie ekran, na którym została.
        navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.typ === 'powiadomienie' && currentUserId) switchView('home'); });

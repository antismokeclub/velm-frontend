#!/usr/bin/env node
'use strict';
// Czas celu i rekordu z kreatora: „1:45" na półmaraton to 1 h 45 min, na kilometr 1 min 45 s.
//   node tools/test_czas_celu.js
// Bierze PRAWDZIWE funkcje z js/dashboard/10-kreator-celu.js, nie kopię.
const fs = require('fs'), path = require('path');
const kod = fs.readFileSync(path.join(__dirname, '../js/dashboard/10-kreator-celu.js'), 'utf8');
const { czas, pb } = new Function('t', 'document', 'window', kod + ';return { czas: _wizCzas, pb: _wizApplyPb };')(k => k, {}, {});

let ok = 0, zle = 0;
const t = (opis, jest, ma) => { const w = JSON.stringify(jest) === JSON.stringify(ma); w ? ok++ : zle++; console.log(`  ${w ? 'OK  ' : 'BLAD'} ${opis}${w ? '' : `: jest ${JSON.stringify(jest)}, ma być ${JSON.stringify(ma)}`}`); };
const hms = (tekst, dist, customDist) => { const c = czas(tekst, { dist, customDist }); return c && [c.h, c.m, c.s]; };

t('półmaraton 1:45 to 1 h 45 min', hms('1:45', 'half'), [1, 45, 0]);
t('półmaraton 1:45:30', hms('1:45:30', 'half'), [1, 45, 30]);
t('półmaraton 95:00 to 1 h 35 min', hms('95:00', 'half'), [1, 35, 0]);
t('maraton 3:30', hms('3:30', 'marathon'), [3, 30, 0]);
t('ultra 50 km 5:30', hms('5:30', 'ultra'), [5, 30, 0]);
t('5 km 21:30', hms('21:30', '5k'), [0, 21, 30]);
t('10 km 45:00', hms('45:00', '10k'), [0, 45, 0]);
t('10 km 1:05 to godzina pięć', hms('1:05', '10k'), [1, 5, 0]);
t('własny dystans 15 km 1:10', hms('1:10', 'other', '15'), [1, 10, 0]);
t('własny dystans 1 km 3:20', hms('3:20', 'other', 1), [0, 3, 20]);
t('spacje dookoła', hms(' 1:45 ', 'half'), [1, 45, 0]);
for (const [x, d] of [['', 'half'], ['abc', 'half'], ['45', 'half'], ['1:75', 'half'], ['1:45:00', '5k'], ['5:00', '10k'], ['1:2:3:4', 'half'], ['-1:45', 'half']]) t(`„${x}" na ${d}: odrzucone`, hms(x, d), null);

let u = {}; pb(u, { dist: 'half', pb: '1:52' }, 'time');
t('rekord 1:52 zapisuje się jako godzina i 52 minuty', u, { time_pb_none: false, time_pb_hours: 1, time_pb_mins: 52, time_pb_secs: 0 });
u = {}; pb(u, { dist: 'half', pb: '', pbNone: false }, 'distance'); t('puste pole to brak rekordu', u, { distance_pb_none: true });

console.log(zle ? `\nBLEDY: ${zle}` : `\nWSZYSTKO ZDANE: ${ok} zdanych, 0 oblanych`);
process.exit(zle ? 1 : 0);

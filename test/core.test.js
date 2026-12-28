const test = require('node:test'), A = require('node:assert/strict'), C = require('../www/core.js');
const M = 1 / 111194.93, T0 = 1.8e12, near = (a, b, e) => A.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
const f = (y, t, speed, acc = 8) => ({ lat: 54 + y * M, lon: 18, acc, speed, dir: null, t: T0 + t * 1000 });
function run(v, secs, speed = v) { const tr = C.newTrip(T0); for (let i = 0; i <= secs; i++) C.addFix(tr, f(v * i, i, speed)); return tr; }
test('dystans, średnia, maksimum, kierunek', () => { const t = run(25, 1800); near(t.m, 45000, 60); near(C.avg(t), 90, .2); near(t.max, 90, .01); near(t.dir % 360, 0, .01); });
test('bez prędkości z GPS', () => near(run(20, 600, null).m, 12000, 60));
test('dryf na postoju nie dolicza drogi', () => { const t = C.newTrip(T0); for (let i = 0; i < 600; i++) C.addFix(t, f(i % 2 ? 4 : -4, i, .2)); A.equal(t.m, 0); });
test('skok i słaby odczyt są pomijane', () => { const t = run(20, 60); A.equal(C.addFix(t, f(1e5, 61, 20)), false); A.equal(C.addFix(t, f(1220, 61, 20, 200)), false); near(t.m, 1200, 2); });
test('tunel liczony w linii prostej', () => { const t = run(20, 60); C.addFix(t, f(3000, 150, 20)); near(t.m, 3000, 2); near(t.est, 1800, 2); });
test('kierunek na wschód', () => near(C.course({ lat: 54, lon: 18 }, { lat: 54, lon: 18.01 }), 90, .1));
test('słońce nad Gdańskiem 28.12: noc, dzień, noc', () => {
  const s = h => C.sun(54.35, 18.65, Date.UTC(2026, 11, 28, h));
  A.ok(s(5) < -3); near(s(11), 12.3, 1); A.ok(s(16) < -3);
});

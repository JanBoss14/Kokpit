const test = require('node:test'), A = require('node:assert/strict'), N = require('../www/nav.js');
const K = 111194.93, C = Math.cos(54 * Math.PI / 180), near = (a, b, e) => A.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
const P = (x, y) => [54 + y / K, 18 + x / K / C];
function enc(pts) { let o = '', a = 0, b = 0; const e = v => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 32) { s += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }; for (const p of pts) { const x = Math.round(p[0] * 1e6), y = Math.round(p[1] * 1e6); o += e(x - a) + e(y - b); a = x; b = y; } return o; }
// 2 km na północ, w prawo 1 km na wschód, cel
const json = () => ({ trip: { summary: { has_toll: false }, legs: [{ shape: enc([P(0, 0), P(0, 1000), P(0, 2000), P(500, 2000), P(1000, 2000)]), maneuvers: [
  { type: 1, instruction: 'Jedź na północ.', begin_shape_index: 0, time: 100 }, { type: 10, instruction: 'Skręć w prawo w Długą.', verbal_transition_alert_instruction: 'Skręć w prawo w Długą.', begin_shape_index: 2, time: 60 }, { type: 4, instruction: 'Dotarłeś do celu.', begin_shape_index: 4, time: 0 }] }] } });
const at = (x, y, v = 14) => { const [lat, lon] = P(x, y); return { lat, lon, acc: 8, v }; };
test('długość, czas i dekodowanie', () => { const r = N.build(json()); near(r.len, 3000, 3); A.equal(r.time, 160); near(r.steps[1].at, 2000, 2); });
test('odległość do skrętu i czas do celu', () => { const r = N.build(json()), s = N.step(r, at(3, 1000)); near(s.gap, 1000, 3); near(s.left, 2000, 3); near(s.time, 110, 1); A.equal(s.next.type, 10); });
test('przejazd: dwa komunikaty o skręcie i jeden o celu', () => {
  const r = N.build(json()), said = []; let end = 0;
  for (let d = 0; d <= 3000; d += 14) { const s = N.step(r, d < 2000 ? at(2, d) : at(d - 2000, 2002)); if (s.say) said.push(s.say); if (s.done) { end = 1; break; } }
  A.equal(end, 1); A.equal(said.length, 3 + (said.some(x => /Za .*Dotar/.test(x)) ? 1 : 0), said.join(' | ')); A.match(said[0], /^Za \d+ metrów: Skręć w prawo/); A.equal(said[1], 'Skręć w prawo w Długą.'); A.match(said.at(-1), /celu/);
});
test('zjechanie z trasy prosi o przeliczenie dopiero po kilku odczytach', () => { const r = N.build(json()); N.step(r, at(0, 500)); let n = 0, s; do { n++; s = N.step(r, at(100 + n * 14, 500)); } while (!s.reroute); A.equal(n, 4); });
test('postój obok trasy nie przelicza', () => { const r = N.build(json()); let s; for (let i = 0; i < 20; i++) s = N.step(r, at(90, 500, 0)); A.equal(s.reroute, false); });
test('polska odmiana odległości', () => { for (const [m, w] of [[320, 'Za 300 metrów'], [1000, 'Za kilometr'], [1500, 'Za półtora kilometra'], [2000, 'Za 2 kilometry'], [5000, 'Za 5 kilometrów'], [12000, 'Za 12 kilometrów'], [22000, 'Za 22 kilometry']]) A.equal(N.words(m), w); });

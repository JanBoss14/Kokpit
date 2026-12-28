// Pomiar trasy: bez DOM, testowane w test/core.test.js
(function (root) {
  const R = 6371000, rad = x => x * Math.PI / 180, deg = x => x * 180 / Math.PI;
  const MAX_ACC = 50, STILL = 3 / 3.6, JUMP = 70, GAP = 20000;
  function dist(a, b) {
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function course(a, b) {
    const p = rad(a.lat), q = rad(b.lat), l = rad(b.lon - a.lon);
    return (deg(Math.atan2(Math.sin(l) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(l))) + 360) % 360;
  }
  // m = metry, mv = ms w ruchu, max = km/h, est = metry policzone w linii prostej
  const newTrip = t => ({ start: t, m: 0, mv: 0, max: 0, est: 0, v: 0, dir: 0, last: null, rej: 0 });

  // fix: {lat, lon, acc, speed (m/s lub null), dir (stopnie lub null), t}. Zwraca true, gdy odczyt przyjęto.
  function addFix(tr, f) {
    if (!(f.acc <= MAX_ACC)) return false;
    const a = tr.last, hasV = typeof f.speed === 'number' && f.speed >= 0;
    if (!a) { tr.last = f; tr.v = hasV && f.speed >= STILL ? f.speed : 0; return true; }
    const dt = f.t - a.t; if (dt <= 0) return false;
    const d = dist(a, f);
    if (d / (dt / 1000) > JUMP) { if (++tr.rej >= 3) { tr.last = f; tr.rej = 0; } return false; }
    tr.rej = 0;
    let add = 0, v;
    if (dt > GAP) {
      if (d > Math.max(50, 2 * f.acc)) { add = d; tr.est += d; }
      v = hasV ? f.speed : 0;
    } else if (hasV) { v = f.speed; if (v >= STILL) add = d; }
    else {
      if (d < Math.max(f.acc, 8)) { if (dt > 8000) { tr.v = 0; tr.last = f; } return true; }
      v = d / (dt / 1000); if (v >= STILL) add = d;
    }
    if (v < STILL) v = 0;
    if (v) { if (typeof f.dir === 'number' && f.dir >= 0) tr.dir = f.dir; else if (d > 5) tr.dir = course(a, f); }
    tr.last = f; tr.v = v; tr.m += add; if (add) tr.mv += dt;
    tr.max = Math.max(tr.max, v * 3.6);
    return true;
  }
  const avg = tr => tr.mv ? tr.m / tr.mv * 3600 : 0;

  // Wysokość słońca w stopniach (przybliżenie do ok. 1°), do trybu nocnego
  function sun(lat, lon, t) {
    const n = t / 86400000 - 10957.5, g = rad(357.528 + .9856003 * n), L = 280.46 + .9856474 * n;
    const l = rad(L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)), e = rad(23.439);
    const dec = Math.asin(Math.sin(e) * Math.sin(l)), ra = deg(Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)));
    const h = rad(280.46062 + 360.98564737 * n + lon - ra);
    return deg(Math.asin(Math.sin(rad(lat)) * Math.sin(dec) + Math.cos(rad(lat)) * Math.cos(dec) * Math.cos(h)));
  }
  const api = { dist, course, newTrip, addFix, avg, sun };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Core = api;
})(typeof self === 'undefined' ? this : self);

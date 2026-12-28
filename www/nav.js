// Prowadzenie po trasie z Valhalli: bez DOM, testowane w test/nav.test.js
(function (root) {
  const K = 111194.93, rad = x => x * Math.PI / 180;
  const flat = (a, b) => [(b[1] - a[1]) * K * Math.cos(rad(a[0])), (b[0] - a[0]) * K];

  function decode(s) {
    const out = []; let i = 0, la = 0, lo = 0;
    const next = () => { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
    while (i < s.length) { la += next(); lo += next(); out.push([la / 1e6, lo / 1e6]); }
    return out;
  }
  function build(json) {
    const leg = json.trip.legs[0], pts = decode(leg.shape), cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(...flat(pts[i - 1], pts[i])));
    let t = 0;
    const steps = leg.maneuvers.map(m => {
      const s = { at: cum[m.begin_shape_index], type: m.type, text: m.instruction, soon: m.verbal_transition_alert_instruction || m.instruction, now: m.verbal_pre_transition_instruction || m.instruction, exit: m.roundabout_exit_count || 0, t, dur: m.time, said: 0 };
      t += m.time; return s;
    });
    return { pts, cum, steps, len: cum[cum.length - 1], time: t, toll: !!json.trip.summary.has_toll, along: 0, off: 0, bad: 0 };
  }
  // Rzut pozycji na trasę; najpierw blisko ostatniego miejsca, żeby pętle i wiadukty nie myliły.
  function snap(r, lat, lon) {
    const scan = (from, to) => {
      let best = null;
      for (let i = 0; i < r.pts.length - 1; i++) {
        if (r.cum[i + 1] < from || r.cum[i] > to) continue;
        const [x, y] = flat(r.pts[i], r.pts[i + 1]), [px, py] = flat(r.pts[i], [lat, lon]), L = x * x + y * y;
        const k = L ? Math.max(0, Math.min(1, (px * x + py * y) / L)) : 0, off = Math.hypot(px - k * x, py - k * y);
        if (!best || off < best.off) best = { off, along: r.cum[i] + k * Math.sqrt(L), lat: r.pts[i][0] + k * (r.pts[i + 1][0] - r.pts[i][0]), lon: r.pts[i][1] + k * (r.pts[i + 1][1] - r.pts[i][1]), dir: (Math.atan2(x, y) * 180 / Math.PI + 360) % 360 };
      }
      return best;
    };
    const near = scan(r.along - 60, r.along + 600);
    if (near && near.off < 40) return near;
    const all = scan(-1, Infinity);
    return near && near.off <= all.off + 30 ? near : all;
  }
  const words = m => {
    if (m < 950) { const x = m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50; return `Za ${x} metrów`; }
    const h = Math.round(m / 500) / 2, w = Math.floor(h);
    if (h === 1) return 'Za kilometr'; if (h === 1.5) return 'Za półtora kilometra';
    if (h !== w) return `Za ${w} i pół kilometra`;
    return `Za ${w} ${w % 10 > 1 && w % 10 < 5 && !(w % 100 > 11 && w % 100 < 15) ? 'kilometry' : 'kilometrów'}`;
  };
  // f: {lat, lon, acc, v (m/s)}. Zwraca stan do pokazania, tekst do wypowiedzenia i czy przeliczyć trasę.
  function step(r, f) {
    const s = snap(r, f.lat, f.lon), limit = Math.max(40, 1.5 * f.acc); r.off = s.off;
    if (s.off > limit) r.bad += f.v > 2 ? 1 : 0; else { r.bad = 0; r.along = s.along; }
    let i = r.steps.findIndex(x => x.at > r.along + 5); if (i < 0) i = r.steps.length - 1;
    const n = r.steps[i], c = r.steps[Math.max(0, i - 1)], gap = Math.max(0, n.at - r.along), span = Math.max(1, n.at - c.at);
    const left = r.len - r.along, time = Math.max(0, r.time - n.t) + (i ? c.dur * Math.min(1, gap / span) : 0);
    const on = s.off <= limit, done = on && left < 30;
    let say = '';
    const near = Math.min(250, Math.max(45, f.v * 7 + 20)), far = Math.min(2000, Math.max(300, f.v * 35));
    if (done) say = n.now;
    else if (on && gap <= near && !(n.said & 2)) { n.said |= 3; if (n.type < 4 || n.type > 6) say = n.now; }
    else if (on && gap <= far && gap > near * 1.6 && !(n.said & 1)) { n.said |= 1; say = `${words(gap)}: ${n.soon}`; }
    const after = r.steps[i + 1];
    return { next: n, after: after && after.at - n.at < 300 ? after : null, gap, left, time, on, done, say, snap: on ? s : null, reroute: r.bad >= 4 };
  }
  const api = { decode, build, snap, step, words };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Nav = api;
})(typeof self === 'undefined' ? this : self);

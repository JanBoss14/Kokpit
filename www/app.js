{
const $ = id => document.getElementById(id), C = window.Core;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const get = (k, d) => { try { return JSON.parse(localStorage.getItem('kokpit.' + k)) ?? d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem('kokpit.' + k, JSON.stringify(v)); } catch {} };
const cap = window.Capacitor, native = !!cap?.isNativePlatform?.(), droid = native && cap.getPlatform() === 'android';
const BG = native ? cap.registerPlugin('BackgroundGeolocation') : null, Awake = native ? cap.registerPlugin('KeepAwake') : null;
const Car = droid ? cap.registerPlugin('Car') : null; // android/.../CarPlugin.java
const demo = !native && (window.self !== window.top || location.hash === '#demo');
const cfg = Object.assign({ r: 60, look: 'auto', rail: 'left', limit: 0, places: [{ n: 'Dom', a: '' }, { n: 'Praca', a: '' }] }, get('cfg', {}));
const keep = () => set('cfg', cfg);
const num = (x, d = 0) => x.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d });
const km = m => num(m / 1000, m < 99950 ? 1 : 0), hm = ms => { const m = Math.floor(ms / 60000); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const put = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };

// Widoki i podział ekranu
function go(v) {
  document.body.dataset.view = v; if (v === 'speed' || v === 'home') draw();
  document.querySelectorAll('#rail button').forEach(b => b.setAttribute('aria-current', b.dataset.go === v));
  $('vApps').hidden = v !== 'apps'; $('form').hidden = v !== 'set';
}
$('rail').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.go); };
function ratio(r) { cfg.r = Math.round(Math.min(75, Math.max(30, r))); for (const [k, n] of [['--a', cfg.r], ['--b', 100 - cfg.r], ['--c', 130 - cfg.r]]) $('stage').style.setProperty(k, n + 'fr'); $('split').setAttribute('aria-valuenow', cfg.r); }
$('split').onpointerdown = e => {
  $('split').setPointerCapture(e.pointerId);
  const b = $('stage').getBoundingClientRect(), tall = innerHeight >= innerWidth;
  $('split').onpointermove = m => ratio(tall ? (m.clientY - b.top) / b.height * 130 : (m.clientX - b.left) / b.width * 100);
  $('split').onpointerup = $('split').onpointercancel = () => { $('split').onpointermove = null; keep(); };
};
$('split').onkeydown = e => { const d = { ArrowLeft: -5, ArrowUp: -5, ArrowRight: 5, ArrowDown: 5 }[e.key]; if (d) { ratio(cfg.r + d); keep(); e.preventDefault(); } };

// Prędkościomierz
const TOP = 200, P = (v, r) => { const a = (210 - v / TOP * 240) * Math.PI / 180; return [150 + r * Math.cos(a), 142 - r * Math.sin(a)]; };
const arc = (v, r) => `M${P(0, r)}A${r} ${r} 0 ${v / TOP * 240 > 180 ? 1 : 0} 1 ${P(v, r)}`;
$('arc0').setAttribute('d', arc(TOP, 118));
$('ticks').innerHTML = [0, 40, 80, 120, 160, 200].map(v => { const [x, y] = P(v, 94); return `<text x="${x}" y="${y + 6}" font-size="16" style="fill:var(--mute)">${v}</text>`; }).join('');

let trip = get('trip', null), total = get('total', 0), lastFix = 0, err = '', saved = 0, over = false, clock = 0;
const now = () => demo ? clock : Date.now();
if (demo || !trip?.last || Date.now() - trip.last.t > 4 * 3600000) trip = C.newTrip(Date.now());
function draw() {
  const live = lastFix && now() - lastFix < 8000, v = live ? Math.round(trip.v * 3.6) : 0;
  put('v', live ? String(v) : '–'); put('pillV', live ? String(v) : '–');
  $('arc').setAttribute('d', v ? arc(Math.min(v, TOP), 118) : '');
  put('gps', live ? 'GPS działa' : err || 'Szukam GPS'); put('vu', live ? 'km/h' : err && err !== 'Szukam GPS' ? 'Brak GPS' : 'Szukam GPS');
  $('facts').innerHTML = [['Dystans', km(trip.m), 'km'], ['Jazda', hm(trip.mv), 'h'], ['Średnia', num(C.avg(trip)), ''], ['Maks.', num(trip.max), '']].map(([a, b, c]) => `<div><dt>${a}</dt><dd>${b}${c && ` <small>${c}</small>`}</dd></div>`).join('');
  put('tot', `Łącznie z aplikacją: ${km(total)} km${trip.est > 100 ? `. Bez sygnału GPS: ok. ${km(trip.est)} km` : ''}`);
  const o = cfg.limit > 0 && v > cfg.limit; $('speed').classList.toggle('over', o); if (o && !over) beep(); over = o;
}
let ac;
function beep() {
  try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
    for (const i of [0, .25]) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i; o.frequency.value = 880; g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .18); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .2); } } catch {}
}
let armed = 0;
$('reset').onclick = () => {
  if (Date.now() - armed > 4000) { armed = Date.now(); put('reset', 'Na pewno?'); setTimeout(() => put('reset', 'Wyzeruj trasę'), 4000); return; }
  armed = 0; put('reset', 'Wyzeruj trasę'); const l = trip.last, d = trip.dir, v = trip.v; trip = Object.assign(C.newTrip(now()), { last: l, dir: d, v }); path.length = 0; store(); draw();
};
function store() { if (demo) return; saved = Date.now(); set('trip', trip); set('total', total); }

// Pozycja
const path = [];
function fix(f) {
  err = ''; const m = trip.m;
  if (C.addFix(trip, f)) {
    lastFix = now(); total += trip.m - m;
    const p = path[path.length - 1]; if (!p || C.dist(p, f) > 15) { path.push(f); if (path.length > 4000) path.splice(0, 1000); }
    moveMap();
  }
  if (Date.now() - saved > 10000) store();
  draw();
}
const fail = m => { err = m; draw(); };
async function gps() {
  if (native) {
    Awake.keepAwake().catch(() => {});
    try { await BG.addWatcher({ backgroundTitle: 'Kokpit mierzy trasę', backgroundMessage: 'Zamknij aplikację, żeby wyłączyć GPS.', requestPermissions: true, stale: false, distanceFilter: 0 },
      (p, e) => e ? fail(e.code === 'NOT_AUTHORIZED' ? 'Brak zgody na lokalizację' : 'Błąd GPS') : p && fix({ lat: p.latitude, lon: p.longitude, acc: p.accuracy, speed: p.speed, dir: p.bearing, t: p.time })); } catch { fail('Błąd GPS'); }
    return;
  }
  if (!navigator.geolocation || !window.isSecureContext) return fail('GPS wymaga https');
  navigator.geolocation.watchPosition(p => fix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, speed: p.coords.speed, dir: Number.isFinite(p.coords.heading) ? p.coords.heading : null, t: p.timestamp }),
    e => fail(e.code === 1 ? 'Brak zgody na lokalizację' : 'Szukam GPS'), { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  wake();
}
async function wake() { try { await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.hidden) store(); else if (!native && !demo) wake(); });
window.addEventListener('pagehide', store);

// Mapa: ulice z OpenFreeMap, a bez internetu sam ślad trasy
let gl = null, mark = null, follow = true, styleNow = '', Lib = null;
const style = () => `https://tiles.openfreemap.org/styles/${document.body.classList.contains('day') ? 'liberty' : 'dark'}`;
const arrow = () => { const d = document.createElement('div'); d.innerHTML = '<svg class="arrow" viewBox="0 0 24 24"><path d="M12 2l8 19-8-4.500L4 21z"/></svg>'; return d; };
let loading = false, retry = 0, mapErr = '';
const glOk = (() => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } })();
if (!glOk) mapErr = 'Ta przeglądarka nie pokaże mapy ulic (brak WebGL2)';
async function mapOn() {
  if (demo || gl || loading || !glOk || !navigator.onLine || Date.now() < retry) return;
  loading = true;
  try {
    Lib = await import('./lib/maplibre-gl.js'); Lib.setWorkerUrl(new URL('lib/maplibre-gl-worker.js', location.href).href);
    const m = new Lib.Map({ container: 'gl', style: styleNow = style(), ...(trip.last ? { center: [trip.last.lon, trip.last.lat], zoom: 16, pitch: 50, bearing: trip.dir } : { center: [19.2, 52.1], zoom: 5.3 }), attributionControl: { compact: true } });
    $('gl').style.visibility = 'hidden';
    const stop = setTimeout(() => { if (gl) return; m.remove(); loading = false; retry = Date.now() + 10000; mapErr = 'Mapa nie odpowiada, próbuję ponownie'; }, 25000);
    m.once('style.load', () => { clearTimeout(stop); mapErr = ''; gl = m; $('gl').style.visibility = ''; trailLayer(); moveMap(); });
    m.on('style.load', () => { tint(m); trailLayer(); });
    m.on('dragstart', () => { follow = false; $('center').hidden = false; });
    m.on('error', () => {});
  } catch { loading = false; retry = Date.now() + 10000; mapErr = 'Nie udało się wczytać mapy, próbuję ponownie'; }
}
const line = () => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: path.map(p => [p.lon, p.lat]) } });
// Polskie nazwy, a w nocy drogi i podpisy na tyle jasne, żeby było je widać w aucie
function tint(m) {
  const night = styleNow.endsWith('/dark');
  const road = { highway_path: '#33393c', highway_minor: '#4a5256', highway_major_casing: '#23282a', highway_major_inner: '#7b868b', highway_major_subtle: '#5d676b', highway_motorway_casing: '#23282a', highway_motorway_inner: '#a3afb4', highway_motorway_subtle: '#7b868b', water: '#16303d', waterway: '#16303d', building: '#1d2224' };
  for (const l of m.getStyle().layers) {
    if (l.type === 'symbol' && JSON.stringify(l.layout?.['text-field'] ?? '').includes('name_en')) m.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name'], ['get', 'name_en']]);
    if (!night) continue;
    if (road[l.id]) m.setPaintProperty(l.id, l.type === 'fill' ? 'fill-color' : 'line-color', road[l.id]);
    if (l.type === 'symbol' && l.layout?.['text-field']) { m.setPaintProperty(l.id, 'text-color', '#dfe4e5'); m.setPaintProperty(l.id, 'text-halo-color', '#0c0e0f'); m.setPaintProperty(l.id, 'text-halo-width', 1.5); if (l.id.startsWith('highway_name')) m.setLayoutProperty(l.id, 'text-size', 14); }
  }
}
function trailLayer() {
  if (!gl || gl.getSource('trail')) return;
  gl.addSource('trail', { type: 'geojson', data: line() });
  gl.addLayer({ id: 'trail', type: 'line', source: 'trail', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff4b2b', 'line-width': 6, 'line-opacity': .75 } });
}
function moveMap() {
  if (!gl) { mapOn(); return trail(); }
  const l = trip.last; if (!l) return;
  const at = [l.lon, l.lat], h = $('map').clientHeight;
  if (!mark) { mark = new Lib.Marker({ element: arrow(), rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(at).addTo(gl); if (follow) gl.jumpTo({ center: at, zoom: 15 }); }
  mark.setLngLat(at).setRotation(trip.dir); gl.getSource('trail')?.setData(line());
  if (follow) gl.easeTo({ center: at, bearing: trip.dir, pitch: 50, zoom: trip.v > 25 ? 14.6 : trip.v > 14 ? 15.6 : 16.6, offset: [0, h * .22], duration: 1000, easing: x => x });
}
$('center').onclick = () => { follow = true; $('center').hidden = true; moveMap(); };
function trail() {
  if (gl) return;
  const c = $('trail'), W = c.clientWidth, H = c.clientHeight; if (!W || !H) return;
  const k = devicePixelRatio || 1; if (c.width !== Math.round(W * k)) c.width = Math.round(W * k); if (c.height !== Math.round(H * k)) c.height = Math.round(H * k);
  const x = c.getContext('2d'), css = getComputedStyle(document.body), g = css.getPropertyValue('--grid'), hot = css.getPropertyValue('--hot');
  x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H);
  const l = trip.last, s = trip.v > 20 ? .22 : .4, cx = W / 2, cy = H * .62; if (!l) return;
  const my = 111194.93, mx = my * Math.cos(l.lat * Math.PI / 180);
  x.save(); x.translate(cx, cy); x.rotate(-trip.dir * Math.PI / 180);
  const R = Math.hypot(W, H), q = 100 * s, ox = -((l.lon * mx) % 100) * s, oy = ((l.lat * my) % 100) * s;
  x.strokeStyle = g; x.lineWidth = 1; x.beginPath();
  for (let i = -Math.ceil(R / q); i * q < R; i++) { x.moveTo(ox + i * q, -R); x.lineTo(ox + i * q, R); x.moveTo(-R, oy + i * q); x.lineTo(R, oy + i * q); } x.stroke();
  x.strokeStyle = hot; x.lineWidth = 9; x.lineJoin = x.lineCap = 'round'; x.beginPath();
  for (const p of path) x.lineTo((p.lon - l.lon) * mx * s, -(p.lat - l.lat) * my * s); x.lineTo(0, 0); x.stroke(); x.restore();
  x.save(); x.translate(cx, cy); x.beginPath(); x.moveTo(0, -26); x.lineTo(20, 22); x.lineTo(0, 11); x.lineTo(-20, 22); x.closePath(); x.fillStyle = '#fff'; x.strokeStyle = hot; x.lineWidth = 5; x.lineJoin = 'round'; x.stroke(); x.fill(); x.restore();
}
const ro = new ResizeObserver(() => { gl?.resize(); trail(); }); ro.observe($('map'));
function note() { const gone = !lastFix || Date.now() - lastFix > 8000, t = demo ? 'Ślad trasy' : [!gl && (mapErr && (navigator.onLine || !glOk) ? mapErr : navigator.onLine ? 'Wczytuję mapę' : 'Bez internetu: sam ślad trasy'), gone && (err || 'Szukam GPS')].filter(Boolean).join('. ');
  if (!gl) mapOn(); $('note').hidden = !t; put('note', t); }

// Dzień i noc
function look() {
  const l = trip.last, day = cfg.look === 'day' || cfg.look === 'auto' && (l ? C.sun(l.lat, l.lon, Date.now()) > -2 : matchMedia('(prefers-color-scheme: light)').matches);
  if (document.body.classList.contains('day') !== day) { document.body.classList.toggle('day', day); document.querySelector('[name=theme-color]').content = day ? '#cfd4d1' : '#0c0e0f'; trail(); }
  if (gl && styleNow !== style()) gl.setStyle(styleNow = style(), { diff: false });
  $('car').classList.toggle('right', cfg.rail === 'right');
}

// Inne aplikacje
const APPS = {
  maps: ['Mapy Google', 'https://www.google.com/maps', 'com.google.android.apps.maps', '#1f7a4d', 'map'],
  waze: ['Waze', 'https://waze.com/ul', 'com.waze', '#0b7fa6', 'go'],
  spotify: ['Spotify', 'https://open.spotify.com', 'com.spotify.music', '#23262a', 'music'],
  ytm: ['YouTube Music', 'https://music.youtube.com', 'com.google.android.apps.youtube.music', '#b3261e', 'play'],
  tel: ['Telefon', 'tel:', '', '#3c5bd6', 'tel']
};
$('apps').innerHTML = Object.entries(APPS).map(([k, a]) => `<a data-app="${k}" target="_blank" rel="noopener"><span style="background:${a[3]}"><svg class="i"><use href="#i-${a[4]}"/></svg></span>${a[0]}</a>`).join('');
document.querySelectorAll('[data-app]').forEach(a => { a.href = APPS[a.dataset.app][1]; });
document.addEventListener('click', e => {
  const a = e.target.closest('a[target]'); if (!a || !Car) return;
  e.preventDefault(); const nav = a.id === 'gm' || a.id === 'wz', p = nav ? APPS[a.id === 'gm' ? 'maps' : 'waze'][2] : APPS[a.dataset.app][2];
  Car.open({ url: a.href, pkg: p, launch: !nav && !!p }).catch(() => {});
});
$('where').onclick = () => {
  $('chips').innerHTML = cfg.places.map((p, i) => p.a.trim() ? `<button data-i="${i}">${esc(p.n)}</button>` : '').join('') || '<p class="mute">Dom i pracę zapiszesz w ustawieniach.</p>';
  $('q').value = ''; aim(); $('dest').showModal(); $('q').blur();
};
function aim() {
  const q = $('q').value.trim(), e = encodeURIComponent(q);
  $('gm').href = q ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${e}` : APPS.maps[1];
  $('wz').href = q ? `https://waze.com/ul?navigate=yes&q=${e}` : APPS.waze[1];
}
$('q').oninput = aim; $('chips').onclick = e => { const b = e.target.closest('button'); if (b) { $('q').value = cfg.places[b.dataset.i].a; aim(); } };
$('qx').onclick = () => $('dest').close();

// Muzyka: na Androidzie dowolny odtwarzacz, poza tym pliki z tabletu
const au = new Audio(); let list = [], at = 0, ses = null, fake = demo ? { on: true, i: 0 } : null;
const FAKE = [['Nocna obwodnica', 'Przykładowy wykonawca'], ['Zielona fala', 'Przykładowy wykonawca'], ['Ostatni zjazd', 'Przykładowy wykonawca']];
function tune() {
  const s = list.length ? { t: list[at].name.replace(/\.[^.]+$/, ''), a: `Plik ${at + 1} z ${list.length}`, on: !au.paused } : ses?.title ? { t: ses.title, a: [ses.artist, ses.app].filter(Boolean).join(', '), on: ses.playing, art: ses.art }
    : fake ? { t: FAKE[fake.i][0], a: FAKE[fake.i][1], on: fake.on } : { t: 'Nic nie gra', a: droid ? (ses?.access ? 'Włącz muzykę w dowolnej aplikacji' : 'Zezwól na odczyt odtwarzacza') : 'Wybierz pliki albo otwórz Spotify', on: false, none: true };
  put('song', s.t); put('by', s.a); $('pp').setAttribute('href', s.on ? '#i-pause' : '#i-play');
  $('music').classList.toggle('on', !s.none); $('keys').hidden = !!s.none && !droid;
  const bg = s.art ? `url(${s.art})` : ''; if ($('art').dataset.a !== bg) { $('art').dataset.a = bg; $('art').style.backgroundImage = bg; $('art').firstElementChild.style.visibility = bg ? 'hidden' : ''; }
  $('link').hidden = !droid || !!ses?.access;
}
function play(i) { at = (i + list.length) % list.length; URL.revokeObjectURL(au.src); au.src = URL.createObjectURL(list[at]); au.play().catch(() => {}); tune(); }
au.onended = () => play(at + 1); au.onplay = au.onpause = tune;
$('files').onclick = () => $('pick').click();
$('pick').onchange = e => { const f = [...e.target.files]; if (f.length) { list = f.sort((a, b) => a.name.localeCompare(b.name, 'pl', { numeric: true })); play(0); } };
$('keys').onclick = e => {
  const k = e.target.closest('button')?.dataset.k; if (!k) return;
  if (list.length) k === 'toggle' ? (au.paused ? au.play() : au.pause()) : play(at + (k === 'next' ? 1 : -1));
  else if (Car) { Car.key({ key: k }).catch(() => {}); setTimeout(poll, 400); }
  else if (fake) { k === 'toggle' ? fake.on = !fake.on : fake.i = (fake.i + (k === 'next' ? 1 : 2)) % 3; tune(); }
};
$('link').onclick = () => Car.allow().catch(() => {});
async function poll() { if (!Car || document.hidden) return; try { const s = await Car.media({ known: ses?.id || '' }); if (s.id && s.id === ses?.id && !s.art) s.art = ses.art; ses = s; tune(); } catch {} }

// Ustawienia
function form() {
  document.querySelectorAll('.seg').forEach(s => s.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', cfg[s.dataset.set] === b.dataset.v)));
  put('lim', cfg.limit ? `powyżej ${cfg.limit} km/h` : 'wyłączone');
}
document.querySelectorAll('.seg').forEach(s => s.onclick = e => { const b = e.target.closest('button'); if (b) { cfg[s.dataset.set] = b.dataset.v; keep(); form(); look(); } });
const lim = d => { cfg.limit = cfg.limit ? cfg.limit + d : d > 0 ? 50 : 0; if (cfg.limit < 30 || cfg.limit > 200) cfg.limit = d < 0 ? 0 : 200; keep(); form(); draw(); };
$('lm').onclick = () => lim(-10); $('lp').onclick = () => lim(10);
$('places').innerHTML = [0, 1, 2, 3].map(i => `<div class="place"><input id="pn${i}" data-i="${i}" data-f="n" placeholder="Nazwa" aria-label="Nazwa miejsca ${i + 1}" maxlength="20"><input id="pa${i}" data-i="${i}" data-f="a" placeholder="Adres" aria-label="Adres miejsca ${i + 1}" autocomplete="off"></div>`).join('');
for (let i = 0; i < 4; i++) { cfg.places[i] ??= { n: '', a: '' }; $('pn' + i).value = cfg.places[i].n; $('pa' + i).value = cfg.places[i].a; }
$('places').oninput = e => { cfg.places[e.target.dataset.i][e.target.dataset.f] = e.target.value; keep(); };

// Demo: zmyślona jazda przez tę samą logikę co GPS
function fakeDrive() {
  $('demo').hidden = false; let la = 54.4, lo = 18.5, dir = 20, v = 0, k = 0; clock = Date.now() - 42 * 60000;
  const step = () => {
    k++; clock += 1000; const goal = k % 400 > 380 ? 0 : k < 500 ? 14 : 24 + 5 * Math.sin(k / 70);
    v += Math.max(-2.2, Math.min(1.4, goal - v)); if (v < .3) v = 0;
    dir = (dir + (v ? 1.7 * Math.sin(k / 37) + .9 * Math.sin(k / 11) : 0) + 360) % 360;
    la += v * Math.cos(dir * Math.PI / 180) / 111194.93; lo += v * Math.sin(dir * Math.PI / 180) / 111194.93 / Math.cos(la * Math.PI / 180);
    return { lat: la, lon: lo, acc: 6, speed: v, dir, t: clock };
  };
  while (k < 2520) { const f = step(); C.addFix(trip, f); if (k % 2 === 0) path.push(f); }
  total = trip.m + 1284e3; fix(step()); setInterval(() => fix(step()), 1000);
}
const tick = () => { put('clock', new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })); if (!demo) draw(); note(); };
ratio(cfg.r); go('home'); form(); tune(); tick(); setInterval(tick, 1000);
demo ? fakeDrive() : gps(); look(); setInterval(look, 30000); moveMap();
let first = !trip.last; const once = setInterval(() => { if (trip.last) { if (first) look(); clearInterval(once); } }, 1000);
if (Car) { poll(); setInterval(poll, 2000); }
if (!native && !demo && 'serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
}

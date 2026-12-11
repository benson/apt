import * as pc from './vendor/playcanvas.mjs';

const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=40.6782&longitude=-73.9442' +
  '&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m&daily=sunrise,sunset' +
  '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FNew_York&forecast_days=1';

const FALLBACK_SPOTIFY = {
  recent: [
    { name: 'Rated R', artist: 'Queens of the Stone Age', url: 'https://open.spotify.com/album/05tJhGl52X4zGe0ySlcBk6' },
    { name: 'Nuclear Winter: BurrBerry Blizzard', artist: 'Dj Smokey, Shaq France', url: 'https://open.spotify.com/album/6lc1KYiIl6f1SqvRqSJyn1' },
    { name: 'Division Of Mind', artist: 'Division Of Mind', url: 'https://open.spotify.com/album/05AHNFTHpEsWL6Vk9tHVWc' },
    { name: 'Spring Promo 2023', artist: 'Big Boy', url: 'https://open.spotify.com/album/2LKGwURhyFfTyva25KDTxs' },
    { name: 'Love Songs EP', artist: 'Big Boy', url: 'https://open.spotify.com/album/2aGARenFpyOvB3NbTr8VIb' },
  ],
  onRepeat: [
    { name: 'Nuclear Winter: BurrBerry Blizzard', artist: 'Dj Smokey, Shaq France', url: 'https://open.spotify.com/album/6lc1KYiIl6f1SqvRqSJyn1' },
    { name: 'Watch Me Bleed', artist: 'Missing Link, Eyes Of The Lord', url: 'https://open.spotify.com/album/7IDAqL8ryhHr41J1SedRr7' },
    { name: 'H2O (30th Anniversary)', artist: 'H2O', url: 'https://open.spotify.com/album/1thVP57X1MelVFS0kJl1ly' },
    { name: 'Portraits', artist: 'For Today', url: 'https://open.spotify.com/album/6acKJsfBzgZS0Iv6rQkLnC' },
    { name: 'Translating the Name', artist: 'Saosin', url: 'https://open.spotify.com/album/3Lfxp4dgtCBJN74rmo7tiE' },
  ],
};

const FALLBACK_LEAGUE = {
  ddragonVersion: '16.23.1',
  recent: [
    { gameId: '1', startedAt: Date.now() - 2 * 3600e3, champion: 'Caitlyn', win: false, kills: 9, deaths: 14, assists: 21, damage: 41758, minutes: 17, queue: 'aram mayhem' },
    { gameId: '2', startedAt: Date.now() - 3 * 3600e3, champion: 'Nunu', win: false, kills: 16, deaths: 16, assists: 37, damage: 68110, minutes: 23, queue: 'aram mayhem' },
    { gameId: '3', startedAt: Date.now() - 17 * 3600e3, champion: 'Tristana', win: true, kills: 8, deaths: 12, assists: 32, damage: 47926, minutes: 17, queue: 'aram mayhem' },
    { gameId: '4', startedAt: Date.now() - 18 * 3600e3, champion: 'Karma', win: true, kills: 6, deaths: 8, assists: 56, damage: 43736, minutes: 20, queue: 'aram mayhem' },
    { gameId: '5', startedAt: Date.now() - 19 * 3600e3, champion: 'Caitlyn', win: true, kills: 6, deaths: 6, assists: 26, damage: 35612, minutes: 16, queue: 'aram mayhem' },
  ],
};

const NYC_CLOCK_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function getNycTimeDetailed() {
  const now = new Date();
  const parts = NYC_CLOCK_FMT.formatToParts(now);
  let h = 12, m = 0, s = 0;
  for (const p of parts) {
    if (p.type === 'hour') h = parseInt(p.value, 10) % 24;
    else if (p.type === 'minute') m = parseInt(p.value, 10) || 0;
    else if (p.type === 'second') s = parseInt(p.value, 10) || 0;
  }
  const ms = now.getMilliseconds();
  return { h, m, s, ms, minutesOfDay: h * 60 + m };
}

function mulMat3(M, x, y, z) {
  return new pc.Vec3(
    M[0][0] * x + M[0][1] * y + M[0][2] * z,
    M[1][0] * x + M[1][1] * y + M[1][2] * z,
    M[2][0] * x + M[2][1] * y + M[2][2] * z
  );
}

async function fetchJsonWithFallback(urls, fallback) {
  for (const u of urls) {
    try {
      const r = await fetch(u, { cache: 'no-store' });
      if (r.ok) return await r.json();
    } catch { /* try next */ }
  }
  return fallback;
}

// =============================================================================
// 1. LIVE ANIMATED bensonperry.com (with exact window.js Brooklyn ASCII Skyline)
// =============================================================================
function createBensonSiteRenderer() {
  const W = 78;
  const H = 17;
  const C = {
    ink: '#605040',
    mid: '#807060',
    soft: '#a09282',
    faint: '#c9bfb3',
    frame: '#8a7a6a',
    warm: '#c28a3e',
    water: '#6f8795',
  };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const A = hex(a);
    const B = hex(b);
    return (
      '#' +
      A.map((v, i) => Math.round(v + (B[i] - v) * clamp(t, 0, 1)).toString(16).padStart(2, '0')).join('')
    );
  };

  function hash3(x, y, z) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function noise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const h = (a, b, c) => hash3(xi + a, yi + b, zi + c);
    return lerp(
      lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v),
      lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v),
      w
    );
  }
  function fbm(x, y, z, oct = 3) {
    let s = 0, a = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * noise3(x * f, y * f, z * f);
      n += a;
      a *= 0.5;
      f *= 2;
    }
    return s / n;
  }

  const ch = new Array(W * H).fill(' ');
  const co = new Array(W * H).fill('');
  const clearG = () => { ch.fill(' '); co.fill(''); };
  const setG = (x, y, c, col = '') => {
    const xi = Math.round(x), yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
    ch[yi * W + xi] = c;
    co[yi * W + xi] = col;
  };
  const textG = (x, y, s, col) => {
    for (let i = 0; i < s.length; i++) if (s[i] !== ' ') setG(x + i, y, s[i], col);
  };
  const hline = (x0, x1, y, c, col) => { for (let x = x0; x <= x1; x++) setG(x, y, c, col); };
  const vline = (x, y0, y1, c, col) => { for (let y = y0; y <= y1; y++) setG(x, y, c, col); };
  const boxG = (x0, y0, x1, y1, hc, vc, cc, col) => {
    hline(x0, x1, y0, hc, col); hline(x0, x1, y1, hc, col);
    vline(x0, y0, y1, vc, col); vline(x1, y0, y1, vc, col);
    setG(x0, y0, cc, col); setG(x1, y0, cc, col); setG(x0, y1, cc, col); setG(x1, y1, cc, col);
  };
  const plotY = (x, y, col) => {
    const r = Math.floor(y), f = y - r;
    if (f < 0.2) setG(x, r - 1, '_', col);
    else if (f < 0.65) setG(x, r, '-', col);
    else setG(x, r, '_', col);
  };

  const target = { night: 0, dusk: 0, cloud: 0.3, rain: 0, snow: 0, fog: 0, storm: 0, wind: 6, m: 780 };
  const cur = { ...target };
  let sun = { sr: 415, ss: 1005 };
  let caption = 'brooklyn · loading sky…';
  let liveTemp = null;
  let weatherLabel = 'clear';
  let weatherReady = false;
  let presenceInfo = null;

  const WMO = {
    0: ['clear'], 1: ['mostly clear'], 2: ['partly cloudy'], 3: ['overcast'],
    45: ['fog', 0, 0, 0, 1], 48: ['freezing fog', 0, 0, 0, 1],
    51: ['light drizzle', 0.2], 53: ['drizzle', 0.3], 55: ['heavy drizzle', 0.4],
    61: ['light rain', 0.45], 63: ['rain', 0.7], 65: ['heavy rain', 1],
    71: ['light snow', 0, 0.35], 73: ['snow', 0, 0.65], 75: ['heavy snow', 0, 1],
    80: ['showers', 0.55], 81: ['showers', 0.75], 82: ['downpour', 1],
    85: ['snow showers', 0, 0.55], 95: ['thunderstorm', 0.85, 0, 1],
  };

  function setLight(m) {
    const { sr, ss } = sun;
    target.night = 1 - clamp((m - sr + 30) / 60, 0, 1) * clamp((ss + 30 - m) / 60, 0, 1);
    target.dusk = Math.max(0, 1 - Math.abs(m - sr) / 45, 1 - Math.abs(m - ss) / 45);
    target.m = m;
  }

  async function fetchWeather() {
    try {
      const r = await fetch(WEATHER_URL, { cache: 'no-store' });
      const d = await r.json();
      const c = d.current;
      const hm = (s) => +s.slice(11, 13) * 60 + +s.slice(14, 16);
      sun = { sr: hm(d.daily.sunrise[0]), ss: hm(d.daily.sunset[0]) };
      const [label = 'clear', rain = 0, snow = 0, storm = 0, fog = 0] = WMO[c.weather_code] || [];
      Object.assign(target, {
        rain, snow, storm, fog,
        wind: c.wind_speed_10m || 6,
        cloud: Math.max((c.cloud_cover || 20) / 100, rain || snow || fog ? 0.8 : 0),
      });
      liveTemp = Math.round(c.temperature_2m);
      weatherLabel = label;
      caption = `brooklyn · ${liveTemp}° · ${label}`;
      weatherReady = true;
    } catch {
      caption = 'brooklyn · live sky';
    }
    setLight(getNycTimeDetailed().minutesOfDay);
    Object.assign(cur, target);
  }

  const back = [];
  for (let x = 2; x <= 75;) {
    const w = Math.floor(rnd(3, 7)), h = Math.floor(rnd(5, 10));
    for (let i = 0; i < w; i++) back[x++] = h;
  }
  const bld = [];
  for (let x = 1; x <= 76;) {
    const w = Math.floor(rnd(4, 9)), h = Math.floor(rnd(3, 10)), top = 14 - h;
    bld.push({
      x0: x, x1: x + w - 1, top,
      tower: w >= 6 && top >= 5 && Math.random() < 0.45 ? x + 1 + Math.floor(rnd(0, w - 5)) : 0,
    });
    x += w + Math.floor(rnd(1, 4));
  }
  const wins = [];
  for (const b of bld) {
    for (let y = b.top + 2; y <= 13; y += 2) {
      for (let x = b.x0 + 2; x < b.x1 - 1; x += 2) wins.push({ x, y, r: Math.random() });
    }
  }
  const stars = [...Array(36)].map(() => ({ x: Math.floor(rnd(2, 76)), y: Math.floor(rnd(2, 9)), p: rnd(0, 6), r: Math.random() }));
  const streaks = [...Array(48)].map((_, i) => ({ x: rnd(2, 95), y: rnd(0, 15), v: rnd(0.7, 1.1), r: i / 48 }));
  const flakes = [];
  [[0.07, '.'], [0.12, '+'], [0.2, '*']].forEach(([v, fc], l) => {
    for (let k = 0; k < [40, 22, 8][l]; k++) flakes.push({ l, v, ch: fc, x: rnd(0, W), y: rnd(-2, 15), ph: rnd(0, 6), r: Math.random() });
  });
  const pile = new Float32Array(W);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  const stip = (x, y, tone) => (tone > BAYER[(y & 3) * 4 + (x & 3)] ? (tone > 0.6 ? ':' : '.') : '');
  const moonPhase = () => (((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588) % 1 + 1) % 1;
  const moonChar = (p) => (p < 0.03 || p > 0.97 ? '' : p < 0.19 ? ')' : p < 0.31 ? 'D' : p < 0.69 ? 'O' : p < 0.81 ? 'C' : '(');
  let pigeons = null;
  let nextPigeons = 60;
  let tickT = 0;

  function stepSky() {
    tickT++;
    for (const k in cur) if (k !== 'm') cur[k] += (target[k] - cur[k]) * 0.02;
    clearG();
    const s = tickT / 18;
    const n = cur.night;
    const m = target.m;
    const dk = cur.dusk;
    const wet = Math.max(cur.rain, cur.snow * 0.6);
    const fogged = (col) => mix(col, '#f8f7f4', cur.fog * 0.6);
    const faint = C.faint, soft = C.soft, mid = fogged(C.mid);
    const skyInk = mix(mix(C.faint, '#b9b3bf', n), '#dcae7a', dk * 0.8);

    const th = 0.74 - cur.cloud * 0.42;
    const strata = clamp((cur.cloud - 0.5) * 2, 0, 1);
    for (let y = 2; y <= 12; y++) {
      for (let x = 2; x <= 75; x++) {
        const d = fbm(x * lerp(0.05, 0.025, strata) + s * (0.015 + cur.wind * 0.003), y * lerp(0.2, 0.45, strata), s * 0.01, 3) + (y - 2) * 0.012;
        const c = clamp((d - th) / 0.08, 0, 1);
        let tone = n * (0.28 - (y - 2) * 0.018) + wet * 0.1 + dk * (1 - n) * clamp((y - 6) / 6, 0, 1) * 0.22;
        tone = lerp(tone, n * 0.05 + wet * 0.14, c);
        const st = stip(x, y, tone);
        if (st) setG(x, y, st, skyInk);
        const e = d - th;
        if (e > 0 && e < 0.07 && hash3(x, y, 2) > n * 0.7) {
          setG(x, y, e < 0.035 ? '.' : strata > 0.5 ? '-' : '~', wet > 0.3 ? soft : faint);
        }
      }
    }
    if (n > 0.3) {
      for (const st of stars) {
        if (st.r < cur.cloud * 1.15) continue;
        const v = Math.sin(s * 2 + st.p * 7);
        setG(st.x, st.y, v > 0.85 ? '*' : v > 0 ? '+' : ' ', C.mid);
      }
    }
    const dayFrac = (m - sun.sr) / Math.max(1, sun.ss - sun.sr);
    if (n < 0.85 && cur.cloud < 0.85 && dayFrac > 0 && dayFrac < 1) {
      textG(Math.round(5 + dayFrac * 67) - 1, 7.5 - Math.sin(dayFrac * Math.PI) * 5, '-O-', mix(C.warm, '#d0703a', dk));
    }
    const mc = moonChar(moonPhase());
    if (n > 0.3 && mc && cur.cloud < 0.85) {
      const nf = (((m - sun.ss) % 1440) + 1440) % 1440 / Math.max(1, 1440 - (sun.ss - sun.sr));
      if (nf < 1) {
        const mx = Math.round(5 + nf * 67), my = Math.round(7.5 - Math.sin(nf * Math.PI) * 5);
        setG(mx - 1, my, ' '); setG(mx + 1, my, ' '); setG(mx, my, mc, C.ink);
      }
    }
    if (!pigeons && n < 0.45 && wet < 0.15 && --nextPigeons <= 0) {
      pigeons = {
        x: -6, y: rnd(3, 7),
        birds: [...Array(4)].map(() => [rnd(-6, 0), rnd(-1.1, 1.1), Math.floor(rnd(0, 4))]),
      };
    }
    if (pigeons) {
      pigeons.x += 0.38 + cur.wind * 0.01;
      for (const [dx, dy, ph] of pigeons.birds) {
        textG(Math.round(pigeons.x + dx) - 1, pigeons.y + dy + Math.sin(s * 2 + ph) * 0.3, ['\\v/', '-v-', '/v\\', '-v-'][(Math.floor(tickT / 2) + ph) & 3], C.ink);
      }
      if (pigeons.x > 86) { pigeons = null; nextPigeons = Math.floor(rnd(180, 420)); }
    }
    if (cur.fog < 0.6) {
      for (let x = 2; x <= 75; x++) {
        const top = 14 - back[x], col = fogged(faint);
        setG(x, top, '_', col);
        const pt = 14 - (back[x - 1] ?? back[x]);
        if (pt !== top) vline(x, Math.min(pt, top) + 1, Math.max(pt, top), '|', col);
        if (n > 0.2) for (let y = top + 1; y <= 14; y++) setG(x, y, stip(x, y, n * 0.35) || ' ', col);
      }
    }
    const hatch = mix(C.soft, C.mid, n);
    const fillTone = n * 0.88 * (1 - cur.fog * 0.5);
    for (const b of bld) {
      for (let y = b.top; y <= 14; y++) for (let x = b.x0; x <= b.x1; x++) setG(x, y, stip(x, y, fillTone) || ' ', fogged(hatch));
      hline(b.x0, b.x1, b.top, '_', mid);
      vline(b.x0, b.top + 1, 14, '|', mid);
      vline(b.x1, b.top + 1, 14, '|', mid);
      if (b.tower) {
        [' /\\ ', '|  |', '|__|', '/||\\'].forEach((row, i) => {
          for (let k = 0; k < 4; k++) if (i || row[k] !== ' ') setG(b.tower + k, b.top - 3 + i, row[k], mid);
        });
      }
    }
    if (Math.random() < 0.10) wins[Math.floor(Math.random() * wins.length)].r = Math.random();
    const litFrac = 0.07 + 0.42 * n + 0.12 * dk;
    for (const w of wins) {
      if (w.r < litFrac) setG(w.x, w.y, n > 0.4 ? '#' : '"', fogged(C.warm));
      else if (n < 0.5) setG(w.x, w.y, '.', fogged(faint));
    }
    const slant = clamp(0.18 + cur.wind / 35, 0.18, 0.9);
    const rainInk = mix('#9eabb3', '#7f8d96', n);
    for (const r of streaks) {
      r.y += r.v; r.x -= r.v * slant;
      if (r.y > 15) { r.y = rnd(-3, 0); r.x = rnd(2, 80 + 15 * slant); }
      if (r.r < cur.rain && r.x >= 2 && r.x <= 75 && r.y >= 2) setG(r.x, r.y, '/', rainInk);
    }
    for (const f of flakes) {
      f.x += (cur.wind / 40) * (0.5 + f.l * 0.5) + Math.sin(s * 1.5 + f.ph) * 0.05;
      f.y += f.v;
      const xi = Math.round(f.x);
      if (f.l > 0 && xi >= 2 && xi <= 75 && f.y >= 15 - pile[xi] - 0.5 && f.r < cur.snow) { pile[xi] += 0.1; f.y = 99; }
      if (f.y > 15 || f.x > W + 2) { f.y = rnd(-2, 0); f.x = rnd(-12, W); continue; }
      if (f.r >= cur.snow || f.x < 2 || f.x > 75 || f.y < 2) continue;
      setG(f.x, f.y, f.ch, [faint, soft, C.mid][f.l]);
    }
    for (let x = 2; x <= 75; x++) {
      if (pile[x] < 0.15 || x === 38 || x === 39) continue;
      plotY(x, 15 - pile[x], C.soft);
    }
    boxG(0, 0, W - 1, H - 1, '=', '|', '+', C.frame);
    boxG(1, 1, W - 2, H - 2, '-', '|', '+', C.frame);
    for (const x of [38, 39]) { vline(x, 2, H - 3, '|', C.frame); setG(x, 1, '+', C.frame); setG(x, H - 2, '+', C.frame); }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 432;
  const ctx = canvas.getContext('2d', { alpha: false });

  // Live bensonperry.com content (auto-fetched from `../` same-origin or fallback to exact current live snapshot)
  const siteData = {
    nav: [
      { label: 'email', url: 'mailto:benson.perry@gmail.com' },
      { label: 'linkedin', url: 'https://www.linkedin.com/in/bensonperry/' },
      { label: 'twitter', url: 'https://x.com/benson_perry' },
      { label: 'github', url: 'https://github.com/benson' },
      { label: 'resume', url: 'https://bensonperry.com/resume.pdf' },
      { label: '[.md]', url: 'https://bensonperry.com/resume.md' },
    ],
    groups: [
      {
        title: '',
        items: [
          { name: 'tomebound', url: 'https://tomebound.app/', desc: ' — manage a magic collection' },
        ],
      },
      {
        title: 'useful',
        items: [
          { name: 'recipeboy', url: 'https://bensonperry.com/recipeboy/', desc: ' — shared recipe box' },
          { name: 'concerts', url: 'https://bensonperry.com/concerts/', desc: ' — live show log' },
          { name: 'pack cracker', url: 'https://bensonperry.com/packcracker', desc: ' — mtg booster EV' },
          { name: 'pool builder', url: 'https://bensonperry.com/poolbuilder', desc: ' — sealed deck helper' },
          { name: 'trophy seat', url: 'https://bensonperry.com/trophy-seat/', desc: ' — 7-win draft replay' },
        ],
      },
      {
        title: 'fun',
        items: [
          { name: 'slime volleyball 2000', url: 'https://bensonperry.com/slime/', desc: '' },
          { name: '9albums', url: 'https://9albums.bensonperry.com/', desc: '' },
          { name: 'dork simulator', url: 'https://bensonperry.com/dorksim/', desc: '' },
          { name: 'draculas.win', url: 'https://draculas.win/', desc: '' },
          { name: 'lastlight', url: 'https://bensonperry.com/lastlight/', desc: '' },
          { name: 'racebench', url: 'https://bensonperry.com/racebench/', desc: '' },
        ],
      },
      {
        title: 'experiments',
        items: [
          { name: 'mare infinitus', url: 'https://bensonperry.com/mareinfinitus/', desc: '' },
          { name: 'glimmer', url: 'https://bensonperry.com/glimmer/', desc: '' },
          { name: 'birdlens', url: 'https://bensonperry.com/birdlens/', desc: '' },
          { name: 'squirrel watch', url: 'https://bensonperry.com/squirrels/', desc: '' },
          { name: 'vellum ui', url: 'https://bensonperry.com/vellum-ui/design-system/', desc: '' },
        ],
      },
    ],
    thoughts: [
      { title: 'why it\'s bad to "get good at politics"', url: 'https://bensonperry.com/thoughts/?post=why-its-bad-to-get-good-at-politics' },
      { title: 'the best way to work', url: 'https://bensonperry.com/thoughts/?post=the%20best%20way%20to%20work' },
      { title: "don't build bidoolies", url: 'https://bensonperry.com/thoughts/?post=dont-build-bidoolies' },
      { title: 'process', url: 'https://bensonperry.com/thoughts/?post=process' },
      { title: 'taste ?', url: 'https://bensonperry.com/thoughts/?post=taste' },
    ],
    recentListens: FALLBACK_SPOTIFY.recent.map((r) => ({ title: `${r.name} — ${r.artist}`, url: r.url, imgSrc: r.art || null })),
    fetchedLive: false,
  };

  const siteArtImgs = new Map();
  const siteOembedReq = new Set();
  function loadSiteArtSafe(src, key, isHd = false) {
    if (!src || !key) return;
    const im = new Image();
    if (!src.startsWith('data:')) im.crossOrigin = 'anonymous';
    im.onload = () => {
      const cur = siteArtImgs.get(key);
      if (!cur || isHd || im.naturalWidth > cur.naturalWidth) {
        siteArtImgs.set(key, im);
      }
    };
    im.src = src;
  }
  function preloadSiteListensArt(list) {
    for (const item of list || []) {
      const key = item.url || item.imgSrc || item.title;
      if (!key) continue;
      if (item.imgSrc && !siteArtImgs.has(key)) {
        const resolved = item.imgSrc.startsWith('http') || item.imgSrc.startsWith('data:')
          ? item.imgSrc
          : resolveSiteUrl(item.imgSrc);
        loadSiteArtSafe(resolved, key, false);
      }
      if (item.url && item.url.includes('open.spotify.com/') && !siteOembedReq.has(item.url)) {
        siteOembedReq.add(item.url);
        fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(item.url)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && data.thumbnail_url) loadSiteArtSafe(data.thumbnail_url, key, true);
          })
          .catch(() => {});
      }
    }
  }
  preloadSiteListensArt(siteData.recentListens);

  function resolveSiteUrl(href) {
    if (!href) return 'https://bensonperry.com/';
    if (href.includes('/cdn-cgi/l/email-protection')) return 'mailto:benson.perry@gmail.com';
    if (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:')) return href;
    return 'https://bensonperry.com' + (href.startsWith('/') ? href : '/' + href);
  }

  async function fetchLiveSite() {
    for (const url of ['../', 'https://bensonperry.com/']) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) continue;
        const html = await res.text();
        if (!html || !html.includes('<header>') || !html.includes('projects')) continue;
        const doc = new DOMParser().parseFromString(html, 'text/html');
        // Parse header nav links
        const navLinks = [];
        for (const a of doc.querySelectorAll('header nav a')) {
          const label = a.textContent.trim();
          const href = a.getAttribute('href');
          if (label && href) navLinks.push({ label, url: resolveSiteUrl(href) });
        }
        if (navLinks.length >= 3) siteData.nav = navLinks;

        // Parse project groups cleanly
        const parsedGroups = [];
        for (const grp of doc.querySelectorAll('section.projects .project-group')) {
          const h3 = grp.querySelector('h3');
          const title = h3 ? h3.textContent.trim() : '';
          const items = [];
          for (const li of grp.querySelectorAll('li')) {
            const a = li.querySelector('.project-name a') || li.querySelector('a');
            if (!a) continue;
            const name = a.textContent.trim();
            const descEl = li.querySelector('.desc');
            const desc = descEl ? ' ' + descEl.textContent.trim() : '';
            items.push({ name, url: resolveSiteUrl(a.getAttribute('href')), desc });
          }
          if (items.length) parsedGroups.push({ title, items });
        }
        if (parsedGroups.length >= 2) siteData.groups = parsedGroups;

        // Parse thoughts
        const parsedThoughts = [];
        for (const a of doc.querySelectorAll('section.thoughts a, .thoughts a')) {
          const t = a.textContent.trim();
          const href = a.getAttribute('href');
          if (t && href) parsedThoughts.push({ title: t, url: resolveSiteUrl(href) });
        }
        if (parsedThoughts.length >= 2) siteData.thoughts = parsedThoughts;

        // Parse recent listens album links & real Spotify album cover art!
        const listens = [];
        for (const a of doc.querySelectorAll('#spotify-recent a.album-wrap, #spotify-recent a, section.spotify a')) {
          const href = a.getAttribute('href');
          const img = a.querySelector('img');
          const title = (a.getAttribute('title') || (img && img.getAttribute('alt')) || a.textContent || '').trim().replace(/\s+/g, ' ');
          if (href && listens.length < 8 && !listens.some((x) => x.url === resolveSiteUrl(href))) {
            listens.push({ title: title.slice(0, 42), url: resolveSiteUrl(href), imgSrc: img ? img.getAttribute('src') : null });
          }
        }
        if (listens.length) {
          siteData.recentListens = listens;
          preloadSiteListensArt(listens);
        }

        siteData.fetchedLive = true;
        break;
      } catch { /* try next URL */ }
    }
  }

  let linkRects = [];
  let hoveredUrl = null;

  function drawLink(text, x, y, url, label, font, color = '#111111', underlineCol = '#aaaaaa') {
    ctx.font = font;
    const tw = ctx.measureText(text).width;
    const isHov = hoveredUrl && hoveredUrl === url;
    if (isHov) {
      ctx.fillStyle = 'rgba(194, 138, 62, 0.22)';
      ctx.fillRect(x - 3, y - 12, tw + 6, 16);
    }
    ctx.fillStyle = isHov ? '#8b4c14' : color;
    ctx.fillText(text, x, y);
    ctx.fillStyle = isHov ? '#8b4c14' : underlineCol;
    ctx.fillRect(x, y + 2, tw, isHov ? 1.5 : 1);
    linkRects.push({ x: x - 3, y: y - 13, w: tw + 6, h: 18, url, label: label || text });
    return tw;
  }

  function drawFullMonitor() {
    stepSky();
    linkRects = [];
    const cw = canvas.width;
    const chH = canvas.height;

    // Chrome top window bar + URL bar
    ctx.fillStyle = '#202124';
    ctx.fillRect(0, 0, cw, 22);
    ctx.fillStyle = '#323639';
    ctx.fillRect(0, 22, cw, 22);
    ctx.fillStyle = '#323639';
    ctx.fillRect(10, 4, 156, 18);
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(18, 10, 8, 8);
    ctx.fillStyle = '#e8eaed';
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.fillText('benson perry', 32, 16);
    ctx.fillStyle = '#9aa0a6';
    ctx.fillText('bensonperry.com/apt', 180, 16);
    ctx.fillText('github · benson', 320, 16);
    ctx.fillText('—    □    ✕', cw - 72, 15);
    ctx.fillStyle = '#202124';
    ctx.fillRect(72, 25, 420, 16);
    ctx.fillStyle = '#bdc1c6';
    ctx.fillText('←   →   ↻', 14, 37);
    ctx.fillStyle = '#e8eaed';
    ctx.fillText('https://bensonperry.com', 86, 37);
    linkRects.push({ x: 72, y: 24, w: 420, h: 18, url: 'https://bensonperry.com/', label: 'bensonperry.com' });

    // Crisp warm vellum-paper live homepage background (`#f3f1eb` avoids ACES white blowout so text stays razor-sharp!)
    ctx.fillStyle = '#f3f1eb';
    ctx.fillRect(0, 44, cw, chH - 72);

    const lx = 30;
    ctx.fillStyle = '#090909';
    ctx.font = '600 24px Georgia, "Times New Roman", serif';
    ctx.fillText('benson perry', lx, 76);
    linkRects.push({ x: lx, y: 56, w: 152, h: 24, url: 'https://bensonperry.com/', label: 'benson perry' });

    // Live header nav links (all clickable!)
    let nx = lx;
    for (const item of siteData.nav) {
      const tw = drawLink(item.label, nx, 98, item.url, item.label, '600 13px Georgia, "Times New Roman", serif', '#222222', '#888888');
      nx += tw + 13;
    }

    // Live Brooklyn ASCII window viewport (matches live homepage hero)
    const wx0 = lx;
    const wy0 = 118;
    const cellW = 7.05;
    const cellH = 12.0;
    ctx.font = '11px "Courier New", Courier, monospace';
    for (let y = 0; y < H; y++) {
      const py = wy0 + y * cellH;
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        const c = ch[idx];
        if (c === ' ') continue;
        ctx.fillStyle = co[idx] || '#b0b0a8';
        ctx.fillText(c, wx0 + x * cellW, py);
      }
    }
    ctx.fillStyle = '#8b8378';
    ctx.font = '10px "Courier New", Courier, monospace';
    const capW = ctx.measureText(caption).width;
    ctx.fillText(caption, wx0 + W * cellW - capW, wy0 + H * cellH + 8);

    // Recent listens row under hero viewport (REAL live Spotify album cover art + clickable Spotify links!)
    ctx.fillStyle = '#767676';
    ctx.font = '10.5px Georgia, serif';
    ctx.fillText('recent listens', lx, 344);
    const albColors = ['#3b2f2f', '#4e6b58', '#8a4c32', '#2d3f5e', '#6f4c7a', '#b08b46', '#33423b', '#7b323b'];
    const listens = siteData.recentListens;
    const nShow = Math.max(5, Math.min(6, listens.length || 5));
    for (let i = 0; i < nShow; i++) {
      const ax = lx + i * 37;
      const ay = 351;
      const sz = 32;
      const item = listens[i];
      const key = item ? (item.url || item.imgSrc || item.title) : null;
      const artIm = key ? siteArtImgs.get(key) : null;
      if (artIm && artIm.complete && artIm.naturalWidth > 0) {
        try {
          ctx.drawImage(artIm, ax, ay, sz, sz);
        } catch {
          ctx.fillStyle = albColors[i % albColors.length];
          ctx.fillRect(ax, ay, sz, sz);
        }
      } else {
        ctx.fillStyle = albColors[i % albColors.length];
        ctx.fillRect(ax, ay, sz, sz);
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.strokeRect(ax + 0.5, ay + 0.5, sz - 1, sz - 1);
      if (item) {
        linkRects.push({ x: ax, y: ay, w: sz, h: sz, url: item.url, label: item.title || 'spotify album' });
      }
    }
    // Thoughts column right beside recent listens on left-bottom
    const tx0 = lx + 245;
    ctx.fillStyle = '#767676';
    ctx.font = '10.5px Georgia, serif';
    ctx.fillText('thoughts', tx0, 344);
    let ty = 360;
    for (const th of siteData.thoughts.slice(0, 3)) {
      const shortT = th.title.length > 34 ? th.title.slice(0, 33) + '…' : th.title;
      drawLink(shortT, tx0, ty, th.url, th.title, '11px Georgia, serif', '#1a1a1a', '#bbbbbb');
      ty += 15;
    }

    // Right column: Live Projects (tomebound, useful, fun, experiments — every link clickable!)
    const rx = 602;
    ctx.fillStyle = '#767676';
    ctx.font = '11px Georgia, serif';
    ctx.fillText('projects', rx, 66);
    let ry = 84;
    for (const grp of siteData.groups) {
      if (ry > chH - 42) break;
      if (grp.title) {
        ctx.fillStyle = '#888888';
        ctx.font = 'italic 10px Georgia, serif';
        ctx.fillText(grp.title, rx, ry);
        ry += 15;
      }
      // Compact 2-column chips for dense fun/experiments lists so ALL current live projects fit cleanly!
      const compact = grp.title === 'fun' || grp.title === 'experiments' || grp.items.length > 4;
      if (compact) {
        let cx = rx;
        for (const it of grp.items) {
          ctx.font = '11.5px Georgia, serif';
          const tw = ctx.measureText(it.name).width;
          if (cx + tw > cw - 20) {
            cx = rx;
            ry += 16;
            if (ry > chH - 42) break;
          }
          drawLink(it.name, cx, ry, it.url, it.name, '11.5px Georgia, serif', '#111111', '#aaaaaa');
          cx += tw + 14;
        }
        ry += 18;
      } else {
        for (const it of grp.items) {
          if (ry > chH - 42) break;
          const nw = drawLink(it.name, rx, ry, it.url, it.name, '12px Georgia, serif', '#111111', '#999999');
          if (it.desc) {
            ctx.font = '10.5px Georgia, serif';
            ctx.fillStyle = '#767676';
            const maxDesc = it.desc.length > 36 ? it.desc.slice(0, 35) + '…' : it.desc;
            ctx.fillText(maxDesc, rx + nw, ry);
          }
          ry += 17;
        }
        ry += 4;
      }
    }

    // Dark Windows 11 taskbar with live NYC clock & live PC presence dot!
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, chH - 28, cw, 28);
    ctx.fillStyle = '#2d3139';
    ctx.fillRect(0, chH - 28, cw, 1);
    const iconCols = ['#38bdf8', '#facc15', '#34d399', '#fb7185', '#a78bfa'];
    for (let i = 0; i < iconCols.length; i++) {
      ctx.fillStyle = iconCols[i];
      ctx.fillRect(cw * 0.5 - 66 + i * 28, chH - 20, 14, 13);
    }
    if (presenceInfo) {
      ctx.fillStyle = presenceInfo.active ? '#34d399' : '#71717a';
      ctx.beginPath();
      ctx.arc(22, chH - 14, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10.5px system-ui, sans-serif';
      const label = presenceInfo.app === 'league' ? 'playing league' : presenceInfo.app === 'spotify' ? 'listening · spotify' : presenceInfo.active ? 'online at desk' : 'away';
      ctx.fillText(label, 32, chH - 10);
    }
    const nowT = getNycTimeDetailed();
    const h12 = nowT.h % 12 || 12;
    const ampm = nowT.h >= 12 ? 'PM' : 'AM';
    ctx.fillStyle = '#e8eaed';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`${h12}:${String(nowT.m).padStart(2, '0')} ${ampm}`, cw - 66, chH - 10);
  }

  function getLinkAtPixel(px, py) {
    for (const r of linkRects) {
      if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return r;
    }
    return null;
  }

  setLight(getNycTimeDetailed().minutesOfDay);
  Object.assign(cur, target);
  for (let i = 0; i < 45; i++) stepSky();
  fetchWeather();
  fetchLiveSite();
  setInterval(fetchWeather, 15 * 60 * 1000);
  setInterval(fetchLiveSite, 10 * 60 * 1000);
  setInterval(() => setLight(getNycTimeDetailed().minutesOfDay), 60 * 1000);

  return {
    canvas,
    drawFullMonitor,
    getLinkAtPixel,
    setHoveredUrl: (u) => { hoveredUrl = u || null; },
    isLiveFetched: () => siteData.fetchedLive,
    setPresence: (p) => { presenceInfo = p; },
    getWeather: () => ({ ...cur, temp: liveTemp, label: weatherLabel, caption, ready: weatherReady }),
  };
}

// =============================================================================
// 2. LIVE BROOKLYN WEATHER WINDOWS (Real sky, clouds, rain/snow, lit brownstones)
// =============================================================================
function createBrooklynWindowRenderer(device, winMats) {
  if (!winMats || winMats.length === 0) return null;
  const W = 384;
  const H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });

  // Deterministic Brooklyn buildings across Eckford St + window grid
  const buildings = [
    { x: 0, w: 68, h: 152, col: '#5c4b44', wins: [] },
    { x: 66, w: 74, h: 184, col: '#69564e', wins: [] },
    { x: 138, w: 62, h: 138, col: '#544a46', wins: [] },
    { x: 198, w: 86, h: 196, col: '#64524a', wins: [] },
    { x: 282, w: 56, h: 158, col: '#594b45', wins: [] },
    { x: 336, w: 54, h: 174, col: '#635149', wins: [] },
  ];
  for (const b of buildings) {
    for (let wy = H - b.h + 18; wy < H - 14; wy += 24) {
      for (let wx = b.x + 10; wx < b.x + b.w - 14; wx += 18) {
        b.wins.push({ x: wx, y: wy, lit: Math.random() });
      }
    }
  }
  const clouds = [...Array(7)].map((_, i) => ({
    x: i * 64 + Math.random() * 25,
    y: 34 + (i % 3) * 38 + Math.random() * 16,
    rx: 46 + (i % 3) * 20,
    ry: 16 + (i % 2) * 8,
    sp: 0.35 + (i % 4) * 0.14,
  }));
  const rainDrops = [...Array(65)].map(() => ({
    x: Math.random() * W,
    y: Math.random() * H,
    len: 14 + Math.random() * 14,
    v: 10 + Math.random() * 8,
  }));
  const snowFlakes = [...Array(55)].map(() => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 1.5 + Math.random() * 2.2,
    v: 1.4 + Math.random() * 1.8,
    ph: Math.random() * 6.28,
  }));
  const stars = [...Array(42)].map(() => ({
    x: Math.random() * W,
    y: Math.random() * (H * 0.52),
    r: 0.8 + Math.random() * 1.4,
    ph: Math.random() * 6.28,
  }));

  const lerpC = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

  function draw(wx, tSec) {
    const n = Math.max(0, Math.min(1, wx.night || 0));
    const dk = Math.max(0, Math.min(1, wx.dusk || 0));
    const cl = Math.max(0, Math.min(1, wx.cloud || 0.3));
    const rain = wx.rain || 0;
    const snow = wx.snow || 0;
    const wind = wx.wind || 6;

    // Sky top & horizon colors smoothly interpolated across day -> dusk -> night + overcast
    let topDay = lerpC([104, 166, 228], [134, 148, 162], cl * 0.8);
    let botDay = lerpC([198, 224, 246], [176, 184, 192], cl * 0.75);
    let topCol = lerpC(topDay, [16, 24, 52], n);
    let botCol = lerpC(botDay, [34, 42, 74], n);
    if (dk > 0.05) {
      topCol = lerpC(topCol, [88, 66, 118], dk * 0.65);
      botCol = lerpC(botCol, [242, 146, 86], dk * 0.82);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, rgb(topCol));
    grad.addColorStop(0.68, rgb(botCol));
    grad.addColorStop(1, rgb(lerpC(botCol, [50, 48, 52], 0.45)));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Stars at night
    if (n > 0.35 && cl < 0.85) {
      for (const st of stars) {
        const a = (n - 0.35) * (1 - cl * 0.9) * (0.55 + 0.45 * Math.sin(tSec * 2.2 + st.ph));
        ctx.fillStyle = `rgba(244,248,255,${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft drifting clouds
    const cAlpha = Math.max(0.08, Math.min(0.75, cl * 0.78));
    const cloudRgb = lerpC(lerpC([248, 250, 255], [250, 196, 152], dk * 0.75), [62, 72, 96], n * 0.85);
    ctx.fillStyle = `rgba(${cloudRgb[0]},${cloudRgb[1]},${cloudRgb[2]},${cAlpha.toFixed(2)})`;
    for (const c of clouds) {
      c.x = (c.x + c.sp * (0.4 + wind * 0.08)) % (W + 140);
      const cx = c.x - 70;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + c.rx * 0.45, c.y + 4, c.rx * 0.65, c.ry * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft atmospheric horizon haze behind our real 3D Brooklyn brownstones, street trees & skyline!
    const hazeGrad = ctx.createLinearGradient(0, H * 0.62, 0, H);
    hazeGrad.addColorStop(0, 'rgba(255,255,255,0)');
    hazeGrad.addColorStop(1, n > 0.45 ? 'rgba(22, 28, 48, 0.55)' : 'rgba(218, 228, 238, 0.35)');
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(0, H * 0.62, W, H * 0.38);

    // Live rain streaks when raining in Brooklyn
    if (rain > 0.08) {
      ctx.strokeStyle = `rgba(216, 232, 246, ${(0.28 + rain * 0.42).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      const slant = 3.5 + wind * 0.25;
      ctx.beginPath();
      for (const d of rainDrops) {
        d.y += d.v;
        d.x -= slant * 0.6;
        if (d.y > H) { d.y = -20; d.x = Math.random() * (W + 80); }
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - slant, d.y + d.len);
      }
      ctx.stroke();
    }

    // Live drifting snow flurries when snowing in Brooklyn
    if (snow > 0.08) {
      ctx.fillStyle = 'rgba(248, 252, 255, 0.85)';
      for (const f of snowFlakes) {
        f.y += f.v;
        f.x += Math.sin(tSec * 1.4 + f.ph) * 0.9 + wind * 0.05;
        if (f.y > H) { f.y = -6; f.x = Math.random() * W; }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new pc.Texture(device, {
    name: 'live-brooklyn-windows',
    width: W,
    height: H,
    format: pc.PIXELFORMAT_SRGBA8 ?? pc.PIXELFORMAT_RGBA8,
    magFilter: pc.FILTER_LINEAR,
    minFilter: pc.FILTER_LINEAR,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE,
    addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    mipmaps: false,
    flipY: false,
  });

  draw({ night: 0, dusk: 0, cloud: 0.3, rain: 0, snow: 0, wind: 6 }, 0);
  tex.setSource(canvas);
  for (const m of winMats) {
    m.diffuseMap = tex;
    m.emissiveMap = tex;
    m.emissive.set(0.88, 0.90, 0.94);
    m.update();
  }

  let lastMs = 0;
  let lastEmScale = -1;
  return {
    update: (wx, tSec, perfNow, isMob = false) => {
      if (perfNow - lastMs < (isMob ? 420 : 210)) return;
      lastMs = perfNow;
      draw(wx, tSec);
      tex.upload();
      const emScale = 0.92 - 0.25 * (wx.night || 0);
      if (Math.abs(emScale - lastEmScale) > 0.005) {
        lastEmScale = emScale;
        for (const m of winMats) {
          m.emissive.set(emScale, emScale, emScale + 0.02);
          m.update();
        }
      }
    },
  };
}

// =============================================================================
// 3. INTERACTIVE LG OLED 55" TV (Spotify Visualizer / League Match Card / Fireplace / Off)
// =============================================================================
function createLiveTvController(device, tvMat) {
  if (!tvMat) return null;
  const W = 640;
  const H = 360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { alpha: false });

  const MODES = ['spotify', 'league', 'fireplace', 'off'];
  let modeIdx = 0; // Start on sleek Spotify Recent Listens & On Repeat OLED dashboard!
  let spotify = FALLBACK_SPOTIFY;
  let league = FALLBACK_LEAGUE;
  const artImgs = new Map();
  const oembedRequested = new Set();

  function parseHomepageSpotify(html) {
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const extract = (id) => {
        const box = doc.getElementById(id);
        if (!box) return [];
        return [...box.querySelectorAll('a.album-wrap')].map((a) => {
          const img = a.querySelector('img.album-icon');
          const spans = a.querySelectorAll('.album-tip span');
          const name = (spans[0] && spans[0].textContent.trim()) || (img && img.getAttribute('alt')) || '';
          const artist = (spans[1] && spans[1].textContent.trim()) || '';
          return {
            name,
            artist,
            album: name,
            url: a.getAttribute('href') || '',
            art: (img && img.getAttribute('src')) || '',
          };
        }).filter((x) => x.name);
      };
      const recent = extract('spotify-recent');
      const onRepeat = extract('spotify-top');
      if (recent.length || onRepeat.length) {
        return {
          recent: recent.length ? recent : FALLBACK_SPOTIFY.recent,
          onRepeat: onRepeat.length ? onRepeat : FALLBACK_SPOTIFY.onRepeat,
        };
      }
    } catch { /* ignore parse errors */ }
    return null;
  }

  async function fetchHomepageSpotify() {
    const bust = `?_t=${Date.now()}`;
    for (const u of [`../${bust}`, `https://bensonperry.com/${bust}`]) {
      try {
        const r = await fetch(u, { cache: 'no-store' });
        if (!r.ok) continue;
        const html = await r.text();
        const parsed = parseHomepageSpotify(html);
        if (parsed) return parsed;
      } catch { /* try next */ }
    }
    return null;
  }

  function loadImageSafe(src, key, isHd = false) {
    if (!src || !key) return;
    const im = new Image();
    if (!src.startsWith('data:')) im.crossOrigin = 'anonymous';
    im.onload = () => {
      const cur = artImgs.get(key);
      if (!cur || isHd || im.naturalWidth > cur.naturalWidth) {
        artImgs.set(key, im);
      }
    };
    im.src = src;
  }

  function preloadArt(list) {
    for (const item of list || []) {
      const key = item.url || item.art || item.name;
      if (item.art && !artImgs.has(key)) {
        loadImageSafe(item.art, key, false);
      }
      if (item.url && item.url.includes('open.spotify.com/') && !oembedRequested.has(item.url)) {
        oembedRequested.add(item.url);
        fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(item.url)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && data.thumbnail_url) {
              loadImageSafe(data.thumbnail_url, key, true);
            }
          })
          .catch(() => {});
      }
    }
  }

  function getArtForItem(item) {
    if (!item) return null;
    if (typeof item === 'string') return artImgs.get(item) || null;
    return artImgs.get(item.url) || artImgs.get(item.art) || artImgs.get(item.name) || null;
  }

  function getAllSpotifyAlbums() {
    const out = [];
    const seen = new Set();
    for (const item of [...(spotify.recent || []), ...(spotify.onRepeat || [])]) {
      const k = item.url || `${item.name}|${item.artist}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(item);
    }
    return out;
  }

  const champImgs = new Map();
  let ddragonVer = '16.23.1';

  function preloadChampIcons(games, ver) {
    const v = ver || ddragonVer;
    for (const gm of games || []) {
      const ch = String(gm && gm.champion || '').trim();
      if (!ch || champImgs.has(ch)) continue;
      champImgs.set(ch, null);
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => champImgs.set(ch, im);
      im.src = `https://ddragon.leagueoflegends.com/cdn/${encodeURIComponent(v)}/img/champion/${encodeURIComponent(ch)}.png`;
    }
  }

  // Real looping wood-burning hearth fireplace video (`assets/fireplace.mp4`)
  const fireVideo = document.createElement('video');
  fireVideo.src = './assets/fireplace.mp4';
  fireVideo.muted = true;
  fireVideo.loop = true;
  fireVideo.playsInline = true;
  fireVideo.preload = 'auto';
  fireVideo.crossOrigin = 'anonymous';

  function refreshTvData() {
    const bust = `?_t=${Date.now()}`;
    return Promise.all([
      fetchHomepageSpotify(),
      fetchJsonWithFallback([`../league-history.json${bust}`, `https://bensonperry.com/league-history.json${bust}`], null),
      fetchJsonWithFallback([`../league-client-history.json${bust}`, `https://bensonperry.com/league-client-history.json${bust}`], null),
    ]).then(([sp, lg, lgClient]) => {
      if (sp) spotify = sp;
      if (lg && lg.ddragonVersion) ddragonVer = lg.ddragonVersion;
      const byId = new Map();
      for (const g of (lgClient && Array.isArray(lgClient.games) ? lgClient.games : [])) {
        if (g && g.gameId) byId.set(String(g.gameId), g);
      }
      for (const g of (lg && Array.isArray(lg.recent) ? lg.recent : [])) {
        if (g && g.gameId) byId.set(String(g.gameId), g);
      }
      const mergedRecent = [...byId.values()]
        .filter((g) => !((Number(g.minutes || 0) <= 3) && (Number(g.kills || 0) + Number(g.deaths || 0) + Number(g.assists || 0) === 0)))
        .sort((a, b) => Number(b.startedAt || 0) - Number(a.startedAt || 0))
        .slice(0, 5);
      if (mergedRecent.length) {
        league = { ddragonVersion: ddragonVer, recent: mergedRecent };
      } else if (lg && Array.isArray(lg.recent) && lg.recent.length) {
        league = lg;
      }
      preloadArt(spotify.recent);
      preloadArt(spotify.onRepeat);
      preloadChampIcons(league.recent, ddragonVer);
    });
  }
  refreshTvData();
  // Auto-poll Spotify & League live every 60s (cache-busted) so the TV stays fresh while open!
  setInterval(() => { refreshTvData().catch(() => {}); }, 60_000);
  preloadArt(spotify.recent);
  preloadArt(spotify.onRepeat);
  preloadChampIcons(league.recent, ddragonVer);

  const embers = [...Array(36)].map(() => ({
    x: 110 + Math.random() * 420,
    y: 220 + Math.random() * 130,
    vy: 0.6 + Math.random() * 1.4,
    r: 1.5 + Math.random() * 2.5,
    ph: Math.random() * 6.28,
  }));

  function draw(tSec, presence) {
    const mode = MODES[modeIdx];
    ctx.fillStyle = '#090a0d';
    ctx.fillRect(0, 0, W, H);

    if (mode === 'off') {
      // Glossy OLED obsidian screen with subtle standby indicator dot
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#101218');
      g.addColorStop(0.5, '#08090c');
      g.addColorStop(1, '#12151c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.7)';
      ctx.beginPath();
      ctx.arc(W - 18, H - 14, 3, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (mode === 'spotify') {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#0e1713');
      g.addColorStop(0.55, '#0c1014');
      g.addColorStop(1, '#110f16');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      const recent = spotify.recent || FALLBACK_SPOTIFY.recent;
      const onRepeat = spotify.onRepeat || FALLBACK_SPOTIFY.onRepeat;
      const top = recent[0] || FALLBACK_SPOTIFY.recent[0];

      // Header
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(34, 28, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '600 12px system-ui, sans-serif';
      const statusTxt = presence && presence.app === 'spotify' ? 'LISTENING · SPOTIFY' : 'RECENT LISTENS · SPOTIFY';
      ctx.fillText(statusTxt, 46, 32);
      ctx.fillStyle = '#64748b';
      ctx.font = '11px ui-monospace, monospace';
      ctx.fillText('CLICK TV TO SWITCH', W - 156, 32);

      const drawCover = (item, x, y, sz) => {
        const im = getArtForItem(item);
        if (im) {
          ctx.drawImage(im, x, y, sz, sz);
        } else {
          const ag = ctx.createLinearGradient(x, y, x + sz, y + sz);
          ag.addColorStop(0, '#1f2937');
          ag.addColorStop(1, '#14532d');
          ctx.fillStyle = ag;
          ctx.fillRect(x, y, sz, sz);
          ctx.fillStyle = '#86efac';
          ctx.font = `600 ${Math.round(sz * 0.34)}px Georgia, serif`;
          ctx.fillText('♫', x + sz * 0.35, y + sz * 0.62);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, sz, sz);
      };

      // Top row: Featured latest listen + next 4 recent covers
      drawCover(top, 30, 48, 126);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 24px Georgia, serif';
      ctx.fillText(String(top.name || '').slice(0, 28), 174, 76);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '400 15px system-ui, sans-serif';
      ctx.fillText(String(top.artist || '').slice(0, 38), 174, 100);

      // 4 recent album cover tiles next to featured
      for (let i = 1; i < Math.min(5, recent.length); i++) {
        const tr = recent[i];
        const cx = 174 + (i - 1) * 110;
        drawCover(tr, cx, 114, 60);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillText(String(tr.name || '').slice(0, 14), cx, 187);
        ctx.fillStyle = '#64748b';
        ctx.font = '10px system-ui, sans-serif';
        ctx.fillText(String(tr.artist || '').slice(0, 14), cx, 199);
      }

      // ON REPEAT row (matches bensonperry.com homepage!)
      ctx.fillStyle = '#a7f3d0';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText('ON REPEAT', 30, 214);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(104, 210, W - 134, 1);

      for (let i = 0; i < Math.min(5, onRepeat.length); i++) {
        const tr = onRepeat[i];
        const cx = 30 + i * 118;
        drawCover(tr, cx, 224, 64);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 10.5px system-ui, sans-serif';
        ctx.fillText(String(tr.name || '').slice(0, 16), cx, 302);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px system-ui, sans-serif';
        ctx.fillText(String(tr.artist || '').slice(0, 16), cx, 314);
      }

      // Subtle animated green VU equalizer strip along the very bottom
      const nBars = 32;
      const bw = 14;
      const gap = 4;
      const vx0 = 30;
      const vyBase = H - 14;
      for (let i = 0; i < nBars; i++) {
        const wave =
          0.35 +
          0.35 * Math.sin(tSec * 4.2 + i * 0.55) +
          0.25 * Math.cos(tSec * 6.8 - i * 0.85) +
          0.15 * Math.sin(tSec * 2.1 + i * 0.25);
        const bh = Math.max(4, Math.round(Math.max(0.08, Math.min(1, wave)) * 22));
        const bg = ctx.createLinearGradient(0, vyBase - bh, 0, vyBase);
        bg.addColorStop(0, '#34d399');
        bg.addColorStop(1, '#059669');
        ctx.fillStyle = bg;
        ctx.fillRect(vx0 + i * (bw + gap), vyBase - bh, bw, bh);
      }
      return;
    }

    if (mode === 'league') {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#09111f');
      g.addColorStop(1, '#140f1d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillText('LEAGUE OF LEGENDS · RECENT ARAM MAYHEM', 30, 34);
      ctx.fillStyle = '#64748b';
      ctx.font = '11px ui-monospace, monospace';
      ctx.fillText('CLICK TV TO SWITCH', W - 158, 34);

      const games = (league.recent || []).slice(0, 5);
      const maxDmg = Math.max(45000, ...games.map((m) => Number(m.damage || 0)));
      const nowMs = Date.now();
      let gy = 54;
      for (const gm of games) {
        const win = Boolean(gm.win);
        ctx.fillStyle = win ? 'rgba(34, 197, 94, 0.14)' : 'rgba(239, 68, 68, 0.14)';
        ctx.fillRect(30, gy, W - 60, 50);
        ctx.fillStyle = win ? '#22c55e' : '#ef4444';
        ctx.fillRect(30, gy, 5, 50);

        // Champion square icon from Data Dragon
        const ch = String(gm.champion || '?');
        const cim = champImgs.get(ch);
        if (cim) {
          ctx.drawImage(cim, 44, gy + 7, 36, 36);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(44, gy + 7, 36, 36);
        }
        ctx.strokeStyle = win ? 'rgba(52,211,153,0.45)' : 'rgba(248,113,113,0.45)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(44, gy + 7, 36, 36);

        ctx.fillStyle = win ? '#4ade80' : '#f87171';
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.fillText(win ? 'WIN' : 'LOSS', 92, gy + 22);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px ui-monospace, monospace';
        let ageTxt = '';
        if (gm.startedAt) {
          const hrs = Math.max(0, (nowMs - Number(gm.startedAt)) / 3600000);
          ageTxt = hrs < 1 ? 'just now' : hrs < 24 ? `${Math.round(hrs)}h ago` : `${Math.round(hrs / 24)}d ago`;
        }
        ctx.fillText(ageTxt, 92, gy + 38);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 16px system-ui, sans-serif';
        ctx.fillText(ch.slice(0, 14), 160, gy + 30);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 15px ui-monospace, monospace';
        ctx.fillText(`${gm.kills}/${gm.deaths}/${gm.assists}`, 284, gy + 30);

        // Relative damage bar
        const dmgFrac = Math.min(1, Number(gm.damage || 0) / maxDmg);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(382, gy + 19, 112, 12);
        ctx.fillStyle = win ? '#38bdf8' : '#f59e0b';
        ctx.fillRect(382, gy + 19, Math.max(4, Math.round(112 * dmgFrac)), 12);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '12px ui-monospace, monospace';
        ctx.fillText(`${Math.round((gm.damage || 0) / 1000)}k · ${gm.minutes || 15}m`, 504, gy + 30);
        gy += 58;
      }
      return;
    }

    // Mode: REAL looping wood-burning hearth fireplace video (`assets/fireplace.mp4`)!
    if (fireVideo && fireVideo.readyState >= 2) {
      if (fireVideo.paused) fireVideo.play().catch(() => {});
      ctx.drawImage(fireVideo, 0, 0, W, H);
      // Subtle top-right hint that fades gently
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(W - 166, 14, 148, 22);
      ctx.fillStyle = 'rgba(255, 232, 200, 0.72)';
      ctx.font = '11px ui-monospace, monospace';
      ctx.fillText('CLICK TV TO SWITCH', W - 156, 29);
      return;
    }

    // Brief warm hearth backdrop only while video buffers first frame
    const fg = ctx.createRadialGradient(W * 0.5, H * 0.80, 20, W * 0.5, H * 0.65, 340);
    fg.addColorStop(0, '#ff9f1c');
    fg.addColorStop(0.45, '#7c2d12');
    fg.addColorStop(1, '#0a0606');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, W, H);
  }

  const tex = new pc.Texture(device, {
    name: 'live-oled-tv',
    width: W,
    height: H,
    format: pc.PIXELFORMAT_SRGBA8 ?? pc.PIXELFORMAT_RGBA8,
    magFilter: pc.FILTER_LINEAR,
    minFilter: pc.FILTER_LINEAR,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE,
    addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    mipmaps: false,
    flipY: false,
  });

  draw(0, null);
  tex.setSource(canvas);
  tvMat.diffuseMap = tex;
  tvMat.emissiveMap = tex;
  tvMat.emissive.set(1.0, 1.0, 1.0);
  tvMat.update();

  let lastMs = 0;
  return {
    cycleMode: () => {
      modeIdx = (modeIdx + 1) % MODES.length;
      const m = MODES[modeIdx];
      if (m === 'fireplace') {
        fireVideo.play().catch(() => {});
      } else if (!fireVideo.paused) {
        fireVideo.pause();
      }
      tvMat.emissive.set(m === 'off' ? 0.15 : 1.0, m === 'off' ? 0.15 : 1.0, m === 'off' ? 0.18 : 1.0);
      tvMat.update();
      lastMs = 0;
      return m;
    },
    getMode: () => MODES[modeIdx],
    getSpotifyTracks: () => getAllSpotifyAlbums(),
    getArtImage: (item) => getArtForItem(item),
    update: (tSec, perfNow, presence, isMob = false) => {
      const interval = MODES[modeIdx] === 'fireplace' ? (isMob ? 75 : 46) : (isMob ? 180 : 110);
      if (perfNow - lastMs < interval) return;
      lastMs = perfNow;
      draw(tSec, presence);
      tex.upload();
    },
  };
}

// =============================================================================
// 4. PROCEDURAL SPATIAL AMBIENT SOUNDSCAPE (Web Audio API, muted by default)
// =============================================================================
function createSpatialSoundscape(collisionGrid) {
  let ctx = null;
  let master = null;
  let enabled = false;
  let sources = null;
  const R = collisionGrid && collisionGrid.R_l2w;

  function toW(u, y, w) {
    return R ? mulMat3(R, u, y, w) : new pc.Vec3(u, y, w);
  }

  function makeNoiseBuffer(audioCtx, type = 'pink') {
    const len = audioCtx.sampleRate * 3;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (type === 'brown') {
        b0 = (b0 + 0.02 * white) / 1.02;
        data[i] = b0 * 2.8;
      } else {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
        b6 = white * 0.115926;
      }
    }
    return buf;
  }

  function initAudio() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    const pinkBuf = makeNoiseBuffer(ctx, 'pink');
    const brownBuf = makeNoiseBuffer(ctx, 'brown');

    const mkLoop = (buf, filterType, freq, q = 0.8) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.value = freq;
      flt.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0.0;
      src.connect(flt);
      flt.connect(g);
      g.connect(master);
      src.start();
      return { g, flt };
    };

    // 1. Outdoor Brooklyn street hum + rain-reactive hiss near living West & bedroom East windows
    const street = mkLoop(brownBuf, 'lowpass', 240, 0.7);
    const rain = mkLoop(pinkBuf, 'bandpass', 1800, 0.65);
    // 2. Coway air purifier & ceiling fan soft airflow
    const airflow = mkLoop(pinkBuf, 'bandpass', 420, 0.9);
    // 3. Kitchen fridge soft 60Hz/120Hz hum
    const fridgeGain = ctx.createGain();
    fridgeGain.gain.value = 0.0;
    const fFlt = ctx.createBiquadFilter();
    fFlt.type = 'lowpass';
    fFlt.frequency.value = 180;
    fridgeGain.connect(fFlt);
    fFlt.connect(master);
    for (const [hz, amp] of [[60, 0.035], [120, 0.014]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = hz;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og);
      og.connect(fridgeGain);
      o.start();
    }
    // 4. Office desk speakers ultra-soft warm lo-fi ambient chord pad
    const deskGain = ctx.createGain();
    deskGain.gain.value = 0.0;
    const dFlt = ctx.createBiquadFilter();
    dFlt.type = 'lowpass';
    dFlt.frequency.value = 520;
    deskGain.connect(dFlt);
    dFlt.connect(master);
    for (const hz of [130.81, 164.81, 196.0, 246.94]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz;
      const og = ctx.createGain();
      og.gain.value = 0.008;
      o.connect(og);
      og.connect(deskGain);
      o.start();
    }

    // 5. Spatialized wood-burning fireplace hearth rumble + ember hiss (plays when LG OLED TV is in fireplace mode!)
    const fireRumble = mkLoop(brownBuf, 'lowpass', 175, 0.7);
    const fireHiss = mkLoop(pinkBuf, 'bandpass', 1050, 0.85);
    let nextCrackleAt = 0;

    sources = {
      street,
      rain,
      airflow,
      fridgeGain,
      deskGain,
      fireRumble,
      fireHiss,
      posWinW: toW(-6.1, 1.5, 0.2),
      posWinE: toW(7.8, 1.5, 0.1),
      posFridge: toW(-3.18, 0.9, -0.95),
      posCoway: toW(4.88, 0.3, 1.48),
      posFan: toW(-4.75, 2.5, 0.2),
      posDesk: toW(2.85, 0.95, -0.94),
      posTv: toW(-5.34, 0.99, -0.74),
      getNextCrackle: () => nextCrackleAt,
      setNextCrackle: (v) => { nextCrackleAt = v; },
    };
  }

  function triggerFireCrackle(vol) {
    if (!ctx || !master || vol < 0.01) return;
    const now = ctx.currentTime;
    const isSnap = Math.random() < 0.45;
    const dur = isSnap ? (0.008 + Math.random() * 0.014) : (0.018 + Math.random() * 0.030);
    const len = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    const decay = len * (isSnap ? 0.22 : 0.34);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / decay);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isSnap ? (2200 + Math.random() * 3400) : (900 + Math.random() * 1400);
    bp.Q.value = isSnap ? 2.4 : 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * (isSnap ? 0.48 : 0.28), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(master);
    src.start(now);
  }

  function playFoley(kind) {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(master);
    if (kind === 'alexa') {
      o.type = 'sine';
      o.frequency.setValueAtTime(523.25, now);
      o.frequency.exponentialRampToValueAtTime(783.99, now + 0.14);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
      o.start(now);
      o.stop(now + 0.45);
    } else if (kind === 'switch') {
      o.type = 'triangle';
      o.frequency.setValueAtTime(360, now);
      o.frequency.exponentialRampToValueAtTime(140, now + 0.04);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      o.start(now);
      o.stop(now + 0.06);
    } else if (kind === 'kick') {
      // Punchy hollow leather soccer ball kick thump!
      o.type = 'sine';
      o.frequency.setValueAtTime(155, now);
      o.frequency.exponentialRampToValueAtTime(48, now + 0.11);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      o.start(now);
      o.stop(now + 0.14);
    } else if (kind === 'pillow') {
      // Soft warm cloth/down thump puff
      const bufLen = Math.floor(ctx.sampleRate * 0.14);
      const nbuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const nd = nbuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) nd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.28));
      const ns = ctx.createBufferSource();
      ns.buffer = nbuf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(340, now);
      lp.frequency.exponentialRampToValueAtTime(95, now + 0.12);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.28, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      ns.connect(lp);
      lp.connect(ng);
      ng.connect(master);
      ns.start(now);
      o.disconnect();
      g.disconnect();
      return;
    } else {
      o.type = 'sine';
      o.frequency.setValueAtTime(640, now);
      o.frequency.exponentialRampToValueAtTime(420, now + 0.06);
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      o.start(now);
      o.stop(now + 0.09);
    }
  }

  function falloff(pos, target, radius) {
    const d = pos.distance(target);
    return Math.max(0, 1 - d / radius) ** 2;
  }

  return {
    toggle: () => {
      initAudio();
      if (!ctx) return false;
      enabled = !enabled;
      if (enabled && ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.linearRampToValueAtTime(enabled ? 0.55 : 0.0, now + 0.25);
      return enabled;
    },
    isEnabled: () => enabled,
    playFoley,
    update: (camPos, wx, fanSpeedMode, tvMode = '') => {
      if (!enabled || !ctx || !sources) return;
      const now = ctx.currentTime;
      const winNear = Math.max(falloff(camPos, sources.posWinW, 4.8), falloff(camPos, sources.posWinE, 4.8));
      const fridgeNear = falloff(camPos, sources.posFridge, 3.2);
      const airNear = Math.max(
        falloff(camPos, sources.posCoway, 3.4) * 0.7,
        fanSpeedMode > 0 ? falloff(camPos, sources.posFan, 4.5) * (fanSpeedMode >= 3 ? 1.15 : (fanSpeedMode === 2 ? 0.78 : 0.42)) : 0
      );
      const deskNear = falloff(camPos, sources.posDesk, 3.6);
      sources.street.g.gain.setTargetAtTime(0.05 + winNear * 0.14, now, 0.15);
      sources.rain.g.gain.setTargetAtTime((wx.rain || 0) * (0.04 + winNear * 0.22), now, 0.15);
      sources.airflow.g.gain.setTargetAtTime(0.02 + airNear * 0.12, now, 0.15);
      sources.fridgeGain.gain.setTargetAtTime(fridgeNear * 0.75, now, 0.15);
      sources.deskGain.gain.setTargetAtTime(deskNear * 0.45, now, 0.15);

      // Realistic crackling wood fire audio when LG OLED TV is in fireplace mode!
      const isFire = tvMode === 'fireplace';
      const tvNear = isFire ? Math.max(0.14, falloff(camPos, sources.posTv, 6.8)) : 0.0;
      const flicker = 0.80 + 0.20 * Math.sin(now * 6.3) * Math.cos(now * 2.7);
      sources.fireRumble.g.gain.setTargetAtTime(tvNear * 0.28 * flicker, now, 0.12);
      sources.fireHiss.g.gain.setTargetAtTime(tvNear * 0.12 * flicker, now, 0.12);
      if (isFire && now >= sources.getNextCrackle()) {
        triggerFireCrackle(tvNear * (0.55 + Math.random() * 0.55));
        if (Math.random() < 0.28) {
          // Occasional rapid double-pop!
          setTimeout(() => { if (enabled) triggerFireCrackle(tvNear * 0.65); }, 35 + Math.random() * 55);
        }
        sources.setNextCrackle(now + 0.09 + Math.random() * 0.34);
      }
    },
  };
}

// =============================================================================
// 5. TINY FLYING FLAPPING MINI-BENSON AVATAR (visible ONLY inside real mirrors!)
//    (Bald + short beard, Only NY forest-green puffer, black jeans, Adidas Sambas,
//     flying horizontally belly-down with articulated flapping arms!)
// =============================================================================
function buildFlyingBensonEntity(app, droneLayerId) {
  const root = new pc.Entity('flying-benson-self');
  const bodyRoot = new pc.Entity('flying-benson-body');
  root.addChild(bodyRoot);

  const avatar = {
    root,
    bodyRoot,
    modelRoot: null,
    armL: null,
    armR: null,
    skinBody: null,
    loaded: false,
    forcedFlapDeg: null,
  };

  const qp = new URLSearchParams(window.location.search);
  const bVar = qp.get('bensonVar');
  const url = bVar ? `./assets/flying_benson_${encodeURIComponent(bVar)}.glb?v=${Date.now()}` : './assets/flying_benson.glb?v=live68';
  const asset = new pc.Asset('flying-benson-glb', 'container', { url });
  asset.on('load', () => {
    try {
      const ent = asset.resource.instantiateRenderEntity();
      ent.name = 'flying-benson-model';
      const uaB = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
      const isMobB = /iPhone|iPad|iPod|Android|Mobile/i.test(uaB) || ((typeof window !== 'undefined') && window.innerWidth <= 768);
      const bScale = isMobB ? 1.28 : 1.12;
      ent.setLocalScale(bScale, bScale, bScale);
      bodyRoot.addChild(ent);

      const seenMats = new Set();
      let bodyMesh = null;
      for (const rc of ent.findComponents('render')) {
        rc.layers = [droneLayerId];
        rc.castShadows = false;
        rc.receiveShadows = false;
        const isBodyNode = (rc.entity && rc.entity.name === 'benson_body');
        for (const mi of rc.meshInstances || []) {
          if (isBodyNode && !bodyMesh && mi.mesh && typeof mi.mesh.getPositions === 'function') {
            bodyMesh = mi.mesh;
          }
          const m = mi.material;
          if (!m || seenMats.has(m)) continue;
          seenMats.add(m);
          m.cull = pc.CULLFACE_NONE;
          m.metalness = 0.02;
          const isHead = (m.name || '').includes('head') || (rc.entity && rc.entity.name === 'benson_head');
          if (!isHead || !m.glossMap) {
            m.gloss = m.glossInvert ? (isHead ? 0.62 : 0.84) : (isHead ? 0.38 : 0.16);
          }
          // Crisp 2K trilinear mipmapped sampling + max anisotropy on the head so eyes & facial details stay silky smooth with ZERO missing/aliased pixels on mobile mirrors!
          if (m.diffuseMap) {
            if (isHead) {
              m.diffuseMap.minFilter = pc.FILTER_LINEAR_MIPMAP_LINEAR;
              m.diffuseMap.magFilter = pc.FILTER_LINEAR;
              m.diffuseMap.anisotropy = Math.min(8, app.graphicsDevice.maxAnisotropy || 4);
            }
            m.emissiveMap = m.diffuseMap;
            const eGain = isHead ? 0.60 : 0.22;
            m.emissive.set(eGain, eGain, eGain);
          }
          m.update();
        }
      }

      // Build smooth C1 continuous shoulder skinning on the single unbroken body mesh (ZERO cuts, ZERO spikes, ZERO gaps!)
      if (bodyMesh) {
        const prep = prepareDeformableMesh(bodyMesh);
        if (prep && prep.vCount >= 3) {
          const vc = prep.vCount;
          const restPos = prep.restPos;
          const curPos = prep.curPos;
          const px = 0.03928;
          const py = 0.03483;
          const pz = -0.02543;
          const x0 = 0.026;
          const x1 = 0.056;
          const armIdx = [];
          const armSide = [];
          const armW = [];
          for (let i = 0; i < vc; i++) {
            const x = restPos[i * 3];
            const z = restPos[i * 3 + 2];
            const ax = Math.abs(x);
            if (ax <= x0 || z >= 0.012) continue;
            const tx = Math.max(0, Math.min(1, (ax - x0) / (x1 - x0)));
            const wx = 0.5 - 0.5 * Math.cos(Math.PI * tx);
            // Smoothly feather lower armpit / rib zone toward torso so chest stays solid
            const tz = z > -0.008 ? Math.max(0, Math.min(1, (0.012 - z) / 0.020)) : 1.0;
            const wz = 0.5 - 0.5 * Math.cos(Math.PI * tz);
            const w = wx * wz;
            if (w > 0.002) {
              armIdx.push(i);
              armSide.push(x >= 0 ? 1 : -1);
              armW.push(w);
            }
          }
          avatar.skinBody = {
            mesh: bodyMesh,
            restPos,
            curPos,
            px,
            py,
            pz,
            idx: new Int32Array(armIdx),
            side: new Int8Array(armSide),
            w: new Float32Array(armW),
            lastSkinMs: 0,
          };
        }
      }

      avatar.modelRoot = ent;
      avatar.armL = ent.findByName('benson_arm_L');
      avatar.armR = ent.findByName('benson_arm_R');
      avatar.loaded = true;
    } catch (err) {
      console.warn('[live_world] Failed to instantiate flying_benson.glb:', err);
    }
  });
  asset.on('error', (err) => {
    console.warn('[live_world] Failed to load flying_benson.glb:', err);
  });
  app.assets.add(asset);
  app.assets.load(asset);

  app.root.addChild(root);
  return avatar;
}

// =============================================================================
// 6. REAL PLANAR MIRRORS (Off-Axis Exact Frustum Reflection + Drone Self)
// =============================================================================
function buildPlanarMirrors(app, rootEntity, collisionGrid, droneLayerId, mirrorsLayerId) {
  if (!collisionGrid || !collisionGrid.R_l2w) return null;
  const R = collisionGrid.R_l2w;
  const device = app.graphicsDevice;

  const matByName = new Map();
  const miByName = new Map();
  for (const rc of rootEntity.findComponents('render')) {
    let isMirrorRc = false;
    for (const mi of rc.meshInstances || []) {
      const m = mi.material;
      if (!m || !m.name || !m.name.startsWith('mat_mirror_')) continue;
      matByName.set(m.name, m);
      miByName.set(m.name, mi);
      isMirrorRc = true;
    }
    if (isMirrorRc) {
      rc.layers = [mirrorsLayerId];
    }
  }
  if (matByName.size === 0) return null;

  // Exact Drought® Knife Mirror plane matching `T = Translate(-1.84, 0.015, 1.24) @ RotY(+30°) @ RotX(+4.8°)`
  // (Local blade quad: x=[-0.175..+0.125] -> cx=-0.025, w=0.300; y=[0..1.35] -> cy=0.675, h=1.350; z_front=-0.004)
  const kYaw = (30.0 * Math.PI) / 180.0;
  const kRotX = (4.8 * Math.PI) / 180.0; // -lean_deg = -(-4.8°) = +4.8°
  const cY = Math.cos(kYaw), sY = Math.sin(kYaw);
  const cX = Math.cos(kRotX), sX = Math.sin(kRotX);
  const kp1x = -0.025;
  const kp1y = 0.675 * cX + 0.004 * sX;
  const kp1z = 0.675 * sX - 0.004 * cX;
  const kCenter = [-1.840 + cY * kp1x + sY * kp1z, 0.015 + kp1y, 1.240 - sY * kp1x + cY * kp1z];
  const kNormal = [-sY * cX, sX, -cY * cX];
  const kUp = [sY * sX, cX, cY * sX];
  const kRight = [-cY, 0, sY];

  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const isInApp = /Instagram|FBAN|FBAV|TikTok|BytedanceWebview|Snapchat|Line\/|Twitter|LinkedInApp|MicroMessenger|wv\)|; wv/i.test(ua);
  const isMobile = isInApp || /iPhone|iPad|iPod|Android|Mobile/i.test(ua) || (
    (typeof window !== 'undefined') && (
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      window.innerWidth <= 768
    )
  );
  // High-clarity 1x MSAA mirror RTs (matches main canvas -> ZERO WebGPU pipeline recompile hitch,
  // crisp 2K mini-Benson face on desktop AND mobile with adaptive FPS governor keeping motion buttery smooth!)
  const mFullW = isInApp ? 512 : (isMobile ? 768 : 1024);
  const mFullH = isInApp ? 1024 : (isMobile ? 1536 : 2048);
  const mBath = isInApp ? 448 : (isMobile ? 768 : 1024);
  const mKnifeW = isInApp ? 256 : (isMobile ? 384 : 512);
  const mKnifeH = isInApp ? 768 : (isMobile ? 1152 : 1536);
  const specs = [
    { name: 'mat_mirror_hall', center: [0.690, 1.110, 0.340], normal: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], w: 0.990, h: 1.990, flipU: true, resW: mFullW, resH: mFullH, farDepth: 7.5 },
    { name: 'mat_mirror_bath', center: [0.270, 1.600, -1.132], normal: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], w: 0.656, h: 0.736, flipU: true, resW: mBath, resH: mBath, farDepth: 6.5 },
    { name: 'mat_mirror_bed', center: [4.674, 1.025, -0.370], normal: [1, 0, 0], right: [0, 0, -1], up: [0, 1, 0], w: 0.820, h: 2.010, flipU: true, resW: mFullW, resH: mFullH, farDepth: 10.5 },
    { name: 'mat_mirror_knife', center: kCenter, normal: kNormal, right: kRight, up: kUp, w: 0.300, h: 1.350, flipU: false, resW: mKnifeW, resH: mKnifeH, farDepth: 7.5 },
  ];

  const worldLayer = app.scene.layers.getLayerByName('World');
  const mirrorLayers = worldLayer ? [worldLayer.id, droneLayerId] : [droneLayerId];
  const rtFlipV = !device.isWebGPU;
  const msaaSamples = 1;

  const mirrors = [];
  for (const sp of specs) {
    const mat = matByName.get(sp.name);
    if (!mat) continue;

    const colorBuf = new pc.Texture(device, {
      name: `rt-${sp.name}`,
      width: sp.resW,
      height: sp.resH,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      anisotropy: isMobile ? 2 : 4,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    const rt = new pc.RenderTarget({ colorBuffer: colorBuf, depth: true, flipY: false, samples: msaaSamples });

    const camEnt = new pc.Entity(`cam-${sp.name}`);
    const frustumState = { l: -0.5, r: 0.5, b: -0.5, t: 0.5, near: 0.1, far: sp.farDepth + 2.0 };
    camEnt.addComponent('camera', {
      clearColor: new pc.Color(0.38, 0.27, 0.18, 1),
      clearColorBuffer: true,
      clearDepthBuffer: true,
      nearClip: 0.02,
      farClip: sp.farDepth + 2.0,
      priority: -1,
      frustumCulling: true,
      renderTarget: rt,
      layers: mirrorLayers,
    });
    camEnt.camera.calculateProjection = (projMat) => {
      projMat.setFrustum(frustumState.l, frustumState.r, frustumState.b, frustumState.t, frustumState.near, frustumState.far);
    };
    camEnt.enabled = false;
    app.root.addChild(camEnt);

    mat.useLighting = false;
    mat.diffuse.set(0.0, 0.0, 0.0);
    mat.diffuseMap = null;
    mat.emissive.set(0.95, 0.97, 0.99);
    mat.emissiveIntensity = 1.0;
    mat.emissiveMap = colorBuf;
    mat.emissiveMapTiling.set(sp.flipU ? -1 : 1, rtFlipV ? -1 : 1);
    mat.emissiveMapOffset.set(sp.flipU ? 1 : 0, rtFlipV ? 1 : 0);
    mat.update();

    const centerW = mulMat3(R, sp.center[0], sp.center[1], sp.center[2]);
    const normalW = mulMat3(R, sp.normal[0], sp.normal[1], sp.normal[2]).normalize();
    const upW = mulMat3(R, sp.up[0], sp.up[1], sp.up[2]).normalize();
    const camZ = normalW.clone().mulScalar(-1);
    const camY = upW.clone();
    const camX = new pc.Vec3().cross(camY, camZ).normalize();
    const rotMat = new pc.Mat4().set([
      camX.x, camX.y, camX.z, 0,
      camY.x, camY.y, camY.z, 0,
      camZ.x, camZ.y, camZ.z, 0,
      0, 0, 0, 1,
    ]);
    const camQuat = new pc.Quat().setFromMat4(rotMat);

    mirrors.push({
      name: sp.name, mat, mi: miByName.get(sp.name), rt, camEnt, frustumState, farDepth: sp.farDepth,
      centerW, normalW, camX, camY, camQuat, w: sp.w, h: sp.h, initialized: false, lastRenderMs: 0,
    });
  }

  return { mirrors, enabled: true, activeMirrorName: null, warmedUp: false };
}

// =============================================================================
// 6b. REAL-TIME SOFT-BODY PHYSICS (Pillows, Blankets, Mattress & Couch Cushions)
// =============================================================================
function normDivisorForType(dataType, normalize) {
  if (!normalize) return 1.0;
  if (dataType === pc.TYPE_INT16) return 32767.0;
  if (dataType === pc.TYPE_UINT16) return 65535.0;
  if (dataType === pc.TYPE_INT8) return 127.0;
  if (dataType === pc.TYPE_UINT8) return 255.0;
  return 1.0;
}

// Safely prepare any GLB / meshopt-quantized mesh for real-time CPU vertex deformation on BOTH WebGPU & WebGL2.
// De-quantizes INT16x4 POSITION/NORMAL once into FLOAT32x3 while preserving 100% of TEXCOORD0/COLOR/indices,
// preventing PlayCanvas mesh.update() from ever destroying vertexBuffer and stripping TEXCOORD0 on WebGPU!
function prepareDeformableMesh(mesh) {
  const vb = mesh && mesh.vertexBuffer;
  if (!vb || !vb.format || !vb.format.elements) return null;
  const numV = vb.numVertices;
  if (!numV) return null;
  const els = vb.format.elements;
  const posEl = els.find((e) => e.name === pc.SEMANTIC_POSITION);
  if (!posEl) return null;
  const normEl = els.find((e) => e.name === pc.SEMANTIC_NORMAL);

  const needsConvert = (
    posEl.dataType !== pc.TYPE_FLOAT32 ||
    posEl.numComponents !== 3 ||
    (normEl && (normEl.dataType !== pc.TYPE_FLOAT32 || normEl.numComponents !== 3))
  );

  const readIt = new pc.VertexIterator(vb);
  const rawByName = new Map();
  for (const el of els) {
    const arr = [];
    readIt.readData(el.name, arr);
    rawByName.set(el.name, arr);
  }
  readIt.end();

  const rawPos = rawByName.get(pc.SEMANTIC_POSITION);
  const pComp = posEl.numComponents;
  const pDiv = normDivisorForType(posEl.dataType, posEl.normalize);
  const restPos = new Float32Array(numV * 3);
  for (let i = 0; i < numV; i++) {
    const o = i * pComp;
    let x = rawPos[o] / pDiv;
    let y = rawPos[o + 1] / pDiv;
    let z = rawPos[o + 2] / pDiv;
    if (posEl.normalize && posEl.dataType === pc.TYPE_INT16) {
      if (x < -1) x = -1;
      if (y < -1) y = -1;
      if (z < -1) z = -1;
    }
    restPos[i * 3] = x;
    restPos[i * 3 + 1] = y;
    restPos[i * 3 + 2] = z;
  }

  let restNorm = null;
  if (normEl) {
    const rawN = rawByName.get(pc.SEMANTIC_NORMAL);
    const nComp = normEl.numComponents;
    const nDiv = normDivisorForType(normEl.dataType, normEl.normalize);
    restNorm = new Float32Array(numV * 3);
    for (let i = 0; i < numV; i++) {
      const o = i * nComp;
      restNorm[i * 3] = rawN[o] / nDiv;
      restNorm[i * 3 + 1] = rawN[o + 1] / nDiv;
      restNorm[i * 3 + 2] = rawN[o + 2] / nDiv;
    }
  }

  if (needsConvert) {
    const desc = els.map((el) => {
      if (el.name === pc.SEMANTIC_POSITION || el.name === pc.SEMANTIC_NORMAL) {
        return { semantic: el.name, components: 3, type: pc.TYPE_FLOAT32, normalize: false, asInt: false };
      }
      return {
        semantic: el.name,
        components: el.numComponents,
        type: el.dataType,
        normalize: Boolean(el.normalize),
        asInt: Boolean(el.asInt),
      };
    });
    const newFmt = new pc.VertexFormat(mesh.device, desc, numV);
    const newVb = new pc.VertexBuffer(mesh.device, newFmt, numV, { usage: pc.BUFFER_DYNAMIC });
    const writeIt = new pc.VertexIterator(newVb);
    for (const el of els) {
      if (el.name === pc.SEMANTIC_POSITION) {
        writeIt.writeData(pc.SEMANTIC_POSITION, restPos, numV);
      } else if (el.name === pc.SEMANTIC_NORMAL && restNorm) {
        writeIt.writeData(pc.SEMANTIC_NORMAL, restNorm, numV);
      } else {
        writeIt.writeData(el.name, rawByName.get(el.name), numV);
      }
    }
    writeIt.end();
    vb.destroy();
    mesh.vertexBuffer = newVb;
    mesh._geometryData = null;
    if (typeof mesh.updateRenderStates === 'function') mesh.updateRenderStates();
  }

  const idxArr = [];
  if (typeof mesh.getIndices === 'function') mesh.getIndices(idxArr);
  return {
    vCount: numV,
    restPos,
    curPos: new Float32Array(restPos),
    restNorm: restNorm || new Float32Array(0),
    hasNormals: Boolean(normEl),
    indices: idxArr.length >= 3 ? new Uint32Array(idxArr) : null,
  };
}

function writeDeformableMesh(mesh, positions, normals = null) {
  const vb = mesh && mesh.vertexBuffer;
  if (!vb) return;
  const numV = vb.numVertices;
  const it = new pc.VertexIterator(vb);
  it.writeData(pc.SEMANTIC_POSITION, positions, numV);
  if (normals && normals.length === numV * 3 && it.element[pc.SEMANTIC_NORMAL]) {
    it.writeData(pc.SEMANTIC_NORMAL, normals, numV);
  }
  it.end();
}

function createSoftBodySystem(rootEntity, sound) {
  const bodies = [];
  const tmpLocalO = new pc.Vec3();
  const tmpLocalD = new pc.Vec3();
  const tmpHitL = new pc.Vec3();
  const tmpHitW = new pc.Vec3();
  const tmpDirL = new pc.Vec3();
  const tmpCamL = new pc.Vec3();
  const tmpMat = new pc.Mat4();

  function classifySoft(name) {
    if (name.includes('xp_pillow')) {
      return { label: 'click · squish couch pillow', toast: 'couch pillow · squish', radius: 0.20, depth: 0.056, stiffness: 16.0, damping: 5.2, bulge: 0.28, pushAlongRay: true };
    }
    if (name.includes('_pil_')) {
      return { label: 'click · fluff bed pillow', toast: 'bed pillow · decompressing…', radius: 0.25, depth: 0.062, stiffness: 12.5, damping: 5.6, bulge: 0.26, pushAlongRay: true };
    }
    if (name.includes('duvet') || name.includes('throw')) {
      return { label: 'click · press soft blanket', toast: 'soft blanket · pressed', radius: 0.34, depth: 0.054, stiffness: 19.0, damping: 6.2, bulge: 0.15, pushAlongRay: false };
    }
    if (name.includes('sofa_back')) {
      return { label: 'click · squish couch cushion', toast: 'couch cushion · decompressing…', radius: 0.32, depth: 0.052, stiffness: 14.0, damping: 6.0, bulge: 0.22, pushAlongRay: true };
    }
    if (name.includes('sofa_seat')) {
      return { label: 'click · sit / press couch cushion', toast: 'couch cushion · decompressing…', radius: 0.35, depth: 0.055, stiffness: 13.5, damping: 6.4, bulge: 0.22, pushAlongRay: false };
    }
    return { label: 'click · press soft mattress', toast: 'bed mattress · decompressing…', radius: 0.38, depth: 0.046, stiffness: 15.0, damping: 6.8, bulge: 0.18, pushAlongRay: false };
  }

  function registerSoftEntity(ent) {
    const cfg = classifySoft(ent.name || '');
    const rcs = ent.render ? [ent.render] : ent.findComponents('render');
    for (const rc of rcs) {
      for (const mi of rc.meshInstances || []) {
        const mesh = mi.mesh;
        const prep = prepareDeformableMesh(mesh);
        if (!prep || prep.vCount < 3) continue;

        const restPos = prep.restPos;
        const curPos = prep.curPos;
        const restNorm = prep.restNorm.length === restPos.length ? prep.restNorm : new Float32Array(restPos.length);
        const indices = prep.indices;

        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (let i = 0; i < restPos.length; i += 3) {
          const x = restPos[i], y = restPos[i + 1], z = restPos[i + 2];
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        }
        bodies.push({
          name: ent.name,
          ent,
          node: mi.node || ent,
          mesh,
          cfg,
          restPos,
          curPos,
          restNorm,
          indices,
          minX, minY, minZ, maxX, maxY, maxZ,
          worldMat: null,
          invWorldMat: null,
          dents: [],
          hoverDent: { lx: 0, ly: 0, lz: 0, dx: 0, dy: -1, dz: 0, disp: 0, vel: 0, target: 0, radius: cfg.radius * 1.15, bulge: cfg.bulge, stiffness: cfg.stiffness * 0.9, damping: cfg.damping * 1.05 },
          dirty: false,
          settled: true,
        });
      }
    }
  }

  const walkSoft = (node) => {
    const n = node.name || '';
    if (n.startsWith('soft_') && !n.includes('_pil_') && !n.includes('xp_pillow')) {
      registerSoftEntity(node);
    }
    for (const ch of node.children || []) walkSoft(ch);
  };
  walkSoft(rootEntity);

  function ensureTransforms(b) {
    if (b.worldMat) return;
    b.worldMat = b.node.getWorldTransform().clone();
    b.invWorldMat = b.worldMat.clone().invert();
  }

  function rayAabbLocal(o, d, b) {
    let tmin = -Infinity;
    let tmax = Infinity;
    const mins = [b.minX, b.minY, b.minZ];
    const maxs = [b.maxX, b.maxY, b.maxZ];
    const orig = [o.x, o.y, o.z];
    const dir = [d.x, d.y, d.z];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(dir[a]) < 1e-6) {
        if (orig[a] < mins[a] || orig[a] > maxs[a]) return null;
      } else {
        let t1 = (mins[a] - orig[a]) / dir[a];
        let t2 = (maxs[a] - orig[a]) / dir[a];
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        if (t1 > tmin) tmin = t1;
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
    }
    if (tmax < 0.12) return null;
    const t = tmin >= 0.12 ? tmin : tmax;
    return t <= 4.8 ? t : null;
  }

  function pickSoft(originW, dirW) {
    let best = null;
    let bestT = Infinity;
    for (const b of bodies) {
      ensureTransforms(b);
      b.invWorldMat.transformPoint(originW, tmpLocalO);
      b.invWorldMat.transformVector(dirW, tmpLocalD);
      const t = rayAabbLocal(tmpLocalO, tmpLocalD, b);
      if (t !== null && t < bestT) {
        bestT = t;
        tmpHitL.set(
          tmpLocalO.x + tmpLocalD.x * t,
          tmpLocalO.y + tmpLocalD.y * t,
          tmpLocalO.z + tmpLocalD.z * t
        );
        b.worldMat.transformPoint(tmpHitL, tmpHitW);
        best = {
          id: 'soft',
          softBody: b,
          hitL: tmpHitL.clone(),
          dirW: dirW.clone(),
          dist: t,
          label: b.cfg.label,
        };
      }
    }
    return best;
  }

  function pokeSoft(hit) {
    if (!hit || !hit.softBody) return null;
    const b = hit.softBody;
    ensureTransforms(b);
    if (b.cfg.pushAlongRay) {
      b.invWorldMat.transformVector(hit.dirW, tmpDirL).normalize();
    } else {
      // Press downward along world -Y transformed into local mesh space
      tmpDirL.set(0, -1, 0);
      b.invWorldMat.transformVector(tmpDirL, tmpDirL).normalize();
    }
    if (b.dents.length >= 4) b.dents.shift();
    b.dents.push({
      lx: hit.hitL.x,
      ly: hit.hitL.y,
      lz: hit.hitL.z,
      dx: tmpDirL.x,
      dy: tmpDirL.y,
      dz: tmpDirL.z,
      disp: 0.0,
      vel: b.cfg.depth * 6.2,
      target: 0.0,
      radius: b.cfg.radius,
      bulge: b.cfg.bulge,
      stiffness: b.cfg.stiffness,
      damping: b.cfg.damping,
    });
    b.settled = false;
    sound.playFoley('pillow');
    return b.cfg.toast;
  }

  function applyMeshDeformation(b, activeDents) {
    const rest = b.restPos;
    const cur = b.curPos;
    const n3 = rest.length;
    for (let i = 0; i < n3; i += 3) {
      let x = rest[i];
      let y = rest[i + 1];
      let z = rest[i + 2];
      for (let di = 0; di < activeDents.length; di++) {
        const d = activeDents[di];
        const vx = x - d.lx;
        const vy = y - d.ly;
        const vz = z - d.lz;
        const r2 = vx * vx + vy * vy + vz * vz;
        const inv2s2 = d.inv2s2;
        if (r2 * inv2s2 > 5.5) continue;
        const w = Math.exp(-r2 * inv2s2);
        const push = d.disp * w;
        x += d.dx * push;
        y += d.dy * push;
        z += d.dz * push;
        // Volume-preserving lateral Poisson squish bulge right around the dent!
        const dot = vx * d.dx + vy * d.dy + vz * d.dz;
        const px = vx - dot * d.dx;
        const py = vy - dot * d.dy;
        const pz = vz - dot * d.dz;
        const pLen = Math.hypot(px, py, pz);
        if (pLen > 1e-4) {
          const bAmt = d.disp * d.bulge * w * (1.0 - w) * 2.4 / pLen;
          x += px * bAmt;
          y += py * bAmt;
          z += pz * bAmt;
        }
      }
      cur[i] = x;
      cur[i + 1] = y;
      cur[i + 2] = z;
    }
    const norms = (b.indices && typeof pc.calculateNormals === 'function')
      ? pc.calculateNormals(cur, b.indices)
      : null;
    writeDeformableMesh(b.mesh, cur, norms);
  }

  function update(dt, camPosW, externalWeightsW = null) {
    if (bodies.length === 0) return;
    const safeDt = Math.min(dt, 0.033);

    for (const b of bodies) {
      ensureTransforms(b);

      // 1) Live drone proximity / prop downwash OR resting ragdoll pillow weight soft indentation!
      let bestDist = Infinity;
      let bestCx = 0, bestCy = 0, bestCz = 0;
      let bestSourceL = null;
      let bestStrength = 0;

      const testSource = (posW, maxRange, strengthScale) => {
        b.invWorldMat.transformPoint(posW, tmpCamL);
        const cx = Math.max(b.minX, Math.min(b.maxX, tmpCamL.x));
        const cy = Math.max(b.minY, Math.min(b.maxY, tmpCamL.y));
        const cz = Math.max(b.minZ, Math.min(b.maxZ, tmpCamL.z));
        const d = Math.hypot(tmpCamL.x - cx, tmpCamL.y - cy, tmpCamL.z - cz);
        if (d < maxRange) {
          const prox = 1.0 - d / maxRange;
          const st = b.cfg.depth * strengthScale * prox * prox;
          if (st > bestStrength) {
            bestStrength = st;
            bestDist = d;
            bestCx = cx; bestCy = cy; bestCz = cz;
            bestSourceL = tmpCamL.clone();
          }
        }
      };

      testSource(camPosW, 0.68, 0.72);
      if (externalWeightsW) {
        for (let wi = 0; wi < externalWeightsW.length; wi++) {
          testSource(externalWeightsW[wi], 0.34, 0.85);
        }
      }

      const hd = b.hoverDent;
      if (bestStrength > 0.0005 && bestSourceL) {
        hd.target = bestStrength;
        const blend = Math.min(1, safeDt * 10);
        hd.lx += (bestCx - hd.lx) * blend;
        hd.ly += (bestCy - hd.ly) * blend;
        hd.lz += (bestCz - hd.lz) * blend;
        if (b.cfg.pushAlongRay && bestDist > 0.01) {
          const invD = 1.0 / bestDist;
          hd.dx = (bestCx - bestSourceL.x) * invD;
          hd.dy = (bestCy - bestSourceL.y) * invD;
          hd.dz = (bestCz - bestSourceL.z) * invD;
        } else {
          tmpDirL.set(0, -1, 0);
          b.invWorldMat.transformVector(tmpDirL, tmpDirL).normalize();
          hd.dx = tmpDirL.x; hd.dy = tmpDirL.y; hd.dz = tmpDirL.z;
        }
        b.settled = false;
      } else {
        hd.target = 0.0;
      }

      if (b.settled) continue;

      // 2) Step spring-damper physics for hoverDent + all active poke dents
      const active = [];
      const stepDent = (d) => {
        const acc = (d.target - d.disp) * d.stiffness - d.vel * d.damping;
        d.vel += acc * safeDt;
        d.disp += d.vel * safeDt;
        if (d.disp < -0.015) d.disp = -0.015;
        if (d.disp > b.cfg.depth * 1.35) d.disp = b.cfg.depth * 1.35;
        d.inv2s2 = 0.5 / (d.radius * d.radius);
        return Math.abs(d.disp) > 0.00035 || Math.abs(d.vel) > 0.0006 || d.target > 0.0003;
      };

      if (stepDent(hd)) active.push(hd);
      for (let i = b.dents.length - 1; i >= 0; i--) {
        if (stepDent(b.dents[i])) {
          active.push(b.dents[i]);
        } else {
          b.dents.splice(i, 1);
        }
      }

      if (active.length > 0) {
        applyMeshDeformation(b, active);
        b.dirty = true;
      } else if (b.dirty) {
        // Restore exact clean rest geometry once fully decompressed & sleep at 0% CPU!
        b.curPos.set(b.restPos);
        writeDeformableMesh(b.mesh, b.curPos, b.restNorm.length === b.curPos.length ? b.restNorm : null);
        b.dirty = false;
        b.settled = true;
      } else {
        b.settled = true;
      }
    }
  }

  return {
    pickSoft,
    pokeSoft,
    update,
    count: () => bodies.length,
  };
}

// =============================================================================
// 6c. CLICK-AND-DRAG THROWABLE 12-PARTICLE VERLET RAGDOLL PILLOWS
// =============================================================================
function createPillowRagdollSystem(app, rootEntity, cameraEntity, collisionGrid, sound) {
  const pillows = [];
  const Rl2w = collisionGrid && collisionGrid.R_l2w;
  const Rw2l = collisionGrid && collisionGrid.R_w2l;
  const rawBoxes = (collisionGrid && collisionGrid.boxes) || [];
  const obbs = (collisionGrid && collisionGrid.obbs) || [];
  const rawB = collisionGrid && collisionGrid.bounds;
  const boundsL = Array.isArray(rawB) && rawB.length >= 6
    ? { min: [rawB[0], rawB[1], rawB[2]], max: [rawB[3], rawB[4], rawB[5]] }
    : (rawB && rawB.min && rawB.max ? rawB : { min: [-6.15, 0.0, -1.35], max: [7.80, 2.80, 1.63] });

  const w2l = (wx, wy, wz, out) => {
    if (!Rw2l) { out[0] = wx; out[1] = wy; out[2] = wz; return; }
    out[0] = Rw2l[0][0] * wx + Rw2l[0][1] * wy + Rw2l[0][2] * wz;
    out[1] = Rw2l[1][0] * wx + Rw2l[1][1] * wy + Rw2l[1][2] * wz;
    out[2] = Rw2l[2][0] * wx + Rw2l[2][1] * wy + Rw2l[2][2] * wz;
  };
  const l2w = (lx, ly, lz, outVec) => {
    if (!Rl2w) { outVec.set(lx, ly, lz); return outVec; }
    outVec.set(
      Rl2w[0][0] * lx + Rl2w[0][1] * ly + Rl2w[0][2] * lz,
      Rl2w[1][0] * lx + Rl2w[1][1] * ly + Rl2w[1][2] * lz,
      Rl2w[2][0] * lx + Rl2w[2][1] * ly + Rl2w[2][2] * lz
    );
    return outVec;
  };

  // Symmetric 3x3 Jacobi eigensolver -> exact oriented principal axes for each tilted pillow!
  function principalAxes(pts) {
    const n = pts.length / 3;
    let mx = 0, my = 0, mz = 0;
    for (let i = 0; i < pts.length; i += 3) { mx += pts[i]; my += pts[i + 1]; mz += pts[i + 2]; }
    mx /= n; my /= n; mz /= n;
    const A = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i] - mx, y = pts[i + 1] - my, z = pts[i + 2] - mz;
      A[0][0] += x * x; A[0][1] += x * y; A[0][2] += x * z;
      A[1][1] += y * y; A[1][2] += y * z; A[2][2] += z * z;
    }
    A[1][0] = A[0][1]; A[2][0] = A[0][2]; A[2][1] = A[1][2];
    const V = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    for (let iter = 0; iter < 18; iter++) {
      let p = 0, q = 1, best = Math.abs(A[0][1]);
      if (Math.abs(A[0][2]) > best) { p = 0; q = 2; best = Math.abs(A[0][2]); }
      if (Math.abs(A[1][2]) > best) { p = 1; q = 2; best = Math.abs(A[1][2]); }
      if (best < 1e-10) break;
      const tau = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
      const c = 1 / Math.sqrt(1 + t * t);
      const s = t * c;
      const app = A[p][p], aqq = A[q][q], apq = A[p][q];
      A[p][p] = app - t * apq;
      A[q][q] = aqq + t * apq;
      A[p][q] = A[q][p] = 0;
      for (let r = 0; r < 3; r++) {
        if (r !== p && r !== q) {
          const arp = A[r][p], arq = A[r][q];
          A[r][p] = A[p][r] = c * arp - s * arq;
          A[r][q] = A[q][r] = s * arp + c * arq;
        }
        const vrp = V[r][p], vrq = V[r][q];
        V[r][p] = c * vrp - s * vrq;
        V[r][q] = s * vrp + c * vrq;
      }
    }
    const cols = [0, 1, 2].map((k) => ({ val: A[k][k], vec: [V[0][k], V[1][k], V[2][k]] }));
    cols.sort((a, b) => b.val - a.val); // 0=longest (width), 1=mid (height), 2=thinnest (thickness)
    // Ensure right-handed orthonormal frame
    const e0 = cols[0].vec, e1 = cols[1].vec;
    const e2 = [
      e0[1] * e1[2] - e0[2] * e1[1],
      e0[2] * e1[0] - e0[0] * e1[2],
      e0[0] * e1[1] - e0[1] * e1[0],
    ];
    return { mean: [mx, my, mz], axes: [e0, e1, e2] };
  }

  function registerPillowEntity(ent) {
    const rcs = ent.render ? [ent.render] : ent.findComponents('render');
    for (const rc of rcs) {
      for (const mi of rc.meshInstances || []) {
        const mesh = mi.mesh;
        const prep = prepareDeformableMesh(mesh);
        if (!prep || prep.vCount < 3) continue;
        const posArr = prep.restPos;
        const normArr = prep.restNorm;
        const idxArr = prep.indices || [];
        const vCount = prep.vCount;

        // Disable frustum culling so pillows remain visible when tossed across rooms!
        mi.cull = false;
        const node = mi.node || ent;
        const worldMat = node.getWorldTransform().clone();
        const invWorldMat = worldMat.clone().invert();

        // Convert all rest vertices into apartment local space `(U, Y, W)` to build tight oriented 3x2x2 ragdoll cage
        const restApt = new Float32Array(posArr.length);
        const tmpV = new pc.Vec3();
        const tmpL = [0, 0, 0];
        let aMinU = Infinity, aMinY = Infinity, aMinW = Infinity;
        let aMaxU = -Infinity, aMaxY = -Infinity, aMaxW = -Infinity;
        for (let i = 0; i < posArr.length; i += 3) {
          tmpV.set(posArr[i], posArr[i + 1], posArr[i + 2]);
          worldMat.transformPoint(tmpV, tmpV);
          w2l(tmpV.x, tmpV.y, tmpV.z, tmpL);
          restApt[i] = tmpL[0];
          restApt[i + 1] = tmpL[1];
          restApt[i + 2] = tmpL[2];
          if (tmpL[0] < aMinU) aMinU = tmpL[0]; if (tmpL[0] > aMaxU) aMaxU = tmpL[0];
          if (tmpL[1] < aMinY) aMinY = tmpL[1]; if (tmpL[1] > aMaxY) aMaxY = tmpL[1];
          if (tmpL[2] < aMinW) aMinW = tmpL[2]; if (tmpL[2] > aMaxW) aMaxW = tmpL[2];
        }

        const { mean, axes } = principalAxes(restApt);
        // Ensure right-handed orthonormal basis `(axes[0] x axes[1]) . axes[2] > 0` so sheet normal `du x dv` always aligns with `+axes[2]`!
        const cx0 = axes[0][1] * axes[1][2] - axes[0][2] * axes[1][1];
        const cy0 = axes[0][2] * axes[1][0] - axes[0][0] * axes[1][2];
        const cz0 = axes[0][0] * axes[1][1] - axes[0][1] * axes[1][0];
        if (cx0 * axes[2][0] + cy0 * axes[2][1] + cz0 * axes[2][2] < 0) {
          axes[2] = [-axes[2][0], -axes[2][1], -axes[2][2]];
        }

        const mins = [Infinity, Infinity, Infinity];
        const maxs = [-Infinity, -Infinity, -Infinity];
        const proj = new Float32Array(posArr.length);
        for (let i = 0; i < restApt.length; i += 3) {
          const dx = restApt[i] - mean[0];
          const dy = restApt[i + 1] - mean[1];
          const dz = restApt[i + 2] - mean[2];
          for (let a = 0; a < 3; a++) {
            const p = dx * axes[a][0] + dy * axes[a][1] + dz * axes[a][2];
            proj[i + a] = p;
            if (p < mins[a]) mins[a] = p;
            if (p > maxs[a]) maxs[a] = p;
          }
        }
        const exts = [Math.max(0.04, maxs[0] - mins[0]), Math.max(0.04, maxs[1] - mins[1]), Math.max(0.04, maxs[2] - mins[2])];
        const s2Mid = 0.5 * (mins[2] + maxs[2]);

        // TRUE SOFT-BODY CLOTH SHEET: 5x4 single-layer deformable mid-plane (20 cloth nodes) + dynamic per-node squish/puff thickness!
        // Because there is NO 2-layer rigid box truss, the pillow bends, folds 90°+, drapes over couch/bed edges, and pinches flat like real down!
        const NX = 5, NY = 4;
        const idx = (ix, iy) => ix * NY + iy;
        const pCur = [];
        const pPrev = [];
        const pRest = [];
        for (let ix = 0; ix < NX; ix++) {
          const fx = ix / (NX - 1);
          for (let iy = 0; iy < NY; iy++) {
            const fy = iy / (NY - 1);
            const s0 = mins[0] + fx * exts[0];
            const s1 = mins[1] + fy * exts[1];
            const px = mean[0] + s0 * axes[0][0] + s1 * axes[1][0] + s2Mid * axes[2][0];
            const py = mean[1] + s0 * axes[0][1] + s1 * axes[1][1] + s2Mid * axes[2][1];
            const pz = mean[2] + s0 * axes[0][2] + s1 * axes[1][2] + s2Mid * axes[2][2];
            pCur.push([px, py, pz]);
            pPrev.push([px, py, pz]);
            pRest.push([px, py, pz]);
          }
        }

        // Precompute bilinear cloth-sheet skinning coords `[cx, cy, u, v, zOff]` (exact bit-identical rest pose!)
        const skin = new Float32Array(vCount * 5);
        for (let vi = 0; vi < vCount; vi++) {
          const uAll = Math.max(0, Math.min(1, (proj[vi * 3] - mins[0]) / exts[0]));
          const vAll = Math.max(0, Math.min(1, (proj[vi * 3 + 1] - mins[1]) / exts[1]));
          const zOff = proj[vi * 3 + 2] - s2Mid;
          const cx = Math.min(NX - 2, Math.floor(uAll * (NX - 1)));
          const cy = Math.min(NY - 2, Math.floor(vAll * (NY - 1)));
          const u = uAll * (NX - 1) - cx;
          const v = vAll * (NY - 1) - cy;
          skin[vi * 5]     = cx;
          skin[vi * 5 + 1] = cy;
          skin[vi * 5 + 2] = u;
          skin[vi * 5 + 3] = v;
          skin[vi * 5 + 4] = zOff;
        }

        const isXp = (ent.name || '').includes('xp_pillow');
        // Firm, fully-stuffed, bouncy pillows: couch pillow (`isXp`) stays plump & springy with soft corner smush (never melts!);
        // bed pillows stay crisp medium-firm plump with gentle natural bend!
        const constraints = [];
        const addC = (a, b, stiffStretch, stiffComp, compFrac = 1.0) => {
          const pa = pRest[a], pb = pRest[b];
          const len = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
          constraints.push({ a, b, len, stiffStretch, stiffComp, compLen: len * compFrac });
        };
        const cEdgeS = isXp ? 0.96 : 0.94;
        const cEdgeC = isXp ? 0.92 : 0.80;
        const cEdgeF = isXp ? 0.98 : 0.96;
        const cDiagS = isXp ? 0.86 : 0.74;
        const cDiagC = isXp ? 0.82 : 0.62;
        const cDiagF = isXp ? 0.98 : 0.95;
        const cLoftS = isXp ? 0.68 : 0.40;
        const cLoftC = isXp ? 0.76 : 0.58;
        const cLoftF = isXp ? 0.98 : 0.95;
        for (let ix = 0; ix < NX; ix++) {
          for (let iy = 0; iy < NY; iy++) {
            if (ix + 1 < NX) addC(idx(ix, iy), idx(ix + 1, iy), cEdgeS, cEdgeC, cEdgeF);
            if (iy + 1 < NY) addC(idx(ix, iy), idx(ix, iy + 1), cEdgeS, cEdgeC, cEdgeF);
            if (ix + 1 < NX && iy + 1 < NY) {
              addC(idx(ix, iy), idx(ix + 1, iy + 1), cDiagS, cDiagC, cDiagF);
              addC(idx(ix + 1, iy), idx(ix, iy + 1), cDiagS, cDiagC, cDiagF);
            }
            if (ix + 2 < NX) addC(idx(ix, iy), idx(ix + 2, iy), cLoftS, cLoftC, cLoftF);
            if (iy + 2 < NY) addC(idx(ix, iy), idx(ix, iy + 2), cLoftS, cLoftC, cLoftF);
          }
        }

        const nP = NX * NY;
        const squish = new Float32Array(nP).fill(1.0);
        const lastNorms = new Array(nP);
        for (let k = 0; k < nP; k++) lastNorms[k] = [0, 1, 0];

        // Precompute each vertex's smooth rest normal in the rest cloth-sheet orthonormal frame `(e0, e1, e2)`
        // mapped to mesh-local space so `skinPillowMesh` rotates the original smooth normals with ZERO UV-seam faceting!
        const restNormArr = normArr.length === posArr.length ? new Float32Array(normArr) : new Float32Array(posArr.length);
        const curNormArr = new Float32Array(restNormArr);
        const restNormLocal = new Float32Array(posArr.length);
        const cmRest = new Array(nP);
        const tmpRW = new pc.Vec3();
        const tmpRM = new pc.Vec3();
        for (let k = 0; k < nP; k++) {
          l2w(pRest[k][0], pRest[k][1], pRest[k][2], tmpRW);
          invWorldMat.transformPoint(tmpRW, tmpRM);
          cmRest[k] = [tmpRM.x, tmpRM.y, tmpRM.z];
        }
        const computeNodeFrames = (cmPts) => {
          const fr = new Array(nP);
          for (let ix = 0; ix < NX; ix++) {
            const xm = ix > 0 ? ix - 1 : 0;
            const xp = ix + 1 < NX ? ix + 1 : NX - 1;
            for (let iy = 0; iy < NY; iy++) {
              const ym = iy > 0 ? iy - 1 : 0;
              const yp = iy + 1 < NY ? iy + 1 : NY - 1;
              const pXm = cmPts[xm * NY + iy], pXp = cmPts[xp * NY + iy];
              const pYm = cmPts[ix * NY + ym], pYp = cmPts[ix * NY + yp];
              let ux = pXp[0] - pXm[0], uy = pXp[1] - pXm[1], uz = pXp[2] - pXm[2];
              const uLen = Math.hypot(ux, uy, uz) || 1.0;
              ux /= uLen; uy /= uLen; uz /= uLen;
              const dvx = pYp[0] - pYm[0], dvy = pYp[1] - pYm[1], dvz = pYp[2] - pYm[2];
              let nx = uy * dvz - uz * dvy;
              let ny = uz * dvx - ux * dvz;
              let nz = ux * dvy - uy * dvx;
              const nLen = Math.hypot(nx, ny, nz);
              const k = ix * NY + iy;
              if (nLen > 1e-6) {
                nx /= nLen; ny /= nLen; nz /= nLen;
              } else {
                nx = lastNorms[k][0]; ny = lastNorms[k][1]; nz = lastNorms[k][2];
              }
              // Orthonormal bitangent `v = n x u`
              const vx = ny * uz - nz * uy;
              const vy = nz * ux - nx * uz;
              const vz = nx * uy - ny * ux;
              fr[k] = [ux, uy, uz, vx, vy, vz, nx, ny, nz];
            }
          }
          return fr;
        };
        const restFrames = computeNodeFrames(cmRest);
        for (let vi = 0; vi < vCount; vi++) {
          const cx = skin[vi * 5] | 0;
          const cy = skin[vi * 5 + 1] | 0;
          const u = skin[vi * 5 + 2];
          const v = skin[vi * 5 + 3];
          const iu = 1 - u, iv = 1 - v;
          const w00 = iu * iv, w01 = iu * v, w10 = u * iv, w11 = u * v;
          const f00 = restFrames[cx * NY + cy], f01 = restFrames[cx * NY + cy + 1];
          const f10 = restFrames[(cx + 1) * NY + cy], f11 = restFrames[(cx + 1) * NY + cy + 1];
          let ux = f00[0] * w00 + f01[0] * w01 + f10[0] * w10 + f11[0] * w11;
          let uy = f00[1] * w00 + f01[1] * w01 + f10[1] * w10 + f11[1] * w11;
          let uz = f00[2] * w00 + f01[2] * w01 + f10[2] * w10 + f11[2] * w11;
          const ul = Math.hypot(ux, uy, uz) || 1.0; ux /= ul; uy /= ul; uz /= ul;
          let nx = f00[6] * w00 + f01[6] * w01 + f10[6] * w10 + f11[6] * w11;
          let ny = f00[7] * w00 + f01[7] * w01 + f10[7] * w10 + f11[7] * w11;
          let nz = f00[8] * w00 + f01[8] * w01 + f10[8] * w10 + f11[8] * w11;
          const nl = Math.hypot(nx, ny, nz) || 1.0; nx /= nl; ny /= nl; nz /= nl;
          const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
          const rnx = restNormArr[vi * 3], rny = restNormArr[vi * 3 + 1], rnz = restNormArr[vi * 3 + 2];
          restNormLocal[vi * 3]     = rnx * ux + rny * uy + rnz * uz;
          restNormLocal[vi * 3 + 1] = rnx * vx + rny * vy + rnz * vz;
          restNormLocal[vi * 3 + 2] = rnx * nx + rny * ny + rnz * nz;
        }

        // Prebuild the 24 mid-sheet collision triangles (`(NX-1)*(NY-1)*2`) for watertight pillow-vs-pillow stacking!
        const sheetTris = [];
        for (let ix = 0; ix < NX - 1; ix++) {
          for (let iy = 0; iy < NY - 1; iy++) {
            const i00 = ix * NY + iy;
            const i01 = i00 + 1;
            const i10 = (ix + 1) * NY + iy;
            const i11 = i10 + 1;
            sheetTris.push([i00, i10, i11], [i00, i11, i01]);
          }
        }

        pillows.push({
          name: ent.name,
          isXp,
          bounce: isXp ? 0.28 : 0.18,
          label: isXp ? 'click / G · pick up couch pillow' : 'click / G · pick up bed pillow',
          shortName: isXp ? 'couch pillow' : 'bed pillow',
          mesh,
          worldMat,
          invWorldMat,
          restPos: new Float32Array(posArr),
          curPos: new Float32Array(posArr),
          restNorm: restNormArr,
          curNorm: curNormArr,
          restNormLocal,
          indices: idxArr.length >= 3 ? new Uint32Array(idxArr) : null,
          vCount,
          skin,
          pCur,
          pPrev,
          pRest,
          squish,
          lastNorms,
          sheetTris,
          nP,
          NX, NY,
          constraints,
          spawnAabb: [aMinU, aMinY, aMinW, aMaxU, aMaxY, aMaxW],
          curMin: [aMinU, aMinY, aMinW],
          curMax: [aMaxU, aMaxY, aMaxW],
          centerL: [mean[0], mean[1], mean[2]],
          centerW: l2w(mean[0], mean[1], mean[2], new pc.Vec3()),
          awake: false,
          moved: false,
          stillTime: 0,
          lastFoleyMs: 0,
          halfThick: Math.max(0.052, exts[2] * 0.46),
        });
      }
    }
  }

  const walkPil = (node) => {
    const n = node.name || '';
    if (n.startsWith('soft_') && (n.includes('_pil_') || n.includes('xp_pillow'))) {
      registerPillowEntity(node);
    }
    for (const ch of node.children || []) walkPil(ch);
  };
  walkPil(rootEntity);

  // Filter out the 5 pillow spawn ghost AABBs from static collision boxes so thrown pillows never hit invisible ghosts!
  const staticBoxes = rawBoxes.filter((box) => {
    const [u0, y0, w0, u1, y1, w1] = box;
    const bw = u1 - u0, bh = y1 - y0, bd = w1 - w0;
    if (bw > 1.1 || bh > 0.7 || bd > 0.7) return true; // Keep all large furniture/walls/mattress/couch
    for (const pil of pillows) {
      const [pu0, py0, pw0, pu1, py1, pw1] = pil.spawnAabb;
      if (
        Math.abs(u0 - pu0) < 0.09 && Math.abs(u1 - pu1) < 0.09 &&
        Math.abs(y0 - py0) < 0.09 && Math.abs(y1 - py1) < 0.09 &&
        Math.abs(w0 - pw0) < 0.09 && Math.abs(w1 - pw1) < 0.09
      ) {
        return false;
      }
    }
    return true;
  });

  // Collision solver for a single Verlet particle `p` + `prev` in apartment local space
  function collideParticle(p, prev, r, bounce = 0.18) {
    let hit = false;
    let impactSpeed = 0;

    // 1) Floor & ceiling + apartment outer limits
    if (p[1] < r + 0.004) {
      const vy = p[1] - prev[1];
      if (vy < 0) impactSpeed = Math.max(impactSpeed, -vy);
      p[1] = r + 0.004;
      prev[1] = p[1] + vy * bounce;
      // Cloth floor friction
      prev[0] = p[0] - (p[0] - prev[0]) * 0.72;
      prev[2] = p[2] - (p[2] - prev[2]) * 0.72;
      hit = true;
    } else if (p[1] > boundsL.max[1] - r) {
      p[1] = boundsL.max[1] - r;
      prev[1] = p[1];
      hit = true;
    }
    if (p[0] < boundsL.min[0] + r) { p[0] = boundsL.min[0] + r; prev[0] = p[0]; hit = true; }
    if (p[0] > boundsL.max[0] - r) { p[0] = boundsL.max[0] - r; prev[0] = p[0]; hit = true; }
    if (p[2] < boundsL.min[2] + r) { p[2] = boundsL.min[2] + r; prev[2] = p[2]; hit = true; }
    if (p[2] > boundsL.max[2] - r) { p[2] = boundsL.max[2] - r; prev[2] = p[2]; hit = true; }

    // 2) All static apartment AABBs (walls, bed mattress, walnut headboard, couch seats/back/arms, coffee table, etc.)
    const r2 = r * r;
    for (let bi = 0; bi < staticBoxes.length; bi++) {
      const b = staticBoxes[bi];
      if (p[0] + r < b[0] || p[0] - r > b[3] || p[1] + r < b[1] || p[1] - r > b[4] || p[2] + r < b[2] || p[2] - r > b[5]) continue;
      const cx = Math.max(b[0], Math.min(p[0], b[3]));
      const cy = Math.max(b[1], Math.min(p[1], b[4]));
      const cz = Math.max(b[2], Math.min(p[2], b[5]));
      const dx = p[0] - cx, dy = p[1] - cy, dz = p[2] - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) continue;
      let nx = 0, ny = 0, nz = 0, pen = 0;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        nx = dx / d; ny = dy / d; nz = dz / d; pen = r - d;
      } else {
        const dl = p[0] - b[0], dr = b[3] - p[0];
        const db = p[1] - b[1], dt = b[4] - p[1];
        const dn = p[2] - b[2], ds = b[5] - p[2];
        const m = Math.min(dl, dr, db, dt, dn, ds);
        if (m === dt) { ny = 1; pen = dt + r; }
        else if (m === db) { ny = -1; pen = db + r; }
        else if (m === dl) { nx = -1; pen = dl + r; }
        else if (m === dr) { nx = 1; pen = dr + r; }
        else if (m === dn) { nz = -1; pen = dn + r; }
        else { nz = 1; pen = ds + r; }
      }
      const vx = p[0] - prev[0], vy = p[1] - prev[1], vz = p[2] - prev[2];
      const vn = vx * nx + vy * ny + vz * nz;
      if (vn < 0) impactSpeed = Math.max(impactSpeed, -vn);
      p[0] += nx * (pen + 1e-4);
      p[1] += ny * (pen + 1e-4);
      p[2] += nz * (pen + 1e-4);
      // Plump bouncy restitution & cloth friction on furniture/walls
      const tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz;
      const newVn = vn < 0 ? -vn * bounce : vn;
      prev[0] = p[0] - (tx * 0.75 + nx * newVn);
      prev[1] = p[1] - (ty * 0.75 + ny * newVn);
      prev[2] = p[2] - (tz * 0.75 + nz * newVn);
      hit = true;
    }

    // 3) Angled OBBs (TV console, angled chairs, etc.)
    for (let oi = 0; oi < obbs.length; oi++) {
      const [ocx, oy0, ocz, hx, oy1, hz, cosA, sinA] = obbs[oi];
      if (p[1] + r < oy0 || p[1] - r > oy1) continue;
      const rx = p[0] - ocx, rz = p[2] - ocz;
      const lx = cosA * rx - sinA * rz;
      const lz = sinA * rx + cosA * rz;
      const qx = Math.max(-hx, Math.min(lx, hx));
      const qy = Math.max(oy0, Math.min(p[1], oy1));
      const qz = Math.max(-hz, Math.min(lz, hz));
      const dx = lx - qx, dy = p[1] - qy, dz = lz - qz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) continue;
      let lnx = 0, lny = 0, lnz = 0, pen = 0;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2);
        lnx = dx / d; lny = dy / d; lnz = dz / d; pen = r - d;
      } else {
        lny = 1; pen = (oy1 - p[1]) + r;
      }
      const nx = cosA * lnx + sinA * lnz;
      const ny = lny;
      const nz = -sinA * lnx + cosA * lnz;
      const vx = p[0] - prev[0], vy = p[1] - prev[1], vz = p[2] - prev[2];
      const vn = vx * nx + vy * ny + vz * nz;
      if (vn < 0) impactSpeed = Math.max(impactSpeed, -vn);
      p[0] += nx * (pen + 1e-4);
      p[1] += ny * (pen + 1e-4);
      p[2] += nz * (pen + 1e-4);
      const tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz;
      const newVn = vn < 0 ? -vn * bounce : vn;
      prev[0] = p[0] - (tx * 0.75 + nx * newVn);
      prev[1] = p[1] - (ty * 0.75 + ny * newVn);
      prev[2] = p[2] - (tz * 0.75 + nz * newVn);
      hit = true;
    }

    return { hit, impactSpeed };
  }

  function skinPillowMesh(pil) {
    const p = pil.pCur;
    const sk = pil.skin;
    const cur = pil.curPos;
    const sqArr = pil.squish;
    const vCount = pil.vCount;
    const nP = pil.nP;
    const NX = pil.NX, NY = pil.NY;
    const tmpW = new pc.Vec3();
    const tmpM = new pc.Vec3();

    // 1) Pre-convert all 20 cloth sheet nodes from apartment local space -> mesh local space
    const cm = new Array(nP);
    for (let k = 0; k < nP; k++) {
      l2w(p[k][0], p[k][1], p[k][2], tmpW);
      pil.invWorldMat.transformPoint(tmpW, tmpM);
      cm[k] = [tmpM.x, tmpM.y, tmpM.z];
    }

    // 2) Compute smooth outward cloth surface frames `(u_tan, v_tan, n)` at every grid node:
    //    - `nmOff[k]` is the EXACT 1-meter outward normal vector transformed into mesh-local space via `invWorldMat.transformVector`,
    //      which preserves true physical pillow loft under KHR_mesh_quantization (meshopt) instead of deflating by ~32,767x!
    const nm = new Array(nP);
    const nmOff = new Array(nP);
    const um = new Array(nP);
    for (let ix = 0; ix < NX; ix++) {
      const xm = ix > 0 ? ix - 1 : 0;
      const xp = ix + 1 < NX ? ix + 1 : NX - 1;
      for (let iy = 0; iy < NY; iy++) {
        const ym = iy > 0 ? iy - 1 : 0;
        const yp = iy + 1 < NY ? iy + 1 : NY - 1;
        const k = ix * NY + iy;

        // 2a) True isotropic apartment-meter cloth normal -> mesh-local 1m displacement vector (`nmOff[k]`)
        const aXm = p[xm * NY + iy], aXp = p[xp * NY + iy];
        const aYm = p[ix * NY + ym], aYp = p[ix * NY + yp];
        const aux = aXp[0] - aXm[0], auy = aXp[1] - aXm[1], auz = aXp[2] - aXm[2];
        const avx = aYp[0] - aYm[0], avy = aYp[1] - aYm[1], avz = aYp[2] - aYm[2];
        let anx = auy * avz - auz * avy;
        let any = auz * avx - aux * avz;
        let anz = aux * avy - auy * avx;
        const anLen = Math.hypot(anx, any, anz);
        if (anLen > 1e-6) {
          anx /= anLen; any /= anLen; anz /= anLen;
          l2w(anx, any, anz, tmpW);
          pil.invWorldMat.transformVector(tmpW, tmpM);
          nmOff[k] = [tmpM.x, tmpM.y, tmpM.z];
          if (!pil.lastNormsOff) pil.lastNormsOff = new Array(nP);
          pil.lastNormsOff[k] = nmOff[k];
        } else {
          nmOff[k] = (pil.lastNormsOff && pil.lastNormsOff[k]) || [0, 0, 0];
        }

        // 2b) Unit mesh-local tangent/normal frame for smooth UV-seam-preserving shading normals
        const pXm = cm[xm * NY + iy], pXp = cm[xp * NY + iy];
        const pYm = cm[ix * NY + ym], pYp = cm[ix * NY + yp];
        let dux = pXp[0] - pXm[0], duy = pXp[1] - pXm[1], duz = pXp[2] - pXm[2];
        const uLen = Math.hypot(dux, duy, duz) || 1.0;
        dux /= uLen; duy /= uLen; duz /= uLen;
        const dvx = pYp[0] - pYm[0], dvy = pYp[1] - pYm[1], dvz = pYp[2] - pYm[2];
        let nx = duy * dvz - duz * dvy;
        let ny = duz * dvx - dux * dvz;
        let nz = dux * dvy - duy * dvx;
        const nLen = Math.hypot(nx, ny, nz);
        um[k] = [dux, duy, duz];
        if (nLen > 1e-6) {
          nx /= nLen; ny /= nLen; nz /= nLen;
          nm[k] = [nx, ny, nz];
          pil.lastNorms[k][0] = nx; pil.lastNorms[k][1] = ny; pil.lastNorms[k][2] = nz;
        } else {
          nm[k] = pil.lastNorms[k];
        }
      }
    }

    // 3) Bilinear cloth mid-surface + smoothly rotated plush volume & smooth UV-seam-preserving normals!
    const curN = pil.curNorm;
    const rNL = pil.restNormLocal;
    for (let vi = 0; vi < vCount; vi++) {
      const cx = sk[vi * 5] | 0;
      const cy = sk[vi * 5 + 1] | 0;
      const u = sk[vi * 5 + 2];
      const v = sk[vi * 5 + 3];
      const zOff = sk[vi * 5 + 4];
      const iu = 1 - u, iv = 1 - v;
      const w00 = iu * iv, w01 = iu * v, w10 = u * iv, w11 = u * v;
      const i00 = cx * NY + cy;
      const i01 = i00 + 1;
      const i10 = (cx + 1) * NY + cy;
      const i11 = i10 + 1;

      const p00 = cm[i00], p01 = cm[i01], p10 = cm[i10], p11 = cm[i11];
      const mx = p00[0] * w00 + p01[0] * w01 + p10[0] * w10 + p11[0] * w11;
      const my = p00[1] * w00 + p01[1] * w01 + p10[1] * w10 + p11[1] * w11;
      const mz = p00[2] * w00 + p01[2] * w01 + p10[2] * w10 + p11[2] * w11;

      const o00 = nmOff[i00], o01 = nmOff[i01], o10 = nmOff[i10], o11 = nmOff[i11];
      const ox = o00[0] * w00 + o01[0] * w01 + o10[0] * w10 + o11[0] * w11;
      const oy = o00[1] * w00 + o01[1] * w01 + o10[1] * w10 + o11[1] * w11;
      const oz = o00[2] * w00 + o01[2] * w01 + o10[2] * w10 + o11[2] * w11;
      const sq = sqArr[i00] * w00 + sqArr[i01] * w01 + sqArr[i10] * w10 + sqArr[i11] * w11;
      const ext = zOff * sq;

      cur[vi * 3]     = mx + ox * ext;
      cur[vi * 3 + 1] = my + oy * ext;
      cur[vi * 3 + 2] = mz + oz * ext;

      const n00 = nm[i00], n01 = nm[i01], n10 = nm[i10], n11 = nm[i11];
      let nx = n00[0] * w00 + n01[0] * w01 + n10[0] * w10 + n11[0] * w11;
      let ny = n00[1] * w00 + n01[1] * w01 + n10[1] * w10 + n11[1] * w11;
      let nz = n00[2] * w00 + n01[2] * w01 + n10[2] * w10 + n11[2] * w11;
      const nLen = Math.hypot(nx, ny, nz) || 1.0;
      nx /= nLen; ny /= nLen; nz /= nLen;

      // Rotate original smooth studio normal into deformed local cell frame (eliminates faceted UV-seam creases!)
      const u00 = um[i00], u01 = um[i01], u10 = um[i10], u11 = um[i11];
      let ux = u00[0] * w00 + u01[0] * w01 + u10[0] * w10 + u11[0] * w11;
      let uy = u00[1] * w00 + u01[1] * w01 + u10[1] * w10 + u11[1] * w11;
      let uz = u00[2] * w00 + u01[2] * w01 + u10[2] * w10 + u11[2] * w11;
      const dotUN = ux * nx + uy * ny + uz * nz;
      ux -= dotUN * nx; uy -= dotUN * ny; uz -= dotUN * nz;
      const uLen = Math.hypot(ux, uy, uz) || 1.0;
      ux /= uLen; uy /= uLen; uz /= uLen;
      const vx = ny * uz - nz * uy;
      const vy = nz * ux - nx * uz;
      const vz = nx * uy - ny * ux;
      const lu = rNL[vi * 3], lv = rNL[vi * 3 + 1], ln = rNL[vi * 3 + 2];
      curN[vi * 3]     = lu * ux + lv * vx + ln * nx;
      curN[vi * 3 + 1] = lu * uy + lv * vy + ln * ny;
      curN[vi * 3 + 2] = lu * uz + lv * vz + ln * nz;
    }

    writeDeformableMesh(pil.mesh, cur, curN);
  }

  function updateBounds(pil) {
    let mnU = Infinity, mnY = Infinity, mnW = Infinity;
    let mxU = -Infinity, mxY = -Infinity, mxW = -Infinity;
    let su = 0, sy = 0, sw = 0;
    const nP = pil.nP;
    for (let k = 0; k < nP; k++) {
      const pk = pil.pCur[k];
      if (pk[0] < mnU) mnU = pk[0]; if (pk[0] > mxU) mxU = pk[0];
      if (pk[1] < mnY) mnY = pk[1]; if (pk[1] > mxY) mxY = pk[1];
      if (pk[2] < mnW) mnW = pk[2]; if (pk[2] > mxW) mxW = pk[2];
      su += pk[0]; sy += pk[1]; sw += pk[2];
    }
    const pad = pil.halfThick || 0.04;
    pil.curMin[0] = mnU - pad; pil.curMin[1] = mnY - pad; pil.curMin[2] = mnW - pad;
    pil.curMax[0] = mxU + pad; pil.curMax[1] = mxY + pad; pil.curMax[2] = mxW + pad;
    pil.centerL[0] = su / nP; pil.centerL[1] = sy / nP; pil.centerL[2] = sw / nP;
    l2w(pil.centerL[0], pil.centerL[1], pil.centerL[2], pil.centerW);
  }

  // Active grab state (works for both mouse drag AND mid-flight drone carry!)
  let grab = null; // { pil, mode: 'cursor'|'drone', dist, targetL: [u,y,w], prevTargetL: [u,y,w], velL: [u,y,w], pins: [{ idx, off }] }
  const tmpRayO = new pc.Vec3();
  const tmpRayT = new pc.Vec3();
  const tmpRayD = new pc.Vec3();

  function pickPillowByRay(originW, dirW) {
    const oL = [0, 0, 0], dL = [0, 0, 0];
    w2l(originW.x, originW.y, originW.z, oL);
    w2l(dirW.x, dirW.y, dirW.z, dL);
    let best = null;
    let bestT = Infinity;
    for (const pil of pillows) {
      let tmin = -Infinity, tmax = Infinity;
      // Generous HL2 pickup halo (especially on the couch throw pillow so it's effortless to grab!)
      const pad = pil.isXp ? 0.14 : 0.08;
      for (let a = 0; a < 3; a++) {
        const mn = pil.curMin[a] - pad, mx = pil.curMax[a] + pad;
        if (Math.abs(dL[a]) < 1e-6) {
          if (oL[a] < mn || oL[a] > mx) { tmin = 1; tmax = -1; break; }
        } else {
          let t1 = (mn - oL[a]) / dL[a];
          let t2 = (mx - oL[a]) / dL[a];
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          if (t1 > tmin) tmin = t1;
          if (t2 < tmax) tmax = t2;
        }
      }
      if (tmin <= tmax && tmax >= 0.10) {
        const t = tmin >= 0.10 ? tmin : tmax;
        if (t < bestT && t <= 2.15) {
          bestT = t;
          best = {
            id: 'pillow',
            pil,
            dist: t,
            hitL: [oL[0] + dL[0] * t, oL[1] + dL[1] * t, oL[2] + dL[2] * t],
            label: pil.label,
          };
        }
      }
    }
    return best;
  }

  function screenToRay(clientX, clientY) {
    const rect = app.graphicsDevice.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    cameraEntity.camera.screenToWorld(sx, sy, cameraEntity.camera.nearClip, tmpRayO);
    cameraEntity.camera.screenToWorld(sx, sy, cameraEntity.camera.nearClip + 2.0, tmpRayT);
    tmpRayD.sub2(tmpRayT, tmpRayO).normalize();
    return { origin: cameraEntity.getPosition(), dir: tmpRayD };
  }

  function clampTargetOutsideSolids(tL) {
    // Keep cursor/drone target gently outside apartment walls & solid furniture so dragging never jams a pillow!
    tL[0] = Math.max(boundsL.min[0] + 0.16, Math.min(boundsL.max[0] - 0.16, tL[0]));
    tL[1] = Math.max(0.16, Math.min(boundsL.max[1] - 0.20, tL[1]));
    tL[2] = Math.max(boundsL.min[2] + 0.16, Math.min(boundsL.max[2] - 0.16, tL[2]));
    const r = 0.08;
    const r2 = r * r;
    for (let bi = 0; bi < staticBoxes.length; bi++) {
      const b = staticBoxes[bi];
      if (tL[0] + r < b[0] || tL[0] - r > b[3] || tL[1] + r < b[1] || tL[1] - r > b[4] || tL[2] + r < b[2] || tL[2] - r > b[5]) continue;
      const cx = Math.max(b[0], Math.min(tL[0], b[3]));
      const cy = Math.max(b[1], Math.min(tL[1], b[4]));
      const cz = Math.max(b[2], Math.min(tL[2], b[5]));
      const dx = tL[0] - cx, dy = tL[1] - cy, dz = tL[2] - cz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = r - d;
        tL[0] += (dx / d) * push;
        tL[1] += (dy / d) * push;
        tL[2] += (dz / d) * push;
      } else {
        tL[1] = Math.min(boundsL.max[1] - 0.20, b[4] + r);
      }
    }
  }

  function beginGrab(hit) {
    if (!hit || !hit.pil) return null;
    const pil = hit.pil;
    pil.awake = true;
    pil.moved = true;
    pil.stillTime = 0;

    // Half-Life 2 style clean center hold: anchor the central 4 cloth nodes (`ix = 1..2, iy = 1..2` of 5x4)
    // with their natural relative offsets so the pillow floats plumply in front of you — no fiddly single-dot grabbing!
    const anchorIdxs = [
      1 * pil.NY + 1, 1 * pil.NY + 2,
      2 * pil.NY + 1, 2 * pil.NY + 2,
      3 * pil.NY + 1, 3 * pil.NY + 2,
    ].filter((i) => i < pil.nP);
    let cx = 0, cy = 0, cz = 0;
    for (const i of anchorIdxs) {
      cx += pil.pCur[i][0]; cy += pil.pCur[i][1]; cz += pil.pCur[i][2];
    }
    cx /= anchorIdxs.length; cy /= anchorIdxs.length; cz /= anchorIdxs.length;
    const pins = anchorIdxs.map((pIdx) => {
      const pk = pil.pCur[pIdx];
      return {
        idx: pIdx,
        w: 1.0,
        off: [pk[0] - cx, pk[1] - cy, pk[2] - cz],
      };
    });

    const startL = [cx, cy, cz];
    grab = {
      pil,
      mode: 'carry',
      dist: 0.90,
      targetL: [...startL],
      smoothL: [...startL],
      prevTargetL: [...startL],
      velL: [0, 0, 0],
      pins,
    };
    sound.playFoley('pillow');
    return `holding ${pil.shortName} · left-click throw · right-click / G drop`;
  }

  function startDragScreen(clientX, clientY) {
    if (grab) return null;
    const { origin, dir } = screenToRay(clientX, clientY);
    const hit = pickPillowByRay(origin, dir);
    if (!hit) return null;
    return beginGrab(hit);
  }

  function moveDragScreen() {
    // HL2 carry mode tracks camera forward automatically every frame!
  }

  function adjustDragDist(delta) {
    if (!grab) return;
    grab.dist = Math.max(0.58, Math.min(2.2, grab.dist + delta));
  }

  function dropHeld(camVelW = null) {
    if (!grab) return null;
    const pil = grab.pil;
    const exL = [0, 0, 0];
    if (camVelW) w2l(camVelW.x * 0.3, camVelW.y * 0.2, camVelW.z * 0.3, exL);
    const subDt = 1 / 240;
    for (let k = 0; k < pil.nP; k++) {
      const p = pil.pCur[k], prev = pil.pPrev[k];
      prev[0] = p[0] - exL[0] * subDt;
      prev[1] = p[1] - exL[1] * subDt;
      prev[2] = p[2] - exL[2] * subDt;
    }
    pil.awake = true;
    pil.stillTime = 0;
    const msg = `dropped ${pil.shortName}`;
    grab = null;
    sound.playFoley('pillow');
    return msg;
  }

  function throwHeld(camVelW = null) {
    if (!grab) return null;
    const pil = grab.pil;
    const fwd = cameraEntity.forward;
    const throwW = new pc.Vec3(
      fwd.x * 4.5 + (camVelW ? camVelW.x * 0.45 : 0),
      fwd.y * 4.5 + 1.05 + (camVelW ? camVelW.y * 0.35 : 0),
      fwd.z * 4.5 + (camVelW ? camVelW.z * 0.45 : 0)
    );
    const exL = [0, 0, 0];
    w2l(throwW.x, throwW.y, throwW.z, exL);
    const spd = Math.hypot(exL[0], exL[1], exL[2]);
    if (spd > 6.0) {
      const sc = 6.0 / spd;
      exL[0] *= sc; exL[1] *= sc; exL[2] *= sc;
    }
    const subDt = 1 / 240;
    for (let k = 0; k < pil.nP; k++) {
      const p = pil.pCur[k], prev = pil.pPrev[k];
      prev[0] = p[0] - exL[0] * subDt;
      prev[1] = p[1] - exL[1] * subDt;
      prev[2] = p[2] - exL[2] * subDt;
    }
    pil.awake = true;
    pil.stillTime = 0;
    const msg = `threw ${pil.shortName}!`;
    grab = null;
    sound.playFoley('pillow');
    return msg;
  }

  function releaseDrag(extraVelW = null) {
    return dropHeld(extraVelW);
  }

  function toggleDroneCarry(camVelW) {
    if (grab) return throwHeld(camVelW);
    const hit = pickPillowByRay(cameraEntity.getPosition(), cameraEntity.forward);
    if (!hit) return null;
    return beginGrab(hit);
  }

  function resetAll() {
    grab = null;
    for (const pil of pillows) {
      for (let k = 0; k < pil.nP; k++) {
        pil.pCur[k][0] = pil.pPrev[k][0] = pil.pRest[k][0];
        pil.pCur[k][1] = pil.pPrev[k][1] = pil.pRest[k][1];
        pil.pCur[k][2] = pil.pPrev[k][2] = pil.pRest[k][2];
        pil.squish[k] = 1.0;
      }
      pil.curPos.set(pil.restPos);
      writeDeformableMesh(pil.mesh, pil.curPos, pil.restNorm.length === pil.curPos.length ? pil.restNorm : null);
      pil.awake = false;
      pil.moved = false;
      pil.stillTime = 0;
      updateBounds(pil);
    }
    return 'pillows reset';
  }

  function update(dt, camPosW, perfNow) {
    if (pillows.length === 0) return [];
    const safeDt = Math.min(dt, 0.033);

    // Half-Life 2 style smooth carry target right in front of the camera!
    if (grab) {
      const fwd = cameraEntity.forward;
      const txW = camPosW.x + fwd.x * grab.dist;
      const tyW = camPosW.y + fwd.y * grab.dist - 0.10;
      const tzW = camPosW.z + fwd.z * grab.dist;
      w2l(txW, tyW, tzW, grab.targetL);
      clampTargetOutsideSolids(grab.targetL);
      const alpha = Math.min(1, safeDt * 13.0);
      grab.smoothL[0] += (grab.targetL[0] - grab.smoothL[0]) * alpha;
      grab.smoothL[1] += (grab.targetL[1] - grab.smoothL[1]) * alpha;
      grab.smoothL[2] += (grab.targetL[2] - grab.smoothL[2]) * alpha;

      const invDt = 1 / Math.max(0.010, safeDt);
      const rawVx = Math.max(-6, Math.min(6, (grab.smoothL[0] - grab.prevTargetL[0]) * invDt));
      const rawVy = Math.max(-6, Math.min(6, (grab.smoothL[1] - grab.prevTargetL[1]) * invDt));
      const rawVz = Math.max(-6, Math.min(6, (grab.smoothL[2] - grab.prevTargetL[2]) * invDt));
      grab.velL[0] = grab.velL[0] * 0.65 + rawVx * 0.35;
      grab.velL[1] = grab.velL[1] * 0.65 + rawVy * 0.35;
      grab.velL[2] = grab.velL[2] * 0.65 + rawVz * 0.35;
      grab.prevTargetL[0] = grab.smoothL[0];
      grab.prevTargetL[1] = grab.smoothL[1];
      grab.prevTargetL[2] = grab.smoothL[2];
    }

    const subSteps = 4;
    const subDt = safeDt / subSteps;
    const gravY = -9.4 * subDt * subDt;
    const maxStep = 0.024;

    for (let s = 0; s < subSteps; s++) {
      // 1) Damped Verlet integration + soft corner-pinch spring grip
      for (const pil of pillows) {
        if (!pil.awake) continue;
        const isHeld = grab && grab.pil === pil;
        const damp = isHeld ? 0.968 : 0.985;
        for (let k = 0; k < pil.nP; k++) {
          const p = pil.pCur[k], prev = pil.pPrev[k];
          let vx = (p[0] - prev[0]) * damp;
          let vy = (p[1] - prev[1]) * damp;
          let vz = (p[2] - prev[2]) * damp;
          const vlen = Math.hypot(vx, vy, vz);
          if (vlen > maxStep) {
            const sc = maxStep / vlen;
            vx *= sc; vy *= sc; vz *= sc;
          }
          prev[0] = p[0]; prev[1] = p[1]; prev[2] = p[2];
          p[0] += vx;
          p[1] += vy + gravY;
          p[2] += vz;
        }
        if (isHeld) {
          for (const pin of grab.pins) {
            const p = pil.pCur[pin.idx];
            const tx = grab.smoothL[0] + pin.off[0];
            const ty = grab.smoothL[1] + pin.off[1];
            const tz = grab.smoothL[2] + pin.off[2];
            let dx = (tx - p[0]) * 0.42;
            let dy = (ty - p[1]) * 0.42;
            let dz = (tz - p[2]) * 0.42;
            const dl = Math.hypot(dx, dy, dz);
            if (dl > 0.026) {
              const sc = 0.026 / dl;
              dx *= sc; dy *= sc; dz *= sc;
            }
            p[0] += dx;
            p[1] += dy;
            p[2] += dz;
          }
        }
      }

      // 2) Asymmetric Cloth Constraints (resists tearing on stretch, bends & folds freely on compression!)
      for (let it = 0; it < 3; it++) {
        for (const pil of pillows) {
          if (!pil.awake) continue;
          const cs = pil.constraints;
          const p = pil.pCur;
          for (let ci = 0; ci < cs.length; ci++) {
            const c = cs[ci];
            const pa = p[c.a], pb = p[c.b];
            const dx = pb[0] - pa[0], dy = pb[1] - pa[1], dz = pb[2] - pa[2];
            const d = Math.hypot(dx, dy, dz);
            if (d < 1e-6) continue;
            let corr = 0;
            if (d > c.len && c.stiffStretch > 0) {
              corr = ((d - c.len) / d) * 0.46 * c.stiffStretch;
            } else if (d < c.compLen && c.stiffComp > 0) {
              corr = ((d - c.compLen) / d) * 0.46 * c.stiffComp;
            } else {
              continue;
            }
            const cx = dx * corr, cy = dy * corr, cz = dz * corr;
            pa[0] += cx; pa[1] += cy; pa[2] += cz;
            pb[0] -= cx; pb[1] -= cy; pb[2] -= cz;
          }
        }
      }

      // 3) Apartment collisions (with bouncy restitution & gentle corner smush!)
      for (const pil of pillows) {
        if (!pil.awake) continue;
        const isHeld = grab && grab.pil === pil;
        let maxImp = 0;
        const minImpactSq = pil.isXp ? 0.80 : 0.74;
        const restSq = pil.isXp ? 0.94 : 0.91;
        for (let k = 0; k < pil.nP; k++) {
          const colR = Math.max(0.025, pil.halfThick * pil.squish[k]);
          const res = collideParticle(pil.pCur[k], pil.pPrev[k], colR, pil.bounce);
          if (res.impactSpeed > maxImp) maxImp = res.impactSpeed;
          if (res.impactSpeed > 0.0014) {
            pil.squish[k] = Math.max(minImpactSq, pil.squish[k] - res.impactSpeed * 11.0);
          }
          // Subtle bouncy cushion give: corners smush gently on impact, core stays plump & rebounds quickly!
          let targetSq = 1.0;
          if (!isHeld && res.hit) targetSq = restSq;
          pil.squish[k] += (targetSq - pil.squish[k]) * Math.min(1, subDt * 9.0);
        }
        if (maxImp / subDt > 1.2 && perfNow - pil.lastFoleyMs > 200) {
          pil.lastFoleyMs = perfNow;
          sound.playFoley('pillow');
        }
      }
      // 4) Continuous Triangle-Sheet Pillow-vs-Pillow Stacking Collision (ZERO fishnet gaps or melting!)
      const closestPtOnTri = (p, a, b, c, out) => {
        const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
        const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
        const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
        const d1 = abx * apx + aby * apy + abz * apz;
        const d2 = acx * apx + acy * apy + acz * apz;
        if (d1 <= 0 && d2 <= 0) { out[0] = a[0]; out[1] = a[1]; out[2] = a[2]; out[3] = 1; out[4] = 0; out[5] = 0; return; }
        const bpx = p[0] - b[0], bpy = p[1] - b[1], bpz = p[2] - b[2];
        const d3 = abx * bpx + aby * bpy + abz * bpz;
        const d4 = acx * bpx + acy * bpy + acz * bpz;
        if (d3 >= 0 && d4 <= d3) { out[0] = b[0]; out[1] = b[1]; out[2] = b[2]; out[3] = 0; out[4] = 1; out[5] = 0; return; }
        const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) {
          const v = d1 / (d1 - d3);
          out[0] = a[0] + v * abx; out[1] = a[1] + v * aby; out[2] = a[2] + v * abz;
          out[3] = 1 - v; out[4] = v; out[5] = 0; return;
        }
        const cpx = p[0] - c[0], cpy = p[1] - c[1], cpz = p[2] - c[2];
        const d5 = abx * cpx + aby * cpy + abz * cpz;
        const d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = 0; out[4] = 0; out[5] = 1; return; }
        const vb = d5 * d2 - d1 * d6;
        if (vb <= 0 && d2 >= 0 && d6 <= 0) {
          const w = d2 / (d2 - d6);
          out[0] = a[0] + w * acx; out[1] = a[1] + w * acy; out[2] = a[2] + w * acz;
          out[3] = 1 - w; out[4] = 0; out[5] = w; return;
        }
        const va = d3 * d6 - d5 * d4;
        if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
          const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
          out[0] = b[0] + w * (c[0] - b[0]); out[1] = b[1] + w * (c[1] - b[1]); out[2] = b[2] + w * (c[2] - b[2]);
          out[3] = 0; out[4] = 1 - w; out[5] = w; return;
        }
        const denom = 1.0 / (va + vb + vc);
        const v = vb * denom, w = vc * denom, u = 1.0 - v - w;
        out[0] = a[0] + abx * v + acx * w;
        out[1] = a[1] + aby * v + acy * w;
        out[2] = a[2] + abz * v + acz * w;
        out[3] = u; out[4] = v; out[5] = w;
      };
      const triOut = [0, 0, 0, 0, 0, 0];
      const resolveNodesVsSheet = (src, dst, minDist) => {
        const minD2 = minDist * minDist;
        const tris = dst.sheetTris;
        const srcHeld = grab && grab.pil === src;
        const dstHeld = grab && grab.pil === dst;
        for (let k = 0; k < src.nP; k++) {
          const p = src.pCur[k];
          const prev = src.pPrev[k];
          let bestD2 = minD2;
          let bestTi = -1;
          let bx = 0, by = 0, bz = 0, bw0 = 0, bw1 = 0, bw2 = 0;
          for (let ti = 0; ti < tris.length; ti++) {
            const tri = tris[ti];
            closestPtOnTri(p, dst.pCur[tri[0]], dst.pCur[tri[1]], dst.pCur[tri[2]], triOut);
            const dx = p[0] - triOut[0], dy = p[1] - triOut[1], dz = p[2] - triOut[2];
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestTi = ti;
              bx = triOut[0]; by = triOut[1]; bz = triOut[2];
              bw0 = triOut[3]; bw1 = triOut[4]; bw2 = triOut[5];
            }
          }
          if (bestTi < 0) continue;
          let dx = p[0] - bx, dy = p[1] - by, dz = p[2] - bz;
          let d = Math.sqrt(bestD2);
          let nx, ny, nz;
          if (d > 1e-5) {
            nx = dx / d; ny = dy / d; nz = dz / d;
          } else {
            nx = 0; ny = 1; nz = 0; d = 0;
          }
          const pen = minDist - d;
          const tri = tris[bestTi];
          const t0 = dst.pCur[tri[0]], t1 = dst.pCur[tri[1]], t2 = dst.pCur[tri[2]];
          if (src.awake && dst.awake && !srcHeld && !dstHeld) {
            const pushS = pen * 0.46;
            const pushD = pen * 0.46;
            p[0] += nx * pushS; p[1] += ny * pushS; p[2] += nz * pushS;
            t0[0] -= nx * pushD * bw0; t0[1] -= ny * pushD * bw0; t0[2] -= nz * pushD * bw0;
            t1[0] -= nx * pushD * bw1; t1[1] -= ny * pushD * bw1; t1[2] -= nz * pushD * bw1;
            t2[0] -= nx * pushD * bw2; t2[1] -= ny * pushD * bw2; t2[2] -= nz * pushD * bw2;
          } else if (src.awake) {
            const push = pen * 0.82;
            p[0] += nx * push; p[1] += ny * push; p[2] += nz * push;
            if (pen > 0.028 && !srcHeld && !dst.awake) {
              // Wake bottom pillow only on noticeable impact so resting piles stay rock-solid!
              const spd = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
              if (spd > 0.004) { dst.awake = true; dst.moved = true; dst.stillTime = 0; }
            }
          }
          // Cloth-on-cloth friction so stacked pillows rest cleanly without sliding or jittering
          const vx = p[0] - prev[0], vy = p[1] - prev[1], vz = p[2] - prev[2];
          const vn = vx * nx + vy * ny + vz * nz;
          const tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz;
          const newVn = vn < 0 ? -vn * 0.10 : vn * 0.85;
          prev[0] = p[0] - (tx * 0.80 + nx * newVn);
          prev[1] = p[1] - (ty * 0.80 + ny * newVn);
          prev[2] = p[2] - (tz * 0.80 + nz * newVn);
        }
      };

      for (let i = 0; i < pillows.length; i++) {
        const a = pillows[i];
        for (let j = i + 1; j < pillows.length; j++) {
          const b = pillows[j];
          if (!a.awake && !b.awake) continue;
          const minDist = Math.max(0.115, (a.halfThick + b.halfThick) * 1.02);
          // Fast AABB reject before testing 24 mid-sheet triangles
          if (
            a.curMax[0] + minDist < b.curMin[0] || a.curMin[0] - minDist > b.curMax[0] ||
            a.curMax[1] + minDist < b.curMin[1] || a.curMin[1] - minDist > b.curMax[1] ||
            a.curMax[2] + minDist < b.curMin[2] || a.curMin[2] - minDist > b.curMax[2]
          ) continue;
          if (a.awake) resolveNodesVsSheet(a, b, minDist);
          if (b.awake) resolveNodesVsSheet(b, a, minDist);
        }
      }
    }

    // Update bounds, auto-sleep check & skin meshes
    const activeWeightsW = [];
    for (const pil of pillows) {
      if (pil.moved) activeWeightsW.push(pil.centerW);
      if (!pil.awake) continue;
      updateBounds(pil);
      skinPillowMesh(pil);

      if (!grab || grab.pil !== pil) {
        let maxSpd = 0;
        for (let k = 0; k < pil.nP; k++) {
          const p = pil.pCur[k], prev = pil.pPrev[k];
          const sp = Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) / subDt;
          if (sp > maxSpd) maxSpd = sp;
        }
        if (maxSpd < 0.030) {
          pil.stillTime += safeDt;
          if (pil.stillTime > 1.0) pil.awake = false;
        } else {
          pil.stillTime = 0;
        }
      }
    }
    return activeWeightsW;
  }

  return {
    pickPillowByRay,
    beginGrab,
    startDragScreen,
    moveDragScreen,
    adjustDragDist,
    releaseDrag,
    dropHeld,
    throwHeld,
    toggleDroneCarry,
    resetAll,
    isDragging: () => Boolean(grab),
    getHeldLabel: () => (grab ? `holding ${grab.pil.shortName} · left-click throw · right-click / G drop` : null),
    getBedWeights: () => {
      const out = [];
      for (const pil of pillows) {
        if (grab && grab.pil === pil) continue;
        const c = pil.centerL;
        if (c[0] >= 5.60 && c[0] <= 7.50 && c[2] >= -0.72 && c[2] <= 1.56 && c[1] >= 0.48 && c[1] <= 0.92) {
          out.push({ u: c[0], w: c[2], r: 0.42, depth: pil.moved ? 0.036 : 0.014 });
        }
      }
      return out;
    },
    update,
    count: () => pillows.length,
  };
}

// =============================================================================
// 6c2. LIVE SOFT-BODY BED & SCULPTED BLANKET INDENTATION SYSTEM
// =============================================================================
function createSoftBedSystem(rootEntity, collisionGrid) {
  const Rw2l = collisionGrid && collisionGrid.R_w2l;
  const w2l = (wx, wy, wz, out) => {
    if (!Rw2l) { out[0] = wx; out[1] = wy; out[2] = wz; return; }
    out[0] = Rw2l[0][0] * wx + Rw2l[0][1] * wy + Rw2l[0][2] * wz;
    out[1] = Rw2l[1][0] * wx + Rw2l[1][1] * wy + Rw2l[1][2] * wz;
    out[2] = Rw2l[2][0] * wx + Rw2l[2][1] * wy + Rw2l[2][2] * wz;
  };

  const surfaces = [];
  const TARGET_NAMES = ['soft_bed_duvet_0', 'soft_bed_duvet_1', 'soft_bed_mattress'];
  const tmpV = new pc.Vec3();
  const tmpL = [0, 0, 0];

  const registerBedNode = (ent) => {
    const rcs = ent.render ? [ent.render] : ent.findComponents('render');
    for (const rc of rcs) {
      for (const mi of rc.meshInstances || []) {
        const mesh = mi.mesh;
        const prep = prepareDeformableMesh(mesh);
        if (!prep || prep.vCount < 3) continue;
        const posArr = prep.restPos;
        const vCount = prep.vCount;
        const node = mi.node || ent;
        const worldMat = node.getWorldTransform().clone();
        const aptU = new Float32Array(vCount);
        const aptW = new Float32Array(vCount);
        const topMask = new Float32Array(vCount);
        for (let vi = 0; vi < vCount; vi++) {
          tmpV.set(posArr[vi * 3], posArr[vi * 3 + 1], posArr[vi * 3 + 2]);
          worldMat.transformPoint(tmpV, tmpV);
          w2l(tmpV.x, tmpV.y, tmpV.z, tmpL);
          aptU[vi] = tmpL[0];
          aptW[vi] = tmpL[2];
          // Only deform upper sleeping surface (leave draped bottom edge/frame locked cleanly!)
          topMask[vi] = Math.max(0, Math.min(1, (tmpL[1] - 0.45) / 0.12));
        }
        surfaces.push({
          name: ent.name,
          mesh,
          vCount,
          restPos: prep.restPos,
          curPos: prep.curPos,
          dispY: new Float32Array(vCount),
          indices: prep.indices,
          aptU,
          aptW,
          topMask,
        });
      }
    }
  };

  const walk = (node) => {
    const n = node.name || '';
    if (TARGET_NAMES.some((t) => n === t || n.startsWith(`${t}_`))) registerBedNode(node);
    for (const ch of node.children || []) walk(ch);
  };
  walk(rootEntity);

  let settled = false;
  let prevSig = '';
  function update(dt, weights) {
    if (surfaces.length === 0) return;
    let sig = `${weights.length}`;
    for (let wi = 0; wi < weights.length; wi++) {
      const wt = weights[wi];
      sig += `|${Math.round(wt.u * 200)},${Math.round(wt.w * 200)},${Math.round(wt.depth * 1000)}`;
    }
    if (settled && sig === prevSig) return;
    prevSig = sig;
    const alpha = Math.min(1, dt * 8.5);
    let anyMoving = false;
    for (const s of surfaces) {
      let maxDelta = 0;
      const vCount = s.vCount;
      for (let vi = 0; vi < vCount; vi++) {
        const m = s.topMask[vi];
        if (m < 1e-4) continue;
        const u = s.aptU[vi];
        const w = s.aptW[vi];
        let tgt = 0;
        for (let wi = 0; wi < weights.length; wi++) {
          const wt = weights[wi];
          const du = u - wt.u;
          const dw = w - wt.w;
          const d2 = du * du + dw * dw;
          const r2 = wt.r * wt.r;
          if (d2 > r2 * 4.5) continue;
          const g = Math.exp(-d2 / (r2 * 0.55));
          // Subtle plush upward pillowy rim bulge surrounding the soft indentation!
          const rim = Math.exp(-Math.pow(Math.sqrt(d2) - wt.r * 1.15, 2) / (r2 * 0.28)) * 0.16;
          tgt += (-g + rim) * wt.depth;
        }
        tgt = Math.max(-0.065, Math.min(0.015, tgt)) * m;
        const prev = s.dispY[vi];
        const next = prev + (tgt - prev) * alpha;
        const diff = Math.abs(next - prev);
        if (diff > maxDelta) maxDelta = diff;
        s.dispY[vi] = next;
        s.curPos[vi * 3 + 1] = s.restPos[vi * 3 + 1] + next;
      }
      if (maxDelta > 0.00018) {
        anyMoving = true;
        const norms = (s.indices && typeof pc.calculateNormals === 'function')
          ? pc.calculateNormals(s.curPos, s.indices)
          : null;
        writeDeformableMesh(s.mesh, s.curPos, norms);
      }
    }
    settled = !anyMoving;
  }

  return { update, count: () => surfaces.length };
}

// =============================================================================
// 6d. KICKABLE 3D RIGID-BODY SOCCER BALL (Click-to-kick OR fly drone into it!)
// =============================================================================
function createSoccerBallSystem(rootEntity, cameraEntity, collisionGrid, sound) {
  const ent = rootEntity.findByName('phys_soccer_ball') || rootEntity.findByName('phys_soccer_ball_s0');
  if (!ent) {
    return {
      pickByRay: () => null,
      kickFromCamera: () => null,
      reset: () => {},
      update: () => {},
      exists: () => false,
    };
  }

  // Disable frustum culling so kicked ball stays visible in every room
  const rcs = ent.render ? [ent.render] : ent.findComponents('render');
  for (const rc of rcs) {
    for (const mi of rc.meshInstances || []) mi.cull = false;
  }

  const Rl2w = collisionGrid && collisionGrid.R_l2w;
  const Rw2l = collisionGrid && collisionGrid.R_w2l;
  const boxes = (collisionGrid && collisionGrid.boxes) || [];
  const obbs = (collisionGrid && collisionGrid.obbs) || [];
  const rawB = collisionGrid && collisionGrid.bounds;
  const boundsL = Array.isArray(rawB) && rawB.length >= 6
    ? { min: [rawB[0], rawB[1], rawB[2]], max: [rawB[3], rawB[4], rawB[5]] }
    : { min: [-6.15, 0.0, -1.35], max: [7.80, 2.80, 1.63] };

  const w2l = (wx, wy, wz, out) => {
    if (!Rw2l) { out[0] = wx; out[1] = wy; out[2] = wz; return; }
    out[0] = Rw2l[0][0] * wx + Rw2l[0][1] * wy + Rw2l[0][2] * wz;
    out[1] = Rw2l[1][0] * wx + Rw2l[1][1] * wy + Rw2l[1][2] * wz;
    out[2] = Rw2l[2][0] * wx + Rw2l[2][1] * wy + Rw2l[2][2] * wz;
  };
  const l2w = (lx, ly, lz, outVec) => {
    if (!Rl2w) { outVec.set(lx, ly, lz); return outVec; }
    outVec.set(
      Rl2w[0][0] * lx + Rl2w[0][1] * ly + Rl2w[0][2] * lz,
      Rl2w[1][0] * lx + Rl2w[1][1] * ly + Rl2w[1][2] * lz,
      Rl2w[2][0] * lx + Rl2w[2][1] * ly + Rl2w[2][2] * lz
    );
    return outVec;
  };

  const R = 0.110;
  const spawnW = ent.getPosition().clone();
  const baseQ = ent.getRotation().clone();
  const spawnL = [0, 0, 0];
  w2l(spawnW.x, spawnW.y, spawnW.z, spawnL);

  const posL = [...spawnL];
  const velL = [0, 0, 0];
  const posW = spawnW.clone();
  const rollQ = baseQ.clone();
  const tmpSpinQ = new pc.Quat();
  const tmpAxisW = new pc.Vec3();
  const tmpVelW = new pc.Vec3();
  const tmpToBall = new pc.Vec3();
  let lastKickMs = 0;

  function applyTransform() {
    l2w(posL[0], posL[1], posL[2], posW);
    ent.setPosition(posW);
    ent.setRotation(rollQ);
  }

  function kickImpulse(dirW, power = 4.2, loft = 1.45) {
    const dL = [0, 0, 0];
    w2l(dirW.x, dirW.y, dirW.z, dL);
    const hLen = Math.hypot(dL[0], dL[2]) || 1.0;
    velL[0] += (dL[0] / hLen) * power;
    velL[1] = Math.max(velL[1] + loft, loft);
    velL[2] += (dL[2] / hLen) * power;
    const sp = Math.hypot(velL[0], velL[1], velL[2]);
    if (sp > 7.5) { const s = 7.5 / sp; velL[0] *= s; velL[1] *= s; velL[2] *= s; }
    lastKickMs = performance.now();
    sound.playFoley('kick');
    return 'kicked soccer ball!';
  }

  function pickByRay(originW, dirW) {
    tmpToBall.sub2(posW, originW);
    const t = tmpToBall.dot(dirW);
    if (t < 0.12 || t > 2.35) return null;
    const d2 = tmpToBall.lengthSq() - t * t;
    if (d2 <= (R + 0.06) * (R + 0.06)) {
      return { id: 'soccer', dist: t, label: 'click · kick soccer ball' };
    }
    return null;
  }

  function reset() {
    posL[0] = spawnL[0]; posL[1] = spawnL[1]; posL[2] = spawnL[2];
    velL[0] = 0; velL[1] = 0; velL[2] = 0;
    rollQ.copy(baseQ);
    applyTransform();
  }

  function update(dt, camPosW, droneVelW, perfNow) {
    const safeDt = Math.min(dt, 0.033);

    // 1) Drone bump-to-dribble! Flying close into the soccer ball naturally kicks/dribbles it!
    const distToDrone = camPosW.distance(posW);
    if (distToDrone < 0.42 && perfNow - lastKickMs > 220) {
      const pushDir = tmpToBall.sub2(posW, camPosW);
      pushDir.y = 0;
      if (pushDir.lengthSq() > 1e-4) {
        pushDir.normalize();
        const droneSpd = droneVelW ? Math.hypot(droneVelW.x, droneVelW.z) : 0;
        const pwr = Math.max(1.8, Math.min(4.6, 1.8 + droneSpd * 1.45));
        kickImpulse(pushDir, pwr, Math.min(1.2, 0.35 + droneSpd * 0.28));
      }
    }

    const spdSq = velL[0] * velL[0] + velL[1] * velL[1] + velL[2] * velL[2];
    if (spdSq < 1e-5 && posL[1] <= R + 0.008) return;

    const subSteps = 3;
    const sdt = safeDt / subSteps;
    const r2 = R * R;

    for (let s = 0; s < subSteps; s++) {
      velL[1] -= 9.8 * sdt;
      posL[0] += velL[0] * sdt;
      posL[1] += velL[1] * sdt;
      posL[2] += velL[2] * sdt;

      // Floor & ceiling + room limits
      if (posL[1] < R + 0.002) {
        posL[1] = R + 0.002;
        if (velL[1] < -0.55) {
          velL[1] = -velL[1] * 0.60;
          if (Math.abs(velL[1]) > 0.7 && perfNow - lastKickMs > 160) {
            lastKickMs = perfNow;
            sound.playFoley('kick');
          }
        } else {
          velL[1] = 0;
        }
        // Smooth hardwood rolling resistance
        const drag = Math.pow(0.42, sdt);
        velL[0] *= drag;
        velL[2] *= drag;
      } else if (posL[1] > boundsL.max[1] - R) {
        posL[1] = boundsL.max[1] - R;
        velL[1] = -Math.abs(velL[1]) * 0.5;
      }
      if (posL[0] < boundsL.min[0] + R) { posL[0] = boundsL.min[0] + R; velL[0] = Math.abs(velL[0]) * 0.65; }
      if (posL[0] > boundsL.max[0] - R) { posL[0] = boundsL.max[0] - R; velL[0] = -Math.abs(velL[0]) * 0.65; }
      if (posL[2] < boundsL.min[2] + R) { posL[2] = boundsL.min[2] + R; velL[2] = Math.abs(velL[2]) * 0.65; }
      if (posL[2] > boundsL.max[2] - R) { posL[2] = boundsL.max[2] - R; velL[2] = -Math.abs(velL[2]) * 0.65; }

      // Bounce off solid apartment AABBs
      for (let bi = 0; bi < boxes.length; bi++) {
        const b = boxes[bi];
        if (posL[0] + R < b[0] || posL[0] - R > b[3] || posL[1] + R < b[1] || posL[1] - R > b[4] || posL[2] + R < b[2] || posL[2] - R > b[5]) continue;
        const cx = Math.max(b[0], Math.min(posL[0], b[3]));
        const cy = Math.max(b[1], Math.min(posL[1], b[4]));
        const cz = Math.max(b[2], Math.min(posL[2], b[5]));
        const dx = posL[0] - cx, dy = posL[1] - cy, dz = posL[2] - cz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r2 || d2 < 1e-10) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d, nz = dz / d;
        const pen = R - d;
        posL[0] += nx * (pen + 1e-4);
        posL[1] += ny * (pen + 1e-4);
        posL[2] += nz * (pen + 1e-4);
        const vn = velL[0] * nx + velL[1] * ny + velL[2] * nz;
        if (vn < 0) {
          velL[0] -= (1 + 0.62) * vn * nx;
          velL[1] -= (1 + 0.62) * vn * ny;
          velL[2] -= (1 + 0.62) * vn * nz;
          if (-vn > 0.9 && perfNow - lastKickMs > 160) {
            lastKickMs = perfNow;
            sound.playFoley('kick');
          }
        }
      }

      // Bounce off angled OBBs
      for (let oi = 0; oi < obbs.length; oi++) {
        const [ocx, oy0, ocz, hx, oy1, hz, cosA, sinA] = obbs[oi];
        if (posL[1] + R < oy0 || posL[1] - R > oy1) continue;
        const rx = posL[0] - ocx, rz = posL[2] - ocz;
        const lx = cosA * rx - sinA * rz;
        const lz = sinA * rx + cosA * rz;
        const qx = Math.max(-hx, Math.min(lx, hx));
        const qy = Math.max(oy0, Math.min(posL[1], oy1));
        const qz = Math.max(-hz, Math.min(lz, hz));
        const dx = lx - qx, dy = posL[1] - qy, dz = lz - qz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r2 || d2 < 1e-10) continue;
        const d = Math.sqrt(d2);
        const lnx = dx / d, lny = dy / d, lnz = dz / d;
        const nx = cosA * lnx + sinA * lnz, ny = lny, nz = -sinA * lnx + cosA * lnz;
        const pen = R - d;
        posL[0] += nx * (pen + 1e-4); posL[1] += ny * (pen + 1e-4); posL[2] += nz * (pen + 1e-4);
        const vn = velL[0] * nx + velL[1] * ny + velL[2] * nz;
        if (vn < 0) {
          velL[0] -= 1.62 * vn * nx;
          velL[1] -= 1.62 * vn * ny;
          velL[2] -= 1.62 * vn * nz;
        }
      }
    }

    // Authentic 3D rolling spin quaternion around (up x horizontalVelW)
    l2w(velL[0], 0, velL[2], tmpVelW);
    const hSpd = Math.hypot(tmpVelW.x, tmpVelW.z);
    if (hSpd > 0.01) {
      tmpAxisW.set(tmpVelW.z / hSpd, 0, -tmpVelW.x / hSpd);
      const deg = ((hSpd * safeDt) / R) * (180 / Math.PI);
      tmpSpinQ.setFromAxisAngle(tmpAxisW, deg);
      rollQ.mul2(tmpSpinQ, rollQ);
    }
    applyTransform();
  }

  return {
    pickByRay,
    kickFromCamera: () => kickImpulse(cameraEntity.forward, 4.4, 1.55),
    reset,
    update,
    exists: () => true,
    getPosW: () => posW,
  };
}

// =============================================================================
// 6e. FIRST-FLOOR BROOKLYN SIDEWALK PEDESTRIANS WALKING THEIR DOGS
// =============================================================================
function createSidewalkWalkers(app, collisionGrid) {
  const root = new pc.Entity('ext-sidewalk-walkers');
  const Rl2w = collisionGrid && collisionGrid.R_l2w;
  if (Rl2w) {
    const yawDeg = Math.atan2(Rl2w[0][2], Rl2w[0][0]) * (180 / Math.PI);
    root.setLocalEulerAngles(0, yawDeg, 0);
  }
  app.root.addChild(root);

  const trackedMats = [];
  function makeMat(rgb, gloss = 0.25, metalness = 0.0) {
    const m = new pc.StandardMaterial();
    m.diffuse.set(rgb[0], rgb[1], rgb[2]);
    m.gloss = gloss;
    m.metalness = metalness;
    m.emissive.set(rgb[0] * 0.24, rgb[1] * 0.24, rgb[2] * 0.24);
    m.update();
    trackedMats.push({ mat: m, base: rgb });
    return m;
  }

  function addPart(parent, type, pos, scale, mat, rot = null) {
    const e = new pc.Entity();
    e.addComponent('render', { type, material: mat });
    if (e.render.meshInstances) {
      for (const mi of e.render.meshInstances) {
        mi.material = mat;
        mi.cull = false;
      }
    }
    e.setLocalPosition(pos[0], pos[1], pos[2]);
    e.setLocalScale(scale[0], scale[1], scale[2]);
    if (rot) e.setLocalEulerAngles(rot[0], rot[1], rot[2]);
    parent.addChild(e);
    return e;
  }

  function buildPerson(cfg) {
    const pRoot = new pc.Entity('walker-person');
    const mSkin = makeMat(cfg.skin, 0.22);
    const mHair = makeMat(cfg.hair, 0.25);
    const mCoat = makeMat(cfg.coat, 0.18);
    const mPants = makeMat(cfg.pants, 0.16);
    const mShoe = makeMat(cfg.shoe, 0.32);
    const mBag = makeMat(cfg.bag, 0.28);

    // Torso / Brooklyn coat (hips to shoulders: y = 0.80..1.42)
    addPart(pRoot, 'box', [0, 1.11, 0], [0.36, 0.56, 0.21], mCoat);
    addPart(pRoot, 'cylinder', [0, 0.86, 0], [0.34, 0.18, 0.20], mCoat); // coat hem
    // Neck + head + hair/beanie (total height ~1.72m)
    addPart(pRoot, 'cylinder', [0, 1.43, 0], [0.09, 0.09, 0.09], mSkin);
    addPart(pRoot, 'sphere', [0, 1.56, 0.01], [0.21, 0.24, 0.22], mSkin);
    addPart(pRoot, 'sphere', [0, 1.63, -0.02], [0.23, 0.16, 0.23], mHair);
    if (cfg.beanie) {
      addPart(pRoot, 'sphere', [0, 1.70, -0.01], [0.10, 0.08, 0.10], mHair);
    }
    // Crossbody tote / messenger bag on left hip
    addPart(pRoot, 'box', [-0.21, 0.88, -0.02], [0.09, 0.26, 0.24], mBag);

    // Articulated legs (pivoted at hip y = 0.80)
    const makeLeg = (sx) => {
      const hip = new pc.Entity();
      hip.setLocalPosition(sx * 0.10, 0.80, 0);
      addPart(hip, 'cylinder', [0, -0.37, 0], [0.125, 0.74, 0.13], mPants);
      addPart(hip, 'box', [0, -0.76, 0.045], [0.11, 0.08, 0.22], mShoe);
      pRoot.addChild(hip);
      return hip;
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(+1);

    // Articulated arms (pivoted at shoulder y = 1.35)
    const armL = new pc.Entity();
    armL.setLocalPosition(-0.23, 1.35, 0);
    addPart(armL, 'cylinder', [0, -0.27, 0], [0.095, 0.54, 0.095], mCoat);
    addPart(armL, 'sphere', [0, -0.56, 0], [0.075, 0.08, 0.075], mSkin);
    pRoot.addChild(armL);

    // Right arm holds the dog leash slightly forward!
    const armR = new pc.Entity();
    armR.setLocalPosition(+0.23, 1.35, 0);
    addPart(armR, 'cylinder', [0, -0.25, 0.06], [0.095, 0.52, 0.095], mCoat, [14, 0, 0]);
    const handR = addPart(armR, 'sphere', [0, -0.51, 0.13], [0.075, 0.08, 0.075], mSkin);
    pRoot.addChild(armR);

    return { root: pRoot, legL, legR, armL, armR, handR };
  }

  function buildDog(cfg) {
    const dRoot = new pc.Entity('walker-dog');
    const mFur = makeMat(cfg.fur, 0.16);
    const mBelly = makeMat(cfg.belly || cfg.fur, 0.16);
    const mEar = makeMat(cfg.ear || cfg.fur, 0.16);
    const mNose = makeMat([0.08, 0.07, 0.07], 0.45);
    const mCollar = makeMat(cfg.collar, 0.35);

    const legH = cfg.legH;
    const bodyY = legH + cfg.bodyH * 0.42;
    const bodyL = cfg.bodyL;
    const bodyW = cfg.bodyW;

    // Torso + lighter chest/belly
    addPart(dRoot, 'box', [0, bodyY, 0], [bodyW, cfg.bodyH, bodyL], mFur);
    addPart(dRoot, 'box', [0, bodyY - cfg.bodyH * 0.28, bodyL * 0.08], [bodyW * 0.86, cfg.bodyH * 0.42, bodyL * 0.78], mBelly);
    // Collar around neck
    const neckZ = bodyL * 0.44;
    const neckY = bodyY + cfg.bodyH * 0.25;
    addPart(dRoot, 'cylinder', [0, neckY, neckZ], [bodyW * 0.66, 0.045, bodyW * 0.66], mCollar, [28, 0, 0]);

    // Articulated head pivot (nods/sniffs!)
    const headPiv = new pc.Entity();
    headPiv.setLocalPosition(0, neckY + 0.04, neckZ + 0.04);
    const hs = cfg.headS;
    addPart(headPiv, 'sphere', [0, hs * 0.32, hs * 0.22], [hs, hs * 0.92, hs * 1.05], mFur);
    // Snout + dark wet nose
    addPart(headPiv, 'box', [0, hs * 0.18, hs * 0.78], [hs * 0.56, hs * 0.44, hs * 0.62], mBelly);
    addPart(headPiv, 'sphere', [0, hs * 0.24, hs * 1.10], [hs * 0.24, hs * 0.20, hs * 0.20], mNose);
    // Floppy or perky ears!
    if (cfg.perkyEars) {
      addPart(headPiv, 'cone', [-hs * 0.38, hs * 0.92, hs * 0.10], [hs * 0.34, hs * 0.56, hs * 0.24], mEar, [0, 0, 14]);
      addPart(headPiv, 'cone', [ hs * 0.38, hs * 0.92, hs * 0.10], [hs * 0.34, hs * 0.56, hs * 0.24], mEar, [0, 0, -14]);
    } else {
      addPart(headPiv, 'box', [-hs * 0.48, hs * 0.22, hs * 0.08], [hs * 0.18, hs * 0.62, hs * 0.36], mEar, [0, 0, 12]);
      addPart(headPiv, 'box', [ hs * 0.48, hs * 0.22, hs * 0.08], [hs * 0.18, hs * 0.62, hs * 0.36], mEar, [0, 0, -12]);
    }
    dRoot.addChild(headPiv);

    // Wagging tail pivot
    const tailPiv = new pc.Entity();
    tailPiv.setLocalPosition(0, bodyY + cfg.bodyH * 0.28, -bodyL * 0.46);
    addPart(tailPiv, 'cylinder', [0, cfg.tailL * 0.42, -cfg.tailL * 0.34], [0.048, cfg.tailL, 0.048], mFur, [-42, 0, 0]);
    dRoot.addChild(tailPiv);

    // 4 articulated trotting legs
    const makeDogLeg = (lx, lz) => {
      const piv = new pc.Entity();
      piv.setLocalPosition(lx, legH, lz);
      addPart(piv, 'cylinder', [0, -legH * 0.5, 0], [0.058, legH, 0.058], mFur);
      addPart(piv, 'sphere', [0, -legH + 0.025, 0.015], [0.068, 0.05, 0.08], mBelly);
      dRoot.addChild(piv);
      return piv;
    };
    const lFL = makeDogLeg(-bodyW * 0.34,  bodyL * 0.34);
    const lFR = makeDogLeg( bodyW * 0.34,  bodyL * 0.34);
    const lBL = makeDogLeg(-bodyW * 0.34, -bodyL * 0.34);
    const lBR = makeDogLeg( bodyW * 0.34, -bodyL * 0.34);

    return {
      root: dRoot,
      headPiv,
      tailPiv,
      legs: [lFL, lFR, lBL, lBR],
      collarLocal: new pc.Vec3(0, neckY + 0.02, neckZ),
    };
  }

  const SPECS = [
    {
      // Walker 1: Right in front of living room window immediately, strolling South (+W) with a Golden Retriever!
      u: -8.78, dir: +1, w: -0.35, speed: 0.82, dogSide: +0.34, dogLead: 0.76,
      person: {
        skin: [0.85, 0.68, 0.56], hair: [0.16, 0.12, 0.10], coat: [0.74, 0.34, 0.22],
        pants: [0.18, 0.20, 0.25], shoe: [0.90, 0.89, 0.86], bag: [0.62, 0.45, 0.28], beanie: false,
      },
      dog: {
        fur: [0.84, 0.64, 0.34], belly: [0.92, 0.78, 0.52], ear: [0.72, 0.50, 0.22],
        collar: [0.82, 0.18, 0.16], bodyL: 0.68, bodyW: 0.24, bodyH: 0.25, legH: 0.36, headS: 0.20, tailL: 0.32, perkyEars: false,
      },
      leashColor: [0.78, 0.18, 0.16],
    },
    {
      // Walker 2: Strolling North (-W) with a happy Pembroke Welsh Corgi!
      u: -9.40, dir: -1, w: +3.10, speed: 0.74, dogSide: +0.30, dogLead: 0.68,
      person: {
        skin: [0.72, 0.52, 0.38], hair: [0.86, 0.82, 0.72], coat: [0.18, 0.36, 0.24],
        pants: [0.14, 0.15, 0.18], shoe: [0.42, 0.26, 0.16], bag: [0.22, 0.22, 0.24], beanie: true,
      },
      dog: {
        fur: [0.82, 0.48, 0.22], belly: [0.95, 0.93, 0.89], ear: [0.78, 0.44, 0.18],
        collar: [0.16, 0.42, 0.78], bodyL: 0.52, bodyW: 0.20, bodyH: 0.18, legH: 0.16, headS: 0.17, tailL: 0.10, perkyEars: true,
      },
      leashColor: [0.16, 0.36, 0.68],
    },
    {
      // Walker 3: Strolling South (+W) with a glossy Black Lab / Poodle mix!
      u: -9.88, dir: +1, w: -6.40, speed: 0.90, dogSide: -0.32, dogLead: 0.74,
      person: {
        skin: [0.90, 0.76, 0.66], hair: [0.28, 0.18, 0.12], coat: [0.15, 0.20, 0.34],
        pants: [0.64, 0.55, 0.42], shoe: [0.12, 0.12, 0.14], bag: [0.54, 0.26, 0.18], beanie: false,
      },
      dog: {
        fur: [0.12, 0.12, 0.14], belly: [0.16, 0.16, 0.18], ear: [0.09, 0.09, 0.11],
        collar: [0.92, 0.24, 0.20], bodyL: 0.64, bodyW: 0.22, bodyH: 0.23, legH: 0.33, headS: 0.19, tailL: 0.28, perkyEars: false,
      },
      leashColor: [0.56, 0.36, 0.20],
    },
    {
      // Walker 4: Strolling North (-W) with a cream French Bulldog / Terrier!
      u: -9.08, dir: -1, w: +9.20, speed: 0.80, dogSide: -0.28, dogLead: 0.68,
      person: {
        skin: [0.80, 0.62, 0.48], hair: [0.10, 0.10, 0.12], coat: [0.68, 0.58, 0.42],
        pants: [0.16, 0.24, 0.36], shoe: [0.86, 0.84, 0.80], bag: [0.18, 0.32, 0.22], beanie: true,
      },
      dog: {
        fur: [0.88, 0.84, 0.76], belly: [0.95, 0.93, 0.88], ear: [0.42, 0.36, 0.30],
        collar: [0.20, 0.66, 0.46], bodyL: 0.48, bodyW: 0.20, bodyH: 0.20, legH: 0.22, headS: 0.17, tailL: 0.14, perkyEars: true,
      },
      leashColor: [0.18, 0.56, 0.40],
    },
  ];

  const Y_SIDEWALK = -0.72;
  const W_LIMIT = 12.2;
  const pairs = [];
  const tmpUp = new pc.Vec3(0, 1, 0);
  const tmpDir = new pc.Vec3();
  const tmpAxis = new pc.Vec3();
  const tmpQuat = new pc.Quat();
  const tmpHand = new pc.Vec3();
  const tmpCollar = new pc.Vec3();

  for (let i = 0; i < SPECS.length; i++) {
    const s = SPECS[i];
    const grp = new pc.Entity(`sidewalk-pair-${i}`);
    grp.setLocalPosition(s.u, Y_SIDEWALK, s.w);
    grp.setLocalEulerAngles(0, s.dir > 0 ? 0 : 180, 0);
    root.addChild(grp);

    const person = buildPerson(s.person);
    grp.addChild(person.root);

    const dog = buildDog(s.dog);
    dog.root.setLocalPosition(s.dogSide, 0, s.dogLead);
    grp.addChild(dog.root);

    const mLeash = makeMat(s.leashColor, 0.3);
    const leash = addPart(grp, 'cylinder', [0, 0.6, 0.4], [0.011, 1.0, 0.011], mLeash);

    pairs.push({
      spec: s,
      grp,
      person,
      dog,
      leash,
      w: s.w,
      phase: i * 2.1,
    });
  }

  function update(dt, totalTime, effNight, effDusk) {
    const dayScale = Math.max(0.16, 1.0 - 0.74 * effNight);
    for (let i = 0; i < trackedMats.length; i++) {
      const tm = trackedMats[i];
      tm.mat.emissive.set(
        tm.base[0] * 0.26 * dayScale + 0.04 * effDusk,
        tm.base[1] * 0.26 * dayScale + 0.02 * effDusk,
        tm.base[2] * 0.26 * dayScale
      );
      tm.mat.update();
    }

    for (let i = 0; i < pairs.length; i++) {
      const p = pairs[i];
      const s = p.spec;
      p.w += s.dir * s.speed * dt;
      if (p.w > W_LIMIT) p.w = -W_LIMIT;
      if (p.w < -W_LIMIT) p.w = W_LIMIT;
      p.grp.setLocalPosition(s.u, Y_SIDEWALK, p.w);

      // Person natural walking gait
      const stride = totalTime * (s.speed * 6.2) + p.phase;
      const legSwing = Math.sin(stride) * 24.0;
      const armSwing = Math.sin(stride) * 16.0;
      const bob = Math.abs(Math.sin(stride)) * 0.018;
      p.person.root.setLocalPosition(0, bob, 0);
      p.person.legL.setLocalEulerAngles( legSwing, 0, 0);
      p.person.legR.setLocalEulerAngles(-legSwing, 0, 0);
      p.person.armL.setLocalEulerAngles(-armSwing, 0, 0);
      p.person.armR.setLocalEulerAngles( armSwing * 0.28, 0, 0);

      // Dog bouncy trot gait + happy fast tail wag + curious weave!
      const trot = totalTime * (s.speed * 11.2) + p.phase * 1.7;
      const dSwing = Math.sin(trot) * 28.0;
      const dBob = Math.abs(Math.sin(trot)) * 0.016;
      const weaveX = Math.sin(totalTime * 1.1 + p.phase) * 0.08;
      const surgeZ = Math.cos(totalTime * 0.9 + p.phase) * 0.06;
      const dogX = s.dogSide + weaveX;
      const dogZ = s.dogLead + surgeZ;
      p.dog.root.setLocalPosition(dogX, dBob, dogZ);
      p.dog.legs[0].setLocalEulerAngles( dSwing, 0, 0); // FL
      p.dog.legs[3].setLocalEulerAngles( dSwing, 0, 0); // BR
      p.dog.legs[1].setLocalEulerAngles(-dSwing, 0, 0); // FR
      p.dog.legs[2].setLocalEulerAngles(-dSwing, 0, 0); // BL
      p.dog.tailPiv.setLocalEulerAngles(0, Math.sin(totalTime * 12.5 + p.phase) * 28.0, 0);
      p.dog.headPiv.setLocalEulerAngles(6.0 + Math.sin(totalTime * 2.8 + p.phase) * 9.0, Math.sin(totalTime * 1.6 + p.phase) * 14.0, 0);

      // Update taut 3D leash cylinder from walker's right hand to dog's collar!
      tmpHand.set(0.23, 0.84 + bob, 0.16);
      tmpCollar.set(dogX + p.dog.collarLocal.x, dBob + p.dog.collarLocal.y, dogZ + p.dog.collarLocal.z);
      tmpDir.sub2(tmpCollar, tmpHand);
      const len = Math.max(0.1, tmpDir.length());
      p.leash.setLocalPosition(
        (tmpHand.x + tmpCollar.x) * 0.5,
        (tmpHand.y + tmpCollar.y) * 0.5,
        (tmpHand.z + tmpCollar.z) * 0.5
      );
      p.leash.setLocalScale(0.011, len, 0.011);
      tmpDir.mulScalar(1.0 / len);
      const dot = Math.max(-1, Math.min(1, tmpUp.dot(tmpDir)));
      tmpAxis.cross(tmpUp, tmpDir);
      if (tmpAxis.lengthSq() > 1e-6) {
        tmpAxis.normalize();
        tmpQuat.setFromAxisAngle(tmpAxis, Math.acos(dot) * (180 / Math.PI));
        p.leash.setLocalRotation(tmpQuat);
      }
    }
  }

  return { update, count: () => pairs.length };
}

// =============================================================================
// 6e. PLUG-AND-PLAY REAL WINDOW VIDEO CYCLORAMA (3D Parallax Exterior Footage)
//     Auto-detects optional `assets/window_{west,east}_{day,dusk,night}.mp4` clips!
//     When present, wraps curved panoramic video domes outside the windows so moving
//     inside the apartment produces natural 3D perspective shift. Falls back cleanly
//     to the 3D Brooklyn exterior diorama until videos are added.
// =============================================================================
function createWindowVideoDomes(app, collisionGrid, videoConfig = null) {
  if (!collisionGrid || !collisionGrid.R_l2w || !videoConfig || typeof videoConfig !== 'object') {
    return { update: () => {}, activeSides: () => [] };
  }
  const device = app.graphicsDevice;
  const R = collisionGrid.R_l2w;
  const root = new pc.Entity('window-video-domes');
  app.root.addChild(root);

  const sides = [
    {
      key: 'west',
      // Centered behind West living room windows (`U = -6.28`), curving outward toward -U (`radius 3.4m`)
      centerLocal: [-6.28, 1.65, 0.08],
      radius: 3.4,
      height: 5.4,
      arcSpanRad: Math.PI * 0.72,
      baseAngle: Math.PI, // outward -U
    },
    {
      key: 'east',
      // Centered behind East bedroom windows (`U = +7.92`), curving outward toward +U (`radius 3.4m`)
      centerLocal: [7.92, 1.65, 0.10],
      radius: 3.4,
      height: 5.4,
      arcSpanRad: Math.PI * 0.72,
      baseAngle: 0.0, // outward +U
    },
  ];

  const activeDomes = [];

  function buildCurvedCyclorama(side) {
    const segs = 28;
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const halfH = side.height * 0.5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = side.baseAngle + (t - 0.5) * side.arcSpanRad;
      const lu = side.centerLocal[0] + Math.cos(ang) * side.radius;
      const lw = side.centerLocal[2] + Math.sin(ang) * side.radius;
      const pBot = mulMat3(R, lu, side.centerLocal[1] - halfH, lw);
      const pTop = mulMat3(R, lu, side.centerLocal[1] + halfH, lw);
      const nW = mulMat3(R, -Math.cos(ang), 0, -Math.sin(ang)).normalize();
      positions.push(pBot.x, pBot.y, pBot.z, pTop.x, pTop.y, pTop.z);
      normals.push(nW.x, nW.y, nW.z, nW.x, nW.y, nW.z);
      uvs.push(t, 0, t, 1);
    }
    for (let i = 0; i < segs; i++) {
      const b0 = i * 2, t0 = i * 2 + 1, b1 = (i + 1) * 2, t1 = (i + 1) * 2 + 1;
      indices.push(b0, t1, b1, b0, t0, t1);
    }
    const mesh = new pc.Mesh(device);
    mesh.setPositions(positions);
    mesh.setNormals(normals);
    mesh.setUvs(0, uvs);
    mesh.setIndices(indices);
    mesh.update();

    const mat = new pc.StandardMaterial();
    mat.name = `mat_win_video_${side.key}`;
    mat.useLighting = false;
    mat.cull = pc.CULLFACE_NONE;
    mat.diffuse.set(0, 0, 0);
    mat.emissive.set(1, 1, 1);
    mat.update();

    const mi = new pc.MeshInstance(mesh, mat);
    const ent = new pc.Entity(`win-video-dome-${side.key}`);
    ent.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false });
    root.addChild(ent);
    return { ent, mat };
  }

  for (const side of sides) {
    const cfg = videoConfig[side.key];
    if (!cfg || typeof cfg !== 'object') continue;
    const found = {};
    for (const tod of ['day', 'dusk', 'night']) {
      if (typeof cfg[tod] === 'string' && cfg[tod].trim()) found[tod] = cfg[tod].trim();
    }
    const fallbackUrl = found.day || found.dusk || found.night;
    if (!fallbackUrl) continue;

    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';
    video.src = fallbackUrl;
    video.play().catch(() => {});

    const tex = new pc.Texture(device, {
      name: `win-video-tex-${side.key}`,
      width: 1280,
      height: 720,
      format: pc.PIXELFORMAT_SRGBA8 ?? pc.PIXELFORMAT_RGBA8,
      magFilter: pc.FILTER_LINEAR,
      minFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      mipmaps: false,
      flipY: true,
    });
    const { ent, mat } = buildCurvedCyclorama(side);
    activeDomes.push({
      key: side.key,
      found,
      activeTod: found.day ? 'day' : (found.dusk ? 'dusk' : 'night'),
      video,
      tex,
      mat,
      ent,
      bound: false,
      lastUploadMs: 0,
    });
  }

  return {
    update: (effNight, effDusk, perfNow) => {
      if (activeDomes.length === 0) return;
      const desiredTod = effNight > 0.62 ? 'night' : (effDusk > 0.35 ? 'dusk' : 'day');
      for (const d of activeDomes) {
        const targetUrl = d.found[desiredTod] || d.found.day || d.found.dusk || d.found.night;
        if (targetUrl && d.activeTod !== desiredTod && d.found[desiredTod]) {
          d.activeTod = desiredTod;
          d.video.src = targetUrl;
          d.video.play().catch(() => {});
        }
        if (d.video.readyState >= 2 && perfNow - d.lastUploadMs >= 38) {
          d.lastUploadMs = perfNow;
          if (d.video.paused) d.video.play().catch(() => {});
          if (!d.bound) {
            d.tex.setSource(d.video);
            d.mat.emissiveMap = d.tex;
            d.mat.update();
            d.bound = true;
          } else {
            d.tex.upload();
          }
          // Subtle brightness match if only a daytime clip is provided during dusk/night
          const needsTint = !d.found[desiredTod];
          const br = needsTint ? Math.max(0.28, 1.0 - 0.68 * effNight) : 1.0;
          d.mat.emissive.set(br, br, br);
          d.mat.update();
        }
      }
    },
    activeSides: () => activeDomes.map((d) => d.key),
  };
}

// =============================================================================
// 7. MAIN LIVE WORLD CONTROLLER
// =============================================================================
export function createLiveWorld(app, rootEntity, cameraEntity, collisionGrid, practicalLightsRoot, callbacks = {}) {
  const device = app.graphicsDevice;

  let mirrorsLayer = app.scene.layers.getLayerByName('Mirrors');
  if (!mirrorsLayer) {
    mirrorsLayer = new pc.Layer({ name: 'Mirrors' });
    app.scene.layers.push(mirrorsLayer);
  }
  let droneLayer = app.scene.layers.getLayerByName('DroneSelf');
  if (!droneLayer) {
    droneLayer = new pc.Layer({ name: 'DroneSelf' });
    app.scene.layers.push(droneLayer);
  }
  if (cameraEntity && cameraEntity.camera) {
    const mainLayers = cameraEntity.camera.layers.filter((id) => id !== droneLayer.id && id !== mirrorsLayer.id);
    mainLayers.push(mirrorsLayer.id);
    cameraEntity.camera.layers = mainLayers;
  }
  for (const lc of app.root.findComponents('light')) {
    if (lc && Array.isArray(lc.layers) && !lc.layers.includes(droneLayer.id)) {
      lc.layers = [...lc.layers, droneLayer.id];
    }
  }

  const drone = buildFlyingBensonEntity(app, droneLayer.id);
  window.__miniBenson = drone;
  const bensonSite = createBensonSiteRenderer();
  const sound = createSpatialSoundscape(collisionGrid);

  // Gather named materials for live wiring & interactive toggles
  const mats = new Map();
  const winMats = [];
  for (const rc of rootEntity.findComponents('render')) {
    let isGlassOrExt = false;
    for (const mi of rc.meshInstances || []) {
      const m = mi.material;
      if (!m || !m.name) continue;
      if (!mats.has(m.name)) mats.set(m.name, m);
      if ((m.name.startsWith('win_daylight_') || m.name === 'ext_sky_W' || m.name === 'ext_sky_E') && !winMats.includes(m)) {
        winMats.push(m);
      }
      if (
        m.name.startsWith('win_daylight_') ||
        m.name.startsWith('ext_') ||
        m.name === 'fan_liv_bulb' ||
        m.name === 'fan_off_bulb' ||
        m.name === 'fan_bed_bulb' ||
        m.name === 'glow_bulb'
      ) {
        isGlassOrExt = true;
      }
    }
    if (isGlassOrExt) rc.castShadows = false;
  }

  // Ultrawide live interactive bensonperry.com
  let siteState = null;
  const uwMat = mats.get('ultrawide_monitor');
  if (uwMat) {
    bensonSite.drawFullMonitor();
    const origMap = uwMat.emissiveMap || uwMat.diffuseMap;
    const tex = new pc.Texture(device, {
      name: 'live-bensonperry-site',
      width: bensonSite.canvas.width,
      height: bensonSite.canvas.height,
      format: origMap ? origMap.format : (pc.PIXELFORMAT_SRGBA8 ?? pc.PIXELFORMAT_RGBA8),
      magFilter: pc.FILTER_LINEAR,
      minFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      mipmaps: false,
      flipY: false,
    });
    tex.setSource(bensonSite.canvas);
    uwMat.diffuseMap = tex;
    uwMat.emissiveMap = tex;
    uwMat.emissive.set(0.76, 0.76, 0.76);
    uwMat.update();
    siteState = { mat: uwMat, tex, lastDrawMs: 0, frames: 1 };
  }

  const winWeather = createBrooklynWindowRenderer(device, winMats);
  const liveTv = createLiveTvController(device, mats.get('mat_tv_live'));
  const mirrorSys = buildPlanarMirrors(app, rootEntity, collisionGrid, droneLayer.id, mirrorsLayer.id);
  const pillowSys = createPillowRagdollSystem(app, rootEntity, cameraEntity, collisionGrid, sound);
  const softBedSys = createSoftBedSystem(rootEntity, collisionGrid);
  const soccerSys = createSoccerBallSystem(rootEntity, cameraEntity, collisionGrid, sound);
  const sidewalkWalkers = createSidewalkWalkers(app, collisionGrid);
  const windowVideos = createWindowVideoDomes(app, collisionGrid, callbacks.windowVideos || null);

  const echoRingMat = mats.get('mat_echo_ring');
  const pcLedMat = mats.get('mat_pc_pwr_led');
  const steamLedMat = mats.get('mat_steam_led');
  const vertMonMat = mats.get('desktop_monitor');
  const kiyoRingMat = mats.get('mat_kiyo_ring');
  const vinylMat = mats.get('mat_at_the_gates');
  const origVinylTex = vinylMat ? vinylMat.diffuseMap : null;
  let vinylIdx = -1; // -1 = original At the Gates!
  let vinylTex = null;

  // Interactive lamps, ALL ceiling lights, Philips Hue Play bars (on/off), office monitors (on/off) & real time-of-day lighting simulation
  const lampState = { living: true, office: true, bedroom: true, happylight: true, bath: true, hall_mirror: true };
  const ceilState = { living: true, office: true, bedroom: true, kitchen_uc: true, kitchen_ceil: false };
  const HUE_WARM_RGB = [1.00, 0.66, 0.34];
  const HUE_ON_INTEN = 0.62;
  let hueBarsOn = true; // Simple ON/OFF toggle for twin horizontal Philips Hue Play bars behind desk monitors!
  let monitorsOn = true; // Office 34" curved ultrawide + 27" vertical Acer + Kiyo ring light + desk monitor glow!
  let timeOfDayMode = 'live'; // 'live' | 'day' | 'dusk' | 'night'
  let echoSwirlUntil = 0;
  let presence = null;

  // Pre-cache all practical/window/bounce light entities for O(1) lookup (zero per-frame findByName walks!)
  const lightMap = new Map();
  if (practicalLightsRoot) {
    for (const ch of practicalLightsRoot.children || []) {
      if (ch && ch.name && ch.light) lightMap.set(ch.name, ch);
    }
  }
  // Permanently disable legacy global directional lights so PlayCanvas compiles them completely out of the shader!
  if (callbacks.keyLight) {
    if (callbacks.keyLight.light) callbacks.keyLight.light.intensity = 0.0;
    callbacks.keyLight.enabled = false;
  }
  if (callbacks.fillLight) {
    if (callbacks.fillLight.light) callbacks.fillLight.light.intensity = 0.0;
    callbacks.fillLight.enabled = false;
  }
  let lightingDirty = true;
  let lastRadiosityMs = 0;
  let lastLedPulseMs = 0;
  let lastExtNight = -1;
  let lastExtDusk = -1;

  function setLightEnabled(name, on, origIntensity) {
    const ent = lightMap.get(name);
    if (ent && ent.light) {
      ent.light.intensity = on ? origIntensity : 0.0;
      lightingDirty = true;
    }
  }

  function applyHueState() {
    const on = hueBarsOn;
    const inten = on ? HUE_ON_INTEN : 0.0;
    const [r, g, b] = HUE_WARM_RGB;
    const lEnt = lightMap.get('hue-bar-L');
    const rEnt = lightMap.get('hue-bar-R');
    if (lEnt && lEnt.light) {
      lEnt.light.color = lEnt.light.color.set(r, g, b);
      lEnt.light.intensity = inten;
    }
    if (rEnt && rEnt.light) {
      rEnt.light.color = rEnt.light.color.set(r, g, b);
      rEnt.light.intensity = inten;
    }
    lightingDirty = true;
    const mL = mats.get('mat_hue_bar_L');
    const mR = mats.get('mat_hue_bar_R');
    if (mL) { mL.emissive.set(on ? r * 0.78 : 0.0, on ? g * 0.78 : 0.0, on ? b * 0.78 : 0.0); mL.update(); }
    if (mR) { mR.emissive.set(on ? r * 0.78 : 0.0, on ? g * 0.78 : 0.0, on ? b * 0.78 : 0.0); mR.update(); }
  }

  function applyMonitorState() {
    const on = monitorsOn;
    if (siteState && siteState.mat) {
      siteState.mat.diffuse.set(on ? 1.0 : 0.03, on ? 1.0 : 0.03, on ? 1.0 : 0.04);
      siteState.mat.emissive.set(on ? 0.76 : 0.0, on ? 0.76 : 0.0, on ? 0.76 : 0.0);
      siteState.mat.update();
    }
    if (vertMonMat) {
      vertMonMat.diffuse.set(on ? 1.0 : 0.03, on ? 1.0 : 0.03, on ? 1.0 : 0.04);
      vertMonMat.emissive.set(on ? 0.85 : 0.0, on ? 0.90 : 0.0, on ? 0.96 : 0.0);
      vertMonMat.update();
    }
    if (kiyoRingMat) {
      kiyoRingMat.emissive.set(on ? 0.92 : 0.0, on ? 0.94 : 0.0, on ? 0.98 : 0.0);
      kiyoRingMat.update();
    }
  }

  function toggleMonitors() {
    monitorsOn = !monitorsOn;
    lightingDirty = true;
    sound.playFoley('switch');
    applyMonitorState();
    return `office monitors · ${monitorsOn ? 'on' : 'off'}`;
  }

  function toggleHueBars() {
    hueBarsOn = !hueBarsOn;
    sound.playFoley('switch');
    applyHueState();
    return `philips hue bars · ${hueBarsOn ? 'on' : 'off'}`;
  }

  function setTimeOfDayMode(mode) {
    if (!['live', 'day', 'dusk', 'night'].includes(mode)) return '';
    timeOfDayMode = mode;
    lightingDirty = true;
    return `lighting time · ${mode}`;
  }

  function applyCeilingVisual(which, on) {
    if (which === 'living') {
      setLightEnabled('ceil-living', on, 0.92);
      const bm = mats.get('fan_liv_bulb');
      if (bm) { bm.emissive.set(on ? 0.92 : 0.0, on ? 0.82 : 0.0, on ? 0.60 : 0.0); bm.update(); }
    } else if (which === 'office') {
      setLightEnabled('ceil-office', on, 0.88);
      const bm = mats.get('fan_off_bulb');
      if (bm) { bm.emissive.set(on ? 0.92 : 0.0, on ? 0.82 : 0.0, on ? 0.60 : 0.0); bm.update(); }
    } else if (which === 'bedroom') {
      setLightEnabled('ceil-bedroom', on, 0.88);
      const bm = mats.get('fan_bed_bulb');
      if (bm) { bm.emissive.set(on ? 0.90 : 0.0, on ? 0.78 : 0.0, on ? 0.54 : 0.0); bm.update(); }
    } else if (which === 'kitchen_uc') {
      setLightEnabled('lamp-kitchen-uc', on, 0.74);
      const um = mats.get('under_cab_led');
      if (um) { um.emissive.set(on ? 0.90 : 0.0, on ? 0.78 : 0.0, on ? 0.54 : 0.0); um.update(); }
    } else if (which === 'kitchen_ceil') {
      setLightEnabled('ceil-kitchen', on, 0.82);
      const km = mats.get('ceil_kit_dome');
      if (km) { km.emissive.set(on ? 0.88 : 0.0, on ? 0.84 : 0.0, on ? 0.70 : 0.0); km.update(); }
    }
  }

  function applyLampVisual(which, on) {
    if (which === 'living') {
      setLightEnabled('lamp-living-west', on, 0.72);
      const sm = mats.get('liv_plain_shade') || mats.get('mta_drum_shade');
      if (sm) { sm.emissive.set(on ? 0.82 : 0.0, on ? 0.68 : 0.0, on ? 0.38 : 0.0); sm.update(); }
    } else if (which === 'office') {
      setLightEnabled('lamp-office-flr', on, 0.64);
      const om = mats.get('hero_brightech_floor_lamp');
      if (om) { om.emissive.set(on ? 0.14 : 0.0, on ? 0.10 : 0.0, on ? 0.05 : 0.0); om.update(); }
    } else if (which === 'bedroom') {
      setLightEnabled('lamp-bedroom-se', on, 0.68);
      const bm = mats.get('bed_lamp_shade');
      if (bm) { bm.emissive.set(on ? 0.54 : 0.0, on ? 0.40 : 0.0, on ? 0.18 : 0.0); bm.update(); }
      const bl = mats.get('hero_bed_se_table_lamp');
      if (bl) { bl.emissive.set(on ? 0.82 : 0.0, on ? 0.62 : 0.0, on ? 0.28 : 0.0); bl.update(); }
    } else if (which === 'happylight') {
      setLightEnabled('lamp-happylight', on, 0.46);
      const hm = mats.get('hero_verilux_happylight');
      if (hm) { hm.emissive.set(on ? 0.68 : 0.0, on ? 0.64 : 0.0, on ? 0.52 : 0.0); hm.update(); }
    } else if (which === 'bath') {
      setLightEnabled('lamp-bath-vanity', on, 0.78);
      const gb = mats.get('glow_bulb');
      if (gb) { gb.emissive.set(on ? 0.94 : 0.0, on ? 0.88 : 0.0, on ? 0.76 : 0.0); gb.update(); }
    } else if (which === 'hall_mirror') {
      setLightEnabled('lamp-hall-mirror', on, 0.58);
      const lw = mats.get('led_white_strip');
      if (lw) { lw.emissive.set(on ? 0.96 : 0.0, on ? 0.96 : 0.0, on ? 0.96 : 0.0); lw.update(); }
    }
  }

  function anyRoomLightOn() {
    return (
      ceilState.living || ceilState.office || ceilState.bedroom || ceilState.kitchen_uc || ceilState.kitchen_ceil ||
      lampState.living || lampState.office || lampState.bedroom || lampState.happylight || lampState.bath || lampState.hall_mirror ||
      hueBarsOn
    );
  }

  function countActiveRoomLightsRatio() {
    let onCount = 0;
    const total = 11;
    if (ceilState.living) onCount += 1.4;
    if (ceilState.office) onCount += 1.3;
    if (ceilState.bedroom) onCount += 1.3;
    if (ceilState.kitchen_uc) onCount += 0.9;
    if (ceilState.kitchen_ceil) onCount += 1.0;
    if (lampState.living) onCount += 0.9;
    if (lampState.office) onCount += 0.8;
    if (lampState.bedroom) onCount += 0.8;
    if (lampState.happylight) onCount += 0.4;
    if (lampState.bath) onCount += 0.6;
    if (lampState.hall_mirror) onCount += 0.6;
    if (hueBarsOn) onCount += 1.0;
    return Math.min(1.0, onCount / total);
  }

  function toggleAllRoomLights() {
    const turnOn = !anyRoomLightOn();
    sound.playFoley('switch');
    for (const k of ['living', 'office', 'bedroom', 'kitchen_uc']) {
      ceilState[k] = turnOn;
      applyCeilingVisual(k, turnOn);
    }
    ceilState.kitchen_ceil = false;
    applyCeilingVisual('kitchen_ceil', false);
    for (const k of Object.keys(lampState)) {
      lampState[k] = turnOn;
      applyLampVisual(k, turnOn);
    }
    hueBarsOn = turnOn;
    applyHueState();
    return turnOn ? 'all room lights · on' : 'all room lights · off (electronics only)';
  }

  function toggleCeilingLight(which) {
    if (!(which in ceilState)) return '';
    ceilState[which] = !ceilState[which];
    const on = ceilState[which];
    sound.playFoley('switch');
    applyCeilingVisual(which, on);
    const names = {
      living: 'living ceiling light',
      office: 'office ceiling light',
      bedroom: 'bedroom ceiling light',
      kitchen_uc: 'kitchen under-cabinet lights',
      kitchen_ceil: 'kitchen overhead light',
    };
    return `${names[which] || which} · ${on ? 'on' : 'off'}`;
  }

  function toggleLamp(which) {
    if (!(which in lampState)) return '';
    lampState[which] = !lampState[which];
    const on = lampState[which];
    sound.playFoley('switch');
    applyLampVisual(which, on);
    const names = {
      living: 'living floor lamp',
      office: 'office floor lamp',
      bedroom: 'bedroom lamp',
      happylight: 'verilux happylight',
      bath: 'bathroom vanity light',
      hall_mirror: 'hallway mirror led',
    };
    return `${names[which] || which} · ${on ? 'on' : 'off'}`;
  }
  applyHueState();

  function cycleVinylCover() {
    if (!vinylMat || !liveTv) return 'vinyl · at the gates';
    const tracks = liveTv.getSpotifyTracks();
    vinylIdx++;
    if (vinylIdx >= tracks.length) {
      vinylIdx = -1;
      vinylMat.diffuseMap = origVinylTex;
      vinylMat.update();
      return 'vinyl · at the gates — slaughter of the soul';
    }
    const tr = tracks[vinylIdx];
    const im = liveTv.getArtImage(tr);
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const c = cv.getContext('2d', { alpha: false });
    if (im) {
      c.drawImage(im, 0, 0, 256, 256);
    } else {
      c.fillStyle = '#1f2937';
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = '#f8fafc';
      c.font = '600 18px Georgia, serif';
      c.fillText(String(tr.album || tr.name).slice(0, 20), 18, 120);
      c.fillStyle = '#94a3b8';
      c.font = '14px system-ui, sans-serif';
      c.fillText(String(tr.artist || '').slice(0, 24), 18, 148);
    }
    if (!vinylTex) {
      vinylTex = new pc.Texture(device, {
        name: 'live-vinyl-cover',
        width: 256,
        height: 256,
        format: pc.PIXELFORMAT_SRGBA8 ?? pc.PIXELFORMAT_RGBA8,
        magFilter: pc.FILTER_LINEAR,
        minFilter: pc.FILTER_LINEAR,
        mipmaps: false,
        flipY: false,
      });
    }
    vinylTex.setSource(cv);
    vinylTex.upload();
    vinylMat.diffuseMap = vinylTex;
    vinylMat.update();
    return `vinyl · ${tr.album || tr.name} — ${tr.artist}`;
  }

  // Interactive clickable hotspot definitions in local apartment coordinates
  const Rl2w = collisionGrid && collisionGrid.R_l2w;
  const Rw2l = collisionGrid && collisionGrid.R_w2l;
  const toW = (u, y, w) => (Rl2w ? mulMat3(Rl2w, u, y, w) : new pc.Vec3(u, y, w));
  const toL = (v, out) => {
    if (!Rw2l) { out[0] = v.x; out[1] = v.y; out[2] = v.z; return; }
    out[0] = Rw2l[0][0] * v.x + Rw2l[0][1] * v.y + Rw2l[0][2] * v.z;
    out[1] = Rw2l[1][0] * v.x + Rw2l[1][1] * v.y + Rw2l[1][2] * v.z;
    out[2] = Rw2l[2][0] * v.x + Rw2l[2][1] * v.y + Rw2l[2][2] * v.z;
  };
  const tvYawRad = (20.0 * Math.PI) / 180.0;
  const tvCos = Math.cos(tvYawRad);
  const tvSin = Math.sin(tvYawRad);
  // Exact LG OLED 55" glass rectangle in local apartment space (matches `tv_live_screen`: x=[-0.58..+0.58], y=[0.690..1.307], z=+0.030)
  const TV_SCR_U = -5.34 + tvCos * (-0.04) + tvSin * (-0.025);
  const TV_SCR_W = -0.74 - tvSin * (-0.04) + tvCos * (-0.025);
  const TV_SCR_NU = tvSin;
  const TV_SCR_NW = tvCos;
  const TV_SCR_RU = tvCos;
  const TV_SCR_RW = -tvSin;

  function pickTvScreenByRay(originW, dirW) {
    const oL = [0, 0, 0], dL = [0, 0, 0];
    toL(originW, oL);
    toL(dirW, dL);
    const denom = dL[0] * TV_SCR_NU + dL[2] * TV_SCR_NW;
    // Ray must approach the FRONT face of the OLED screen
    if (denom >= -1e-4) return null;
    const t = ((TV_SCR_U - oL[0]) * TV_SCR_NU + (TV_SCR_W - oL[2]) * TV_SCR_NW) / denom;
    if (t < 0.12 || t > 3.1) return null;
    const hu = oL[0] + dL[0] * t;
    const hy = oL[1] + dL[1] * t;
    const hw = oL[2] + dL[2] * t;
    // Tight vertical bounds: ONLY the OLED panel (synced with NB3 lower console shift!), never the soundbar or console below!
    const yShift = (typeof window !== 'undefined' && window.__nb3TvShiftY) || 0;
    if (hy < 0.680 + yShift || hy > 1.318 + yShift) return null;
    const lx = (hu - TV_SCR_U) * TV_SCR_RU + (hw - TV_SCR_W) * TV_SCR_RW;
    if (Math.abs(lx) > 0.592) return null;
    return { id: 'tv', dist: t, label: 'click · switch tv (spotify / league / fire / off)' };
  }

  // Exact ray-cylinder intersection against the 34" AOC 1500R curved monitor (`uw_screen_curve`) for live clickable bensonperry.com links!
  const MON_CX = 2.71;
  const MON_R = 1.50;
  const MON_W_CENTER = -1.087; // mon_cz (-1.105) + 0.018
  const MON_CYL_W = MON_W_CENTER + MON_R; // cylinder axis at +W
  const MON_HALF_ANG = (0.808 * 0.5 / MON_R) * (30 / 32); // matches u_arc[1:-1]
  const MON_Y_LO = 0.892;
  const MON_Y_HI = 1.231;

  function pickMonitorLinkByRay(originW, dirW) {
    const oL = [0, 0, 0], dL = [0, 0, 0];
    toL(originW, oL);
    toL(dirW, dL);
    // Only rays heading toward the monitor front (-W) can hit the screen
    if (dL[2] >= -1e-4) return null;
    const ox = oL[0] - MON_CX;
    const oz = oL[2] - MON_CYL_W;
    const A = dL[0] * dL[0] + dL[2] * dL[2];
    const B = 2 * (ox * dL[0] + oz * dL[2]);
    const C = ox * ox + oz * oz - MON_R * MON_R;
    const disc = B * B - 4 * A * C;
    if (disc < 0 || A < 1e-8) return null;
    const sq = Math.sqrt(disc);
    // Check both roots for the back-concave side of the cylinder (w < MON_CYL_W)
    for (const t of [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) {
      if (t < 0.12 || t > 2.2) continue;
      const hx = oL[0] + dL[0] * t;
      const hy = oL[1] + dL[1] * t;
      const hz = oL[2] + dL[2] * t;
      if (hz > MON_CYL_W - 0.5 || hy < MON_Y_LO || hy > MON_Y_HI) continue;
      const ang = Math.atan2(hx - MON_CX, MON_CYL_W - hz);
      if (Math.abs(ang) > MON_HALF_ANG) continue;
      if (!monitorsOn) {
        return { id: 'monitors', dist: t, label: 'click · wake office monitors' };
      }
      const uT = (ang + MON_HALF_ANG) / (2 * MON_HALF_ANG);
      const vT = (hy - MON_Y_LO) / (MON_Y_HI - MON_Y_LO);
      const px = uT * bensonSite.canvas.width;
      const py = (1.0 - vT) * bensonSite.canvas.height;
      const link = bensonSite.getLinkAtPixel(px, py);
      if (link) {
        return { id: 'site_link', dist: t, url: link.url, linkLabel: link.label, label: `click · open ${link.label}` };
      }
      return { id: 'site_home', dist: t, url: 'https://bensonperry.com/', linkLabel: 'bensonperry.com', label: 'click · open bensonperry.com' };
    }
    return null;
  }

  const interactables = [
    { id: 'living_lamp', label: 'click · toggle living floor lamp', posW: toW(-5.80, 1.36, 1.44), radius: 0.25, maxDist: 2.35 },
    { id: 'office_lamp', label: 'click · toggle office floor lamp', posW: toW(1.75, 1.44, -1.11), radius: 0.24, maxDist: 2.35 },
    { id: 'bedroom_lamp', label: 'click · toggle bedroom corner lamp', posW: toW(7.66, 0.92, 1.50), radius: 0.22, maxDist: 2.35 },
    { id: 'happylight', label: 'click · toggle verilux happylight', posW: toW(3.47, 0.89, -0.78), radius: 0.20, maxDist: 2.15 },
    { id: 'monitors', label: 'click · toggle office monitors on/off', posW: toW(3.35, 1.16, -1.04), radius: 0.22, maxDist: 2.2 },
    { id: 'hue_bars', label: 'click · toggle philips hue bars', posW: toW(2.61, 0.77, -1.24), radius: 0.16, maxDist: 2.15 },
    { id: 'hue_bars', label: 'click · toggle philips hue bars', posW: toW(3.16, 0.77, -1.24), radius: 0.16, maxDist: 2.15 },
    { id: 'bath_lamp', label: 'click · toggle bathroom vanity light', posW: toW(0.24, 2.02, -1.04), radius: 0.26, maxDist: 2.35 },
    { id: 'echo_dot', label: 'click · ping amazon echo dot', posW: toW(7.575, 0.81, 1.385), radius: 0.16, maxDist: 2.15 },
    { id: 'tidbyt', label: 'click · tap tidbyt background', posW: toW(-3.83, 1.60, -0.78), radius: 0.17, maxDist: 2.15 },
    { id: 'vinyl', label: 'click · swap vinyl cover (spotify)', posW: toW(-4.18, 1.22, -0.88), radius: 0.20, maxDist: 2.15 },
    // Wall light switches (Living entry at shifted U=-2.85, Kitchen under-cabinet right of sink, Office, Bedroom around corner facing plant!)
    { id: 'ceil_living', label: 'click · toggle living ceiling light', posW: toW(-2.85, 1.24, 1.59), radius: 0.14, maxDist: 1.95 },
    { id: 'ceil_kitchen_uc', label: 'click · toggle kitchen under-cabinet lights', posW: toW(-0.87, 1.24, 0.215), radius: 0.15, maxDist: 1.95 },
    { id: 'ceil_kitchen_ceil', label: 'click · toggle kitchen overhead light', posW: toW(-2.05, 2.75, -0.15), radius: 0.22, maxDist: 2.9 },
    { id: 'ceil_office', label: 'click · toggle office ceiling light', posW: toW(3.94, 1.24, 0.32), radius: 0.14, maxDist: 1.95 },
    { id: 'ceil_bedroom', label: 'click · toggle bedroom ceiling light', posW: toW(4.46, 1.24, 0.455), radius: 0.15, maxDist: 1.95 },
  ];

  // Unified geometric ray picker for ALL 3 ceiling fan + light fixtures (Living, Office, Bedroom):
  //   - Clicking anywhere on the 4 frosted light globes toggles that room's ceiling light
  //   - Clicking anywhere on the 5 fan blades cycles that room's fan speed (off -> lazy -> breezy)
  //   - Identical behavior in every room; zero need to hunt for tiny pull chains!
  const ceilingFixtures = [
    { room: 'living',  u: -4.75, w:  0.20, bladeR: 0.62, lightId: 'ceil_living',  fanId: 'fan_living',  name: 'living' },
    { room: 'office',  u:  2.76, w: -0.10, bladeR: 0.54, lightId: 'ceil_office',  fanId: 'fan_office',  name: 'office' },
    { room: 'bedroom', u:  6.20, w:  0.25, bladeR: 0.58, lightId: 'ceil_bedroom', fanId: 'fan_bedroom', name: 'bedroom' },
  ];
  function pickCeilingFixtureByRay(originW, dirW) {
    if (!collisionGrid || !collisionGrid.R_w2l) return null;
    const oL = [0, 0, 0], dL = [0, 0, 0];
    toL(originW, oL);
    toL(dirW, dL);
    let best = null;
    let bestT = Infinity;
    for (const fx of ceilingFixtures) {
      // 1) Test 4-globe light cluster (oblate ellipsoid centered at (u, 2.445, w), horiz r=0.22m, vert ry=0.095m)
      const invRx = 1.0 / 0.22, invRy = 1.0 / 0.095;
      const ex = (oL[0] - fx.u) * invRx, ey = (oL[1] - 2.445) * invRy, ez = (oL[2] - fx.w) * invRx;
      const dx = dL[0] * invRx, dy = dL[1] * invRy, dz = dL[2] * invRx;
      const A = dx * dx + dy * dy + dz * dz;
      const B = 2.0 * (ex * dx + ey * dy + ez * dz);
      const C = ex * ex + ey * ey + ez * ez - 1.0;
      const disc = B * B - 4.0 * A * C;
      if (disc >= 0 && A > 1e-8) {
        const s = Math.sqrt(disc);
        const t0 = (-B - s) / (2.0 * A);
        const t1 = (-B + s) / (2.0 * A);
        const tHit = t0 > 0.12 ? t0 : t1;
        if (tHit > 0.12 && tHit < 3.4 && tHit < bestT) {
          bestT = tHit;
          best = { id: fx.lightId, dist: tHit, label: `click · toggle ${fx.name} ceiling light` };
        }
      }
      // 2) Test horizontal fan blade plane at y = 2.556 (annulus r in [0.13, bladeR])
      if (Math.abs(dL[1]) > 1e-4) {
        const tPl = (2.556 - oL[1]) / dL[1];
        if (tPl > 0.12 && tPl < 3.5 && tPl < bestT) {
          const hu = oL[0] + dL[0] * tPl;
          const hw = oL[2] + dL[2] * tPl;
          const r = Math.hypot(hu - fx.u, hw - fx.w);
          if (r >= 0.13 && r <= fx.bladeR) {
            bestT = tPl;
            best = { id: fx.fanId, dist: tPl, label: `click · cycle ${fx.name} fan speed` };
          }
        }
      }
    }
    return best;
  }

  const rayOrigin = new pc.Vec3();
  const rayTarget = new pc.Vec3();
  const rayDir = new pc.Vec3();
  const toObj = new pc.Vec3();

  // Exact line-of-sight wall/door/cabinet occluders so switches, mirror LEDs, lamps, TV & pillows NEVER show through walls!
  // Exclude overhead ceiling-fan AABBs (`b[1] >= 2.20 && dx >= 0.85 && dz >= 0.85`) so ceiling fans never block clicking their own blades/bulbs!
  const wallOccluders = ((collisionGrid && collisionGrid.boxes) || []).filter((b) => {
    const dx = b[3] - b[0], dy = b[4] - b[1], dz = b[5] - b[2];
    if (b[1] >= 2.20 && b[4] <= 2.82 && dx >= 0.80 && dz >= 0.80) return false;
    return dy >= 0.32 && Math.max(dx, dy, dz) >= 0.42;
  });
  const tmpOccO = [0, 0, 0];
  const tmpOccD = [0, 0, 0];
  function isRayBlockedByWall(originW, dirW, targetDist) {
    if (wallOccluders.length === 0 || targetDist <= 0.06) return false;
    toL(originW, tmpOccO);
    toL(dirW, tmpOccD);
    const ox = tmpOccO[0], oy = tmpOccO[1], oz = tmpOccO[2];
    const dx = tmpOccD[0], dy = tmpOccD[1], dz = tmpOccD[2];
    const invX = Math.abs(dx) > 1e-7 ? 1 / dx : 1e9;
    const invY = Math.abs(dy) > 1e-7 ? 1 / dy : 1e9;
    const invZ = Math.abs(dz) > 1e-7 ? 1 / dz : 1e9;
    for (let i = 0; i < wallOccluders.length; i++) {
      const b = wallOccluders[i];
      let tx1 = (b[0] - ox) * invX, tx2 = (b[3] - ox) * invX;
      if (tx1 > tx2) { const t = tx1; tx1 = tx2; tx2 = t; }
      let ty1 = (b[1] - oy) * invY, ty2 = (b[4] - oy) * invY;
      if (ty1 > ty2) { const t = ty1; ty1 = ty2; ty2 = t; }
      let tz1 = (b[2] - oz) * invZ, tz2 = (b[5] - oz) * invZ;
      if (tz1 > tz2) { const t = tz1; tz1 = tz2; tz2 = t; }
      const t0 = Math.max(tx1, ty1, tz1);
      const t1 = Math.min(tx2, ty2, tz2);
      if (t0 <= t1 && t0 > 0.02) {
        // Blocked if ray completely exits a wall BEFORE reaching target, OR plunges deep into a solid cabinet/wall!
        if (t1 < targetDist - 0.004 || t0 < targetDist - 0.16) {
          return true;
        }
      }
    }
    return false;
  }

  // Direct click on the hallway mirror LED face (`U ∈ [0.195, 1.185], Y ∈ [0.115, 2.105], W = 0.338`) toggles the mirror LED on/off!
  function pickHallMirrorByRay(originW, dirW) {
    if (!collisionGrid || !collisionGrid.R_w2l) return null;
    const oL = [0, 0, 0], dL = [0, 0, 0];
    toL(originW, oL);
    toL(dirW, dL);
    // Must approach hallway mirror from hallway side (+W looking toward -W)
    if (dL[2] >= -1e-4) return null;
    const t = (0.338 - oL[2]) / dL[2];
    if (t < 0.14 || t > 2.2) return null;
    const hu = oL[0] + dL[0] * t;
    const hy = oL[1] + dL[1] * t;
    if (hu >= 0.195 && hu <= 1.185 && hy >= 0.115 && hy <= 2.105) {
      return { id: 'hall_mirror_lamp', dist: t, label: 'click · toggle hallway mirror led' };
    }
    return null;
  }

  function pickInteractableByRay(origin, dir) {
    if (pillowSys.isDragging()) {
      return { id: 'held_pillow', dist: 0.9, label: pillowSys.getHeldLabel() };
    }
    let best = null;
    let bestT = Infinity;
    for (const item of interactables) {
      toObj.sub2(item.posW, origin);
      const t = toObj.dot(dir);
      if (t < 0.12 || t > item.maxDist) continue;
      const d2 = toObj.lengthSq() - t * t;
      if (d2 <= item.radius * item.radius && t < bestT) {
        if (!isRayBlockedByWall(origin, dir, t)) {
          bestT = t;
          best = item;
        }
      }
    }
    const tvHit = pickTvScreenByRay(origin, dir);
    if (tvHit && tvHit.dist < bestT && !isRayBlockedByWall(origin, dir, tvHit.dist)) {
      bestT = tvHit.dist;
      best = tvHit;
    }
    const siteHit = pickMonitorLinkByRay(origin, dir);
    if (siteHit && siteHit.dist < bestT && !isRayBlockedByWall(origin, dir, siteHit.dist)) {
      bestT = siteHit.dist;
      best = siteHit;
    }
    bensonSite.setHoveredUrl(best && best.id === 'site_link' ? best.url : null);
    const pilHit = pillowSys.pickPillowByRay(origin, dir);
    if (pilHit && pilHit.dist < bestT && !isRayBlockedByWall(origin, dir, pilHit.dist)) {
      bestT = pilHit.dist;
      best = pilHit;
    }
    const socHit = soccerSys.pickByRay(origin, dir);
    if (socHit && socHit.dist < bestT && !isRayBlockedByWall(origin, dir, socHit.dist)) {
      bestT = socHit.dist;
      best = socHit;
    }
    const chHit = pickChairByRay(origin, dir);
    if (chHit && chHit.dist < bestT && !isRayBlockedByWall(origin, dir, chHit.dist)) {
      bestT = chHit.dist;
      best = chHit;
    }
    const fxHit = pickCeilingFixtureByRay(origin, dir);
    if (fxHit && fxHit.dist < bestT && !isRayBlockedByWall(origin, dir, fxHit.dist)) {
      bestT = fxHit.dist;
      best = fxHit;
    }
    const doorHit = pickBathDoorByRay(origin, dir);
    if (doorHit && doorHit.dist < bestT && !isRayBlockedByWall(origin, dir, doorHit.dist)) {
      bestT = doorHit.dist;
      best = doorHit;
    }
    const blHit = pickBlindByRay(origin, dir);
    if (blHit && blHit.dist < bestT && !isRayBlockedByWall(origin, dir, blHit.dist)) {
      bestT = blHit.dist;
      best = blHit;
    }
    const mirHit = pickHallMirrorByRay(origin, dir);
    if (mirHit && mirHit.dist < bestT && !isRayBlockedByWall(origin, dir, mirHit.dist)) {
      bestT = mirHit.dist;
      best = mirHit;
    }
    return best;
  }

  function pickScreen(clientX, clientY) {
    if (!cameraEntity || !cameraEntity.camera) return null;
    const rect = app.graphicsDevice.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    cameraEntity.camera.screenToWorld(sx, sy, cameraEntity.camera.nearClip, rayOrigin);
    cameraEntity.camera.screenToWorld(sx, sy, cameraEntity.camera.nearClip + 2.0, rayTarget);
    rayDir.sub2(rayTarget, rayOrigin).normalize();
    return pickInteractableByRay(cameraEntity.getPosition(), rayDir);
  }

  function pickCenter() {
    if (!cameraEntity) return null;
    return pickInteractableByRay(cameraEntity.getPosition(), cameraEntity.forward);
  }

  function activateItem(item) {
    if (!item) return null;
    if (item.id === 'tv' && liveTv) {
      sound.playFoley('tap');
      const m = liveTv.cycleMode();
      return `lg oled tv · ${m}`;
    }
    if (item.id === 'site_link' || item.id === 'site_home') {
      sound.playFoley('tap');
      window.open(item.url, '_blank', 'noopener');
      return `opening ${item.linkLabel}…`;
    }
    if (item.id === 'living_lamp') return toggleLamp('living');
    if (item.id === 'office_lamp') return toggleLamp('office');
    if (item.id === 'bedroom_lamp') return toggleLamp('bedroom');
    if (item.id === 'happylight') return toggleLamp('happylight');
    if (item.id === 'bath_lamp') return toggleLamp('bath');
    if (item.id === 'hall_mirror_lamp') return toggleLamp('hall_mirror');
    if (item.id === 'hue_bars') return toggleHueBars();
    if (item.id === 'monitors') return toggleMonitors();
    if (item.id === 'ceil_living') return toggleCeilingLight('living');
    if (item.id === 'ceil_office') return toggleCeilingLight('office');
    if (item.id === 'ceil_bedroom') return toggleCeilingLight('bedroom');
    if (item.id === 'ceil_kitchen_uc') return toggleCeilingLight('kitchen_uc');
    if (item.id === 'ceil_kitchen_ceil') return toggleCeilingLight('kitchen_ceil');
    if (item.id === 'echo_dot') {
      echoSwirlUntil = totalTime + 3.6;
      sound.playFoley('alexa');
      return 'echo dot · listening…';
    }
    if (item.id === 'tidbyt' && callbacks.onTapTidbyt) {
      sound.playFoley('tap');
      return callbacks.onTapTidbyt();
    }
    if (item.id === 'vinyl') {
      sound.playFoley('tap');
      return cycleVinylCover();
    }
    if (item.id === 'fan') {
      sound.playFoley('switch');
      return `ceiling fans · ${cycleFan()}`;
    }
    if (item.id === 'fan_living') {
      sound.playFoley('switch');
      return `living fan · ${cycleFan('living')}`;
    }
    if (item.id === 'fan_office') {
      sound.playFoley('switch');
      return `office fan · ${cycleFan('office')}`;
    }
    if (item.id === 'fan_bedroom') {
      sound.playFoley('switch');
      return `bedroom fan · ${cycleFan('bedroom')}`;
    }
    if (item.id === 'bath_door') {
      sound.playFoley('switch');
      return toggleBathDoor();
    }
    if (item.id === 'pillow') {
      return pillowSys.beginGrab(item);
    }
    if (item.id === 'held_pillow') {
      return pillowSys.throwHeld(null);
    }
    if (item.id === 'soccer') {
      return soccerSys.kickFromCamera();
    }
    if (item.id === 'office_chair') {
      return spinAndRollChairFromCamera();
    }
    if (item.id === 'blind' && item.blind) {
      return toggleBlind(item.blind);
    }
    return null;
  }

  // Shared true-pivot reparent helper: restores exact physical hinges/shafts/headrails even after meshopt bbox recentering!
  function reparentToAptPivot(nodes, pivName, pivU, pivY, pivW) {
    if (!nodes || !nodes.length || !collisionGrid || !collisionGrid.R_l2w) return null;
    const pivEnt = new pc.Entity(pivName);
    pivEnt.setPosition(toW(pivU, pivY, pivW));
    const R = collisionGrid.R_l2w;
    const m4 = new pc.Mat4().set([
      R[0][0], R[1][0], R[2][0], 0,
      R[0][1], R[1][1], R[2][1], 0,
      R[0][2], R[1][2], R[2][2], 0,
      0, 0, 0, 1,
    ]);
    const pivBaseQ = new pc.Quat().setFromMat4(m4);
    pivEnt.setRotation(pivBaseQ);
    rootEntity.addChild(pivEnt);
    for (const ent of nodes) {
      const wp = ent.getPosition().clone();
      const wr = ent.getRotation().clone();
      ent.reparent(pivEnt);
      ent.setPosition(wp);
      ent.setRotation(wr);
    }
    return { ent: pivEnt, baseQ: pivBaseQ.clone(), tmpQ: new pc.Quat(), outQ: new pc.Quat() };
  }

  // Animated pivoted nodes: 3D Sun Clock hands, 14 Plants, 3 Ceiling Fans, Hinged Bathroom Door
  const sunHands = {
    h: rootEntity.findByName('anim_sun_hand_h'),
    m: rootEntity.findByName('anim_sun_hand_m'),
    s: rootEntity.findByName('anim_sun_hand_s'),
  };
  const fanNodeSpecs = [
    ['living',  'anim_ceiling_fan'], ['living',  'anim_ceiling_fan_s0'], ['living',  'anim_ceiling_fan_s1'],
    ['office',  'anim_office_fan'],  ['office',  'anim_office_fan_s0'],  ['office',  'anim_office_fan_s1'],
    ['bedroom', 'anim_bedroom_fan'], ['bedroom', 'anim_bedroom_fan_s0'], ['bedroom', 'anim_bedroom_fan_s1'],
  ];
  const fanEntries = [];
  for (const [room, name] of fanNodeSpecs) {
    const ent = rootEntity.findByName(name);
    if (ent) fanEntries.push({ room, ent });
  }
  const fanNodes = fanEntries.map((e) => e.ent);

  // Interactive Hinged Bathroom Door (`anim_bath_door*` including over-door towel rack & hanging towels, reparented onto left-jamb hinge pivot at U=-0.566, W=0.252)
  const bathDoorNodes = rootEntity.find((e) => typeof e.name === 'string' && e.name.startsWith('anim_bath_door'));
  const bathDoorBases = [];
  const bathDoorPiv = reparentToAptPivot(bathDoorNodes, 'bath-door-hinge-pivot', -0.566, 0.0, 0.252);
  if (bathDoorPiv) bathDoorBases.push(bathDoorPiv);
  let bathDoorOpen = true;
  let bathDoorAngle = 92.0;
  let bathDoorTarget = 92.0;
  function applyBathDoorRotation() {
    for (const bd of bathDoorBases) {
      bd.tmpQ.setFromEulerAngles(0, bathDoorAngle, 0);
      bd.outQ.mul2(bd.baseQ, bd.tmpQ);
      bd.ent.setLocalRotation(bd.outQ);
    }
  }
  applyBathDoorRotation();
  function toggleBathDoor() {
    bathDoorOpen = !bathDoorOpen;
    bathDoorTarget = bathDoorOpen ? 92.0 : 0.0;
    lightingDirty = true;
    return bathDoorOpen ? 'bathroom door · open' : 'bathroom door · closed';
  }
  function pickBathDoorByRay(originW, dirW) {
    if (!bathDoorBases.length || !collisionGrid || !collisionGrid.R_w2l) return null;
    const oL = [0, 0, 0], dL = [0, 0, 0];
    toL(originW, oL);
    toL(dirW, dL);
    // Door hinge at (-0.566, 0, 0.252); door tangent along (cos a, -sin a), normal along (sin a, cos a)
    const rad = bathDoorAngle * Math.PI / 180;
    const tx = Math.cos(rad), tz = -Math.sin(rad);
    const nx = Math.sin(rad), nz = Math.cos(rad);
    const denom = dL[0] * nx + dL[2] * nz;
    if (Math.abs(denom) < 1e-4) return null;
    const px = -0.566 + 0.018 * nx, pz = 0.252 + 0.018 * nz;
    const t = ((px - oL[0]) * nx + (pz - oL[2]) * nz) / denom;
    if (t < 0.14 || t > 2.1) return null;
    const hu = oL[0] + dL[0] * t;
    const hy = oL[1] + dL[1] * t;
    const hw = oL[2] + dL[2] * t;
    const along = (hu - px) * tx + (hw - pz) * tz;
    if (along >= 0.0 && along <= 0.58 && hy >= 0.02 && hy <= 2.07) {
      return { id: 'bath_door', dist: t, label: bathDoorOpen ? 'click · close bathroom door' : 'click · open bathroom door' };
    }
    return null;
  }

  const plants = [];
  const danglingCoats = [];
  const captureBase = (ent) => {
    const q = ent.getLocalRotation().clone();
    return { ent, baseQ: q, tmpQ: new pc.Quat(), outQ: new pc.Quat() };
  };
  const walk = (node) => {
    const n = node.name || '';
    if (n.startsWith('anim_hang_') || n.startsWith('anim_plant_')) {
      const isHang = n.startsWith('anim_hang_');
      const idx = plants.length;
      plants.push({
        ...captureBase(node),
        name: n,
        isHang,
        phase: idx * 1.37 + 0.4,
        freq: isHang ? 0.62 + (idx % 3) * 0.14 : 0.78 + (idx % 5) * 0.12,
        amp: isHang ? 1.55 : 0.78,
      });
    } else if (n.startsWith('anim_coat_')) {
      const idx = danglingCoats.length;
      const isHat = n.includes('hat');
      // Capture real 3D garment vertex buffers for live soft-body hanging cloth bending (collar pinned at peg, hem & sleeves ripple!)
      const clothMeshes = [];
      if (!isHat) {
        const rcs = node.render ? [node.render] : node.findComponents('render');
        for (const rc of rcs) {
          for (const mi of rc.meshInstances || []) {
            const m = mi.mesh;
            const prep = prepareDeformableMesh(m);
            if (!prep || prep.vCount < 3) continue;
            const posArr = prep.restPos;
            let mnY = Infinity, mxY = -Infinity;
            for (let vi = 1; vi < posArr.length; vi += 3) {
              if (posArr[vi] < mnY) mnY = posArr[vi];
              if (posArr[vi] > mxY) mxY = posArr[vi];
            }
            const locH = Math.max(0.15, mxY - mnY);
            clothMeshes.push({
              mesh: m,
              restPos: prep.restPos,
              curPos: prep.curPos,
              minY: mnY,
              maxY: mxY,
              h: locH,
              ampScale: locH / 0.72,
            });
          }
        }
      }
      danglingCoats.push({
        ...captureBase(node),
        name: n,
        isHat,
        clothMeshes,
        lastClothMs: 0,
        phase: idx * 1.9 + 0.5,
        freq: isHat ? 1.35 : 0.96 + (idx % 3) * 0.16,
        amp: isHat ? 1.4 : 2.8,
        ax: 0, az: 0, vx: 0, vz: 0,
      });
    }
    for (const ch of node.children || []) walk(ch);
  };
  walk(rootEntity);

  const sunBase = {
    h: sunHands.h ? (reparentToAptPivot([sunHands.h], 'sun-hand-h-piv', 4.692, 2.26, 0.89) || captureBase(sunHands.h)) : null,
    m: sunHands.m ? (reparentToAptPivot([sunHands.m], 'sun-hand-m-piv', 4.692, 2.26, 0.89) || captureBase(sunHands.m)) : null,
    s: sunHands.s ? (reparentToAptPivot([sunHands.s], 'sun-hand-s-piv', 4.692, 2.26, 0.89) || captureBase(sunHands.s)) : null,
  };
  const fanBases = [];
  for (const [room, fu, fw] of [['living', -4.75, 0.20], ['office', 2.76, -0.10], ['bedroom', 6.20, 0.25]]) {
    const rNodes = fanEntries.filter((e) => e.room === room).map((e) => e.ent);
    const fp = reparentToAptPivot(rNodes, `fan-hub-piv-${room}`, fu, 2.556, fw);
    if (fp) fanBases.push({ ...fp, room });
  }
  // Exclude spinning fan blades from static room cubemap shadows (avoids 180 full-scene shadow passes/sec & frozen ghost blades!)
  // Instead, project crisp, soft 60 FPS rotating 5-blade shadows onto each ceiling using lightweight 2-triangle decals!
  for (const fn of fanNodes) {
    const rcs = fn.render ? [fn.render] : fn.findComponents('render');
    for (const rc of rcs) {
      rc.castShadows = false;
    }
  }
  const fanShadowProjectors = [];
  if (collisionGrid && collisionGrid.R_l2w) {
    // Shared soft-penumbra 5-blade ceiling shadow texture (matches exact 4-bulb frosted tulip upward projection!)
    const fcv = document.createElement('canvas');
    fcv.width = 256;
    fcv.height = 256;
    const fctx = fcv.getContext('2d');
    fctx.clearRect(0, 0, 256, 256);
    fctx.save();
    fctx.translate(128, 128);
    fctx.filter = 'blur(7px)';
    fctx.fillStyle = 'rgba(20, 14, 10, 0.92)';
    // Subtle central motor-housing shadow hub
    fctx.beginPath();
    fctx.arc(0, 0, 26, 0, Math.PI * 2);
    fctx.fill();
    // 5 tapered fan blade shadows matching build_semantic_apartment.py (ang = k * 2pi/5 + 0.3)
    for (let k = 0; k < 5; k++) {
      const ang = k * ((Math.PI * 2) / 5.0) + 0.3;
      fctx.save();
      fctx.rotate(-ang);
      fctx.beginPath();
      fctx.moveTo(22, -7.5);
      fctx.lineTo(108, -17.5);
      fctx.quadraticCurveTo(116, 0, 108, 17.5);
      fctx.lineTo(22, 7.5);
      fctx.closePath();
      fctx.fill();
      fctx.restore();
    }
    fctx.restore();
    // Soft radial vignette fade toward outer edge so shadow tapers naturally into ceiling falloff
    fctx.globalCompositeOperation = 'destination-in';
    const rg = fctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    rg.addColorStop(0.0, 'rgba(0,0,0,0.90)');
    rg.addColorStop(0.65, 'rgba(0,0,0,0.78)');
    rg.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    fctx.fillStyle = rg;
    fctx.fillRect(0, 0, 256, 256);
    fctx.globalCompositeOperation = 'source-over';

    const fTex = new pc.Texture(device, {
      name: 'fan-ceil-shadow-tex',
      width: 256,
      height: 256,
      format: pc.PIXELFORMAT_RGBA8,
      magFilter: pc.FILTER_LINEAR,
      minFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      mipmaps: false,
    });
    fTex.setSource(fcv);

    // Local apartment Y-rotation matrix for aligning decals with R_l2w
    const Rm = collisionGrid.R_l2w;
    const m4 = new pc.Mat4();
    m4.set([
      Rm[0][0], Rm[1][0], Rm[2][0], 0,
      Rm[0][1], Rm[1][1], Rm[2][1], 0,
      Rm[0][2], Rm[1][2], Rm[2][2], 0,
      0, 0, 0, 1,
    ]);
    const aptBaseQ = new pc.Quat().setFromMat4(m4);

    for (const [room, fu, fw, rad] of [
      ['living',  -4.75,  0.20, 1.48],
      ['office',   2.76, -0.10, 1.24],
      ['bedroom',  6.20,  0.25, 1.38],
    ]) {
      const fMat = new pc.StandardMaterial();
      fMat.name = `fan_shadow_proj_${room}`;
      fMat.useLighting = false;
      fMat.diffuse.set(0, 0, 0);
      fMat.emissive.set(0, 0, 0);
      fMat.opacityMap = fTex;
      fMat.opacityMapChannel = 'a';
      fMat.opacity = 0.30;
      fMat.blendType = pc.BLEND_NORMAL;
      fMat.depthWrite = false;
      fMat.cull = pc.CULLFACE_NONE;
      fMat.update();

      const mesh = new pc.Mesh(device);
      const s = rad;
      mesh.setPositions([-s, 0, -s, s, 0, -s, s, 0, s, -s, 0, s]);
      mesh.setNormals([0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0]);
      mesh.setUvs(0, [0, 0, 1, 0, 1, 1, 0, 1]);
      mesh.setIndices([0, 1, 2, 0, 2, 3]);
      mesh.update();

      const mi = new pc.MeshInstance(mesh, fMat);
      const ent = new pc.Entity(`fan-shadow-${room}`);
      ent.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false });
      const wp = toW(fu, 2.811, fw);
      ent.setPosition(wp);
      ent.setLocalRotation(aptBaseQ);
      app.root.addChild(ent);
      fanShadowProjectors.push({ room, ent, mat: fMat, baseQ: aptBaseQ.clone(), tmpQ: new pc.Quat(), outQ: new pc.Quat(), curOp: 0.30 });
    }
  }
  const uaStr = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const isInAppGpu = /Instagram|FBAN|FBAV|TikTok|BytedanceWebview|Snapchat|Line\/|Twitter|LinkedInApp|MicroMessenger|wv\)|; wv/i.test(uaStr);
  const isMobileGpu = isInAppGpu || /iPhone|iPad|iPod|Android|Mobile/i.test(uaStr) || (
    (typeof window !== 'undefined') && (
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      window.innerWidth <= 768
    )
  );
  const fanAngles = { living: 0, office: 0, bedroom: 0 };
  const fanRoomSpeeds = { living: 2, office: 2, bedroom: 2 };
  const FAN_SPEED_NAMES = ['off', 'low', 'medium', 'turbo'];
  const FAN_DEG_PER_SEC = [0.0, 95.0, 210.0, 420.0];
  let fanSpeedMode = 2;
  let lastFanShadowMs = 0;
  const tmpCamLocal = [0, 0, 0];
  function cycleFan(room = null) {
    if (room && room in fanRoomSpeeds) {
      fanRoomSpeeds[room] = (fanRoomSpeeds[room] + 1) % 4;
      fanSpeedMode = Math.max(fanRoomSpeeds.living, fanRoomSpeeds.office, fanRoomSpeeds.bedroom);
      return FAN_SPEED_NAMES[fanRoomSpeeds[room]];
    }
    fanSpeedMode = (fanSpeedMode + 1) % 4;
    fanRoomSpeeds.living = fanSpeedMode;
    fanRoomSpeeds.office = fanSpeedMode;
    fanRoomSpeeds.bedroom = fanSpeedMode;
    return FAN_SPEED_NAMES[fanSpeedMode];
  }

  // Interactive Venetian Blinds on ALL 4 windows (`win0`, `win1`, `winE_N`, `winE_S`)
  // Pivot is at exact top under headrail -> scaling local Y between 0.06 (open) and 1.0 (closed) raises/lowers smoothly!
  const blindSpecs = [
    { key: 'win0',   node: 'anim_blind_win0',   room: 'living',  u: -6.10, w0: -0.96, w1: -0.32, y0: 1.15, y1: 2.46, piv: [-6.19, 2.42, -0.64], initDrop: 0.60, label: 'living north blinds' },
    { key: 'win1',   node: 'anim_blind_win1',   room: 'living',  u: -6.10, w0:  0.53, w1:  1.23, y0: 0.88, y1: 2.46, piv: [-6.19, 2.42,  0.88], initDrop: 0.06, label: 'living south blinds' },
    { key: 'winE_N', node: 'anim_blind_winE_N', room: 'bedroom', u:  7.76, w0: -1.04, w1: -0.34, y0: 0.88, y1: 2.43, piv: [ 7.83, 2.39, -0.69], initDrop: 0.96, label: 'bedroom north blinds' },
    { key: 'winE_S', node: 'anim_blind_winE_S', room: 'bedroom', u:  7.76, w0:  0.44, w1:  1.14, y0: 0.88, y1: 2.43, piv: [ 7.83, 2.39,  0.79], initDrop: 0.92, label: 'bedroom south blinds' },
  ];
  const blinds = [];
  for (const bs of blindSpecs) {
    const rawEnt = rootEntity.findByName(bs.node);
    if (!rawEnt) continue;
    const bPiv = reparentToAptPivot([rawEnt], `blind-head-piv-${bs.key}`, bs.piv[0], bs.piv[1], bs.piv[2]);
    const ent = bPiv ? bPiv.ent : rawEnt;
    ent.setLocalScale(1.0, bs.initDrop, 1.0);
    blinds.push({ ...bs, ent, curDrop: bs.initDrop, targetDrop: bs.initDrop });
  }
  function pickBlindByRay(originW, dirW) {
    if (!blinds.length || !collisionGrid || !collisionGrid.R_w2l) return null;
    const oL = [0, 0, 0], dL = [0, 0, 0];
    toL(originW, oL);
    toL(dirW, dL);
    let best = null;
    let bestT = Infinity;
    for (const b of blinds) {
      if (Math.abs(dL[0]) < 1e-5) continue;
      const t = (b.u - oL[0]) / dL[0];
      if (t < 0.20 || t > 2.6 || t >= bestT) continue;
      const hy = oL[1] + dL[1] * t;
      const hw = oL[2] + dL[2] * t;
      if (hy >= b.y0 && hy <= b.y1 && hw >= b.w0 && hw <= b.w1) {
        bestT = t;
        const isClosed = b.targetDrop > 0.45;
        best = {
          id: 'blind',
          blind: b,
          dist: t,
          label: isClosed ? `click · open ${b.label}` : `click · close ${b.label}`,
        };
      }
    }
    return best;
  }
  function toggleBlind(b) {
    if (!b) return null;
    const willOpen = b.targetDrop > 0.45;
    b.targetDrop = willOpen ? 0.06 : 0.98;
    sound.playFoley('switch');
    return `${b.label} · ${willOpen ? 'opening' : 'closing'}`;
  }

  // Interactive Rollable & Spinnable Office Desk Chair (`phys_chair_base` + `phys_chair_seat`,
  // reparented onto true floor hydraulic-shaft pivots at (2.98, 0, -0.18) so spinning stays dead-on the gas piston!)
  const rawChairBase = rootEntity.findByName('phys_chair_base');
  const rawChairSeat = rootEntity.findByName('phys_chair_seat');
  const chairBasePiv = rawChairBase ? reparentToAptPivot([rawChairBase], 'chair-base-pivot', 2.98, 0.0, -0.18) : null;
  const chairSeatPiv = rawChairSeat ? reparentToAptPivot([rawChairSeat], 'chair-seat-pivot', 2.98, 0.0, -0.18) : null;
  const chairBaseEnt = chairBasePiv ? chairBasePiv.ent : rawChairBase;
  const chairSeatEnt = chairSeatPiv ? chairSeatPiv.ent : rawChairSeat;
  const chairState = {
    exists: Boolean(chairBaseEnt && chairSeatEnt),
    u: 2.98, w: -0.18,
    homeU: 2.98, homeW: -0.18,
    vu: 0, vw: 0,
    baseYaw: 0,
    seatYaw: 0,
    seatSpinVel: 0,
    baseQ0: chairBasePiv ? chairBasePiv.baseQ.clone() : (chairBaseEnt ? chairBaseEnt.getLocalRotation().clone() : new pc.Quat()),
    seatQ0: chairSeatPiv ? chairSeatPiv.baseQ.clone() : (chairSeatEnt ? chairSeatEnt.getLocalRotation().clone() : new pc.Quat()),
    tmpQ: new pc.Quat(),
    outQ: new pc.Quat(),
    spinDir: 1,
    moving: false,
  };
  function syncChairTransforms() {
    if (!chairState.exists || !collisionGrid || !collisionGrid.R_l2w) return;
    const pW = mulMat3(collisionGrid.R_l2w, chairState.u, 0, chairState.w);
    chairBaseEnt.setPosition(pW.x, pW.y, pW.z);
    chairSeatEnt.setPosition(pW.x, pW.y, pW.z);
    chairState.tmpQ.setFromEulerAngles(0, chairState.baseYaw, 0);
    chairState.outQ.mul2(chairState.baseQ0, chairState.tmpQ);
    chairBaseEnt.setLocalRotation(chairState.outQ);
    chairState.tmpQ.setFromEulerAngles(0, chairState.seatYaw, 0);
    chairState.outQ.mul2(chairState.seatQ0, chairState.tmpQ);
    chairSeatEnt.setLocalRotation(chairState.outQ);
  }
  function pickChairByRay(originW, dirW) {
    if (!chairState.exists || !collisionGrid || !collisionGrid.R_w2l) return null;
    const oL = [0, 0, 0], dL = [0, 0, 0];
    toL(originW, oL);
    toL(dirW, dL);
    // Test vertical cylinder centered at (chairState.u, chairState.w), radius 0.36m, height 0.05..1.32m
    const dx = chairState.u - oL[0];
    const dy = 0.68 - oL[1];
    const dz = chairState.w - oL[2];
    const t = dx * dL[0] + dy * dL[1] + dz * dL[2];
    if (t < 0.20 || t > 2.25) return null;
    const hu = oL[0] + dL[0] * t;
    const hy = oL[1] + dL[1] * t;
    const hw = oL[2] + dL[2] * t;
    if (hy < 0.02 || hy > 1.35) return null;
    const r2 = (hu - chairState.u) ** 2 + (hw - chairState.w) ** 2;
    if (r2 > 0.38 * 0.38) return null;
    return { id: 'office_chair', dist: t, label: 'click · spin & roll desk chair' };
  }
  function spinAndRollChairFromCamera() {
    if (!chairState.exists || !cameraEntity) return null;
    const cL = [0, 0, 0];
    toL(cameraEntity.getPosition(), cL);
    let du = chairState.u - cL[0];
    let dw = chairState.w - cL[2];
    const d = Math.hypot(du, dw) || 1.0;
    du /= d; dw /= d;
    // Juicy swivel spin + smooth caster roll nudge!
    chairState.spinDir = -chairState.spinDir;
    chairState.seatSpinVel += chairState.spinDir * (480 + Math.random() * 180);
    chairState.vu += du * 0.85;
    chairState.vw += dw * 0.85;
    sound.playFoley('tap');
    return 'desk chair · spin & roll!';
  }
  function updateChair(dt, camPosW, camVelW) {
    if (!chairState.exists || !collisionGrid || !collisionGrid.R_w2l) return false;
    // Physical bump-roll when camera flies close to the chair!
    if (camPosW) {
      const cL = [0, 0, 0];
      toL(camPosW, cL);
      if (cL[1] >= 0.05 && cL[1] <= 1.48) {
        const du = chairState.u - cL[0];
        const dw = chairState.w - cL[2];
        const dist = Math.hypot(du, dw);
        const minR = 0.56;
        if (dist < minR && dist > 1e-4) {
          const nx = du / dist, nz = dw / dist;
          const pen = minR - dist;
          chairState.u += nx * pen * 0.65;
          chairState.w += nz * pen * 0.65;
          const vL = [0, 0, 0];
          if (camVelW) toL(camVelW, vL);
          const vn = Math.max(0.35, vL[0] * nx + vL[2] * nz);
          chairState.vu += nx * vn * 1.15;
          chairState.vw += nz * vn * 1.15;
          // Tangential bump adds fun swivel spin too!
          const cross = nx * vL[2] - nz * vL[0];
          chairState.seatSpinVel += Math.max(-280, Math.min(280, cross * 190 + (pen * 260)));
        }
      }
    }
    const speed = Math.hypot(chairState.vu, chairState.vw);
    if (speed > 0.002 || Math.abs(chairState.seatSpinVel) > 0.25) {
      chairState.u += chairState.vu * dt;
      chairState.w += chairState.vw * dt;
      // Soft rolling bounds inside the open office floor (clear of Jarvis desk, wicker basket, closets & walls!)
      const uMin = 2.30, uMax = 3.52, wMin = -0.36, wMax = 0.82;
      if (chairState.u < uMin) { chairState.u = uMin; chairState.vu = Math.abs(chairState.vu) * 0.35; }
      if (chairState.u > uMax) { chairState.u = uMax; chairState.vu = -Math.abs(chairState.vu) * 0.35; }
      if (chairState.w < wMin) { chairState.w = wMin; chairState.vw = Math.abs(chairState.vw) * 0.35; }
      if (chairState.w > wMax) { chairState.w = wMax; chairState.vw = -Math.abs(chairState.vw) * 0.35; }
      // Caster rolling friction & ball-bearing swivel decay
      const linDecay = Math.exp(-3.2 * dt);
      chairState.vu *= linDecay;
      chairState.vw *= linDecay;
      chairState.seatYaw = (chairState.seatYaw + chairState.seatSpinVel * dt) % 360.0;
      chairState.seatSpinVel *= Math.exp(-1.15 * dt);
      // Base gently rotates a touch while rolling
      chairState.baseYaw = (chairState.baseYaw + (chairState.vu * 28.0 - chairState.vw * 22.0) * dt) % 360.0;
      syncChairTransforms();
      chairState.moving = true;
      return true;
    }
    chairState.moving = false;
    return false;
  }

  // Assign logical peg U positions & depth layers to dangling coats for live jacket-vs-jacket collision!
  const coatPegU = { anim_coat_greenflan: -2.645, anim_coat_redflan: -2.500, anim_coat_puffer: -2.355 };
  const coatBodies = danglingCoats
    .filter((ct) => !ct.isHat && coatPegU[ct.name] !== undefined)
    .map((ct) => { ct.pegU = coatPegU[ct.name]; return ct; })
    .sort((a, b) => a.pegU - b.pegU);

  // Permanent on-demand room shadows (eliminates ALL living room shadow pop-in while staying fast at 60 FPS!)
  const roomShadowLights = ['ceil-living', 'ceil-office', 'ceil-bedroom', 'lamp-bath-vanity'];
  const shadowInitDone = new Set();
  function refreshRoomShadows(names = roomShadowLights) {
    if (!practicalLightsRoot) return;
    for (const nm of names) {
      const le = lightMap.get(nm);
      if (le && le.enabled && le.light && le.light.castShadows) {
        le.light.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME;
      }
    }
  }

  let totalTime = 0;
  let flapPhase = 0;
  let emaFrameMs = 16.7;
  const tmpDiff = new pc.Vec3();
  const tmpRef = new pc.Vec3();
  const tmpToM = new pc.Vec3();

  function positionMirrorCamera(m, eyeW) {
    tmpDiff.sub2(eyeW, m.centerW);
    const dPlane = Math.max(0.08, tmpDiff.dot(m.normalW));
    tmpRef.set(
      eyeW.x - 2.0 * dPlane * m.normalW.x,
      eyeW.y - 2.0 * dPlane * m.normalW.y,
      eyeW.z - 2.0 * dPlane * m.normalW.z
    );
    m.camEnt.setPosition(tmpRef);
    m.camEnt.setRotation(m.camQuat);

    tmpToM.sub2(m.centerW, tmpRef);
    const cx = tmpToM.dot(m.camX);
    const cy = tmpToM.dot(m.camY);
    const near = Math.max(0.02, dPlane + 0.0015);
    const scale = near / dPlane;
    m.frustumState.l = (cx - m.w * 0.5) * scale;
    m.frustumState.r = (cx + m.w * 0.5) * scale;
    m.frustumState.b = (cy - m.h * 0.5) * scale;
    m.frustumState.t = (cy + m.h * 0.5) * scale;
    m.frustumState.near = near;
    // Far clip MUST be measured beyond the mirror glass (`near + farDepth`), NEVER fixed from reflected eye!
    // Otherwise stepping back into the hallway makes `far` clip the back wall to brown clearColor!
    m.frustumState.far = near + (m.farDepth || 7.5);
    // Update official nearClip/farClip setters so PlayCanvas rebuilds projectionMatrix & oblique frustum culling planes!
    m.camEnt.camera.nearClip = near;
    m.camEnt.camera.farClip = m.frustumState.far;
  }

  function update(dt, state, simEnabled) {
    if (!simEnabled) {
      if (mirrorSys) {
        for (const m of mirrorSys.mirrors) m.camEnt.enabled = false;
      }
      drone.root.enabled = false;
      return;
    }

    const safeDt = Math.min(dt, 0.05);
    totalTime += safeDt;
    emaFrameMs = emaFrameMs * 0.88 + Math.min(80.0, Math.max(4.0, dt * 1000.0)) * 0.12;
    const perfNow = performance.now();
    const wx = bensonSite.getWeather();

    // Local camera position cached ONCE per frame for smart room-proximity CPU/upload culling (zero visual difference!)
    const camPosFrame = cameraEntity ? cameraEntity.getPosition() : null;
    let camU = -3.0, camW = 0.0;
    if (camPosFrame) {
      toL(camPosFrame, tmpCamLocal);
      camU = tmpCamLocal[0];
      camW = tmpCamLocal[2];
    }

    // A) Live animated bensonperry.com on left curved 34" ultrawide (only upload when monitors are ON & camera is near office!)
    if (siteState && monitorsOn && (siteState.frames < 2 || (camU > 0.5 && camU < 4.9)) && perfNow - siteState.lastDrawMs >= (isMobileGpu ? 500 : 240)) {
      siteState.lastDrawMs = perfNow;
      bensonSite.drawFullMonitor();
      siteState.tex.upload();
      siteState.frames++;
    }

    // B) Live Brooklyn weather windows (respects live / day / dusk / night lighting override!)
    const effWx = timeOfDayMode === 'day'
      ? { ...wx, night: 0, dusk: 0 }
      : timeOfDayMode === 'dusk'
        ? { ...wx, night: 0.80, dusk: 0.96 }
        : timeOfDayMode === 'night'
          ? { ...wx, night: 1.0, dusk: 0.0 }
          : wx;
    if (winWeather) {
      winWeather.update(effWx, totalTime, perfNow, isMobileGpu);
    }

    // C) Live interactive LG OLED TV (only upload when camera is in Living / Kitchen — skips 2.3MB upload in Hallway/Office/Bedroom!)
    if (liveTv && camU < -0.5) {
      liveTv.update(totalTime, perfNow, presence, isMobileGpu);
    }

    // D) Live 3D Bedroom Sun Clock hands
    if (sunBase.h || sunBase.m || sunBase.s) {
      const t = getNycTimeDetailed();
      const secExact = t.s + t.ms / 1000.0;
      const minExact = t.m + secExact / 60.0;
      const hrExact = (t.h % 12) + minExact / 60.0;
      const applyHand = (hb, deg) => {
        if (!hb) return;
        hb.tmpQ.setFromEulerAngles(-deg, 0, 0);
        hb.outQ.mul2(hb.baseQ, hb.tmpQ);
        hb.ent.setLocalRotation(hb.outQ);
      };
      applyHand(sunBase.h, hrExact * 30.0);
      applyHand(sunBase.m, minExact * 6.0);
      applyHand(sunBase.s, secExact * 6.0);
    }

    // E) Gently swaying indoor plants + soft-body dangling coats & hat on entryway coat rack!
    const windBoost = 1.0 + Math.min(0.65, (wx.wind || 6) / 28.0);
    for (const pl of plants) {
      const a1 = Math.sin(totalTime * pl.freq + pl.phase);
      const a2 = Math.sin(totalTime * (pl.freq * 0.57) + pl.phase * 1.9);
      const rx = (a1 * 0.65 + a2 * 0.35) * pl.amp * windBoost;
      const rz = (Math.cos(totalTime * (pl.freq * 0.83) + pl.phase) * 0.65 + a2 * 0.35) * pl.amp * windBoost;
      pl.tmpQ.setFromEulerAngles(rx, 0, rz);
      pl.outQ.mul2(pl.baseQ, pl.tmpQ);
      pl.ent.setLocalRotation(pl.outQ);
    }
    if (danglingCoats.length > 0 && cameraEntity) {
      const cPos = cameraEntity.getPosition();
      const fanDraft = fanSpeedMode >= 3 ? 2.4 : (fanSpeedMode === 2 ? 1.65 : (fanSpeedMode === 1 ? 1.15 : 0.65));
      for (const ct of danglingCoats) {
        // Gentle pendulum drift + physical brush-past nudge when camera flies close to the coat rack!
        const wPos = ct.ent.getPosition();
        const dx = wPos.x - cPos.x;
        const dy = (wPos.y - 0.35) - cPos.y;
        const dz = wPos.z - cPos.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < 0.72 * 0.72 && state && state.vel && state.vel.lengthSq() > 0.04) {
          const push = (1.0 - Math.sqrt(dSq) / 0.72) * 38.0 * safeDt;
          ct.vx += Math.max(-18, Math.min(18, state.vel.z * push));
          ct.vz += Math.max(-18, Math.min(18, -state.vel.x * push));
        }
        // Damped spring pendulum returning toward gentle hanging sway
        const tgtX = Math.sin(totalTime * ct.freq + ct.phase) * ct.amp * fanDraft * 0.45;
        const tgtZ = Math.cos(totalTime * (ct.freq * 0.77) + ct.phase) * ct.amp * fanDraft * 0.70;
        const k = ct.isHat ? 24.0 : 14.0;
        const damp = ct.isHat ? 4.8 : 2.8;
        ct.vx += ((tgtX - ct.ax) * k - ct.vx * damp) * safeDt;
        ct.vz += ((tgtZ - ct.az) * k - ct.vz * damp) * safeDt;
        ct.ax = Math.max(-12, Math.min(12, ct.ax + ct.vx * safeDt));
        ct.az = Math.max(-12, Math.min(12, ct.az + ct.vz * safeDt));
      }
      // Live jacket-vs-jacket collision & momentum transfer between adjacent hanging coats (ZERO clipping!)
      for (let ci = 0; ci < coatBodies.length - 1; ci++) {
        const a = coatBodies[ci];
        const b = coatBodies[ci + 1];
        // Bottom hem lateral U position (az tilts coat left/right along U)
        const armLen = 0.34;
        const hemA = a.pegU + Math.sin((a.az * Math.PI) / 180.0) * armLen;
        const hemB = b.pegU + Math.sin((b.az * Math.PI) / 180.0) * armLen;
        const minSep = 0.132;
        if (hemA + minSep > hemB) {
          const overlap = (hemA + minSep) - hemB;
          const pushDeg = (overlap * 0.52 / armLen) * (180.0 / Math.PI);
          a.az = Math.max(-12, a.az - pushDeg);
          b.az = Math.min(12, b.az + pushDeg);
          // Transfer horizontal swing momentum like soft fabric bumping into its neighbor!
          if (a.vz > b.vz) {
            const avg = 0.5 * (a.vz + b.vz);
            const rel = a.vz - b.vz;
            a.vz = avg - rel * 0.25;
            b.vz = avg + rel * 0.35;
          }
        }
      }
      const nearEntryCoats = camU < -0.3 && camW > -0.5;
      for (const ct of danglingCoats) {
        if (ct.clothMeshes && ct.clothMeshes.length > 0) {
          // Real-time soft-body cloth bend on the 3D garment vertices (skipped when camera is in Office/Bedroom -> saves 15k vert uploads!)
          if (nearEntryCoats && perfNow - ct.lastClothMs >= (isMobileGpu ? 95 : 42)) {
            ct.lastClothMs = perfNow;
            const bendU = (ct.az * Math.PI) / 180.0;
            const bendW = (ct.ax * Math.PI) / 180.0;
            for (const cm of ct.clothMeshes) {
              const rp = cm.restPos, cp = cm.curPos, mxY = cm.maxY, invH = 1.0 / cm.h;
              for (let i = 0; i < rp.length; i += 3) {
                const rx = rp[i], ry = rp[i + 1], rz = rp[i + 2];
                const drop = Math.max(0, Math.min(1, (mxY - ry) * invH));
                const flex = drop * drop;
                // Secondary traveling hem ripple + quadratic gravity drape sway (clamped so coats never clip neighbors or wall!)
                const sc = cm.ampScale || 1.0;
                const rip = Math.sin(totalTime * 2.2 + ct.phase - drop * 2.6 + rx * 6.5) * 0.0055 * flex * fanDraft;
                const du = Math.max(-0.024, Math.min(0.024, bendU * 0.34 * flex + rip * 0.45)) * sc;
                const dw = Math.max(-0.020, Math.min(0.008, bendW * 0.26 * flex + rip)) * sc;
                cp[i]     = rx + du;
                cp[i + 1] = ry + (du * du + dw * dw) * (0.16 / Math.max(0.2, sc));
                cp[i + 2] = rz + dw;
              }
              writeDeformableMesh(cm.mesh, cp);
            }
          }
        } else {
          ct.tmpQ.setFromEulerAngles(ct.ax, 0, ct.az);
          ct.outQ.mul2(ct.baseQ, ct.tmpQ);
          ct.ent.setLocalRotation(ct.outQ);
        }
      }
    }

    // F) Per-room ceiling fan rotation + 60 FPS zero-cost projected ceiling fan shadows + hinged bathroom door swing!
    if (bathDoorBases.length > 0 && Math.abs(bathDoorTarget - bathDoorAngle) > 0.05) {
      bathDoorAngle += (bathDoorTarget - bathDoorAngle) * Math.min(1, safeDt * 7.5);
      if (Math.abs(bathDoorTarget - bathDoorAngle) <= 0.05) {
        bathDoorAngle = bathDoorTarget;
        refreshRoomShadows(['lamp-bath-vanity', 'ceil-living']);
      }
      applyBathDoorRotation();
    }
    if (fanBases.length > 0) {
      let anySpinning = false;
      for (const rk of ['living', 'office', 'bedroom']) {
        const sp = fanRoomSpeeds[rk] || 0;
        if (sp > 0) {
          anySpinning = true;
          const degPerSec = FAN_DEG_PER_SEC[sp] || 0.0;
          fanAngles[rk] = (fanAngles[rk] + degPerSec * safeDt) % 360.0;
        }
      }
      if (anySpinning) {
        for (const fb of fanBases) {
          if ((fanRoomSpeeds[fb.room] || 0) <= 0) continue;
          fb.tmpQ.setFromEulerAngles(0, fanAngles[fb.room], 0);
          fb.outQ.mul2(fb.baseQ, fb.tmpQ);
          fb.ent.setLocalRotation(fb.outQ);
        }
      }
      // Rotate all 3 projected ceiling fan shadows at full 60 FPS in exact lockstep with blades (6 tris total, 0 shadow-map passes!)
      for (const fp of fanShadowProjectors) {
        const tgtOp = ceilState[fp.room] ? 0.30 : 0.0;
        if (Math.abs(tgtOp - fp.curOp) > 0.002) {
          fp.curOp += (tgtOp - fp.curOp) * Math.min(1.0, safeDt * 12.0);
          fp.ent.enabled = fp.curOp > 0.004;
          fp.mat.opacity = fp.curOp;
          fp.mat.update();
        }
        if (fp.ent.enabled && (fanRoomSpeeds[fp.room] || 0) > 0) {
          fp.tmpQ.setFromEulerAngles(0, fanAngles[fp.room], 0);
          fp.outQ.mul2(fp.baseQ, fp.tmpQ);
          fp.ent.setLocalRotation(fp.outQ);
        }
      }
    }

    // G/H/H2) Tiny LED indicator pulses throttled to 10 Hz (avoids 180 material.update() calls/sec!)
    if (perfNow - lastLedPulseMs >= 100) {
      lastLedPulseMs = perfNow;
      if (echoRingMat) {
        if (totalTime < echoSwirlUntil) {
          const sw = 0.5 + 0.5 * Math.sin(totalTime * 11.0);
          echoRingMat.emissive.set(0.08 + 0.25 * sw, 0.72 + 0.28 * sw, 1.0);
        } else {
          const pulse = 0.68 + 0.32 * Math.sin(totalTime * 2.1);
          echoRingMat.emissive.set(0.14 * pulse, 0.80 * pulse, 1.0 * pulse);
        }
        echoRingMat.update();
      }
      if (pcLedMat) {
        const active = presence ? Boolean(presence.active) : true;
        const appName = presence ? presence.app : 'desk';
        if (!active) {
          const dim = 0.22 + 0.14 * Math.sin(totalTime * 1.1);
          pcLedMat.emissive.set(0.95 * dim, 0.58 * dim, 0.16 * dim);
        } else if (appName === 'league') {
          const p = 0.72 + 0.28 * Math.sin(totalTime * 4.5);
          pcLedMat.emissive.set(0.22 * p, 0.78 * p, 1.0 * p);
        } else if (appName === 'spotify') {
          const p = 0.72 + 0.28 * Math.sin(totalTime * 3.4);
          pcLedMat.emissive.set(0.18 * p, 0.96 * p, 0.48 * p);
        } else {
          const p = 0.76 + 0.24 * Math.sin(totalTime * 2.4);
          pcLedMat.emissive.set(0.75 * p, 0.92 * p, 1.0 * p);
        }
        pcLedMat.update();
      }
      if (steamLedMat) {
        const sp = 0.68 + 0.32 * Math.sin(totalTime * 1.9);
        steamLedMat.emissive.set(0.18 * sp, 0.72 * sp, 1.0 * sp);
        steamLedMat.update();
      }
    }

    // I) HIGH-PERFORMANCE PHYSICALLY-BASED OUTSIDE-ONLY + 3-BOUNCE RADIOSITY LIGHTING ENGINE
    //    - Zero fake global roof light (`keyLight`/`fillLight` disabled)
    //    - 2 merged Window Sky Portals + 2 512px Outside Shadow-Casting Sunbeams (max 2 active shadow casters!)
    //    - O(1) cached lights + corridor visibility culling (~7-10 active lights vs 27 -> silky 60 fps!)
    const effNight = Math.max(0, Math.min(1, effWx.night || 0));
    const effDusk = Math.max(0, Math.min(1, effWx.dusk || 0));
    const dayFactor = Math.max(0, 1.0 - effNight);
    const pureDay = Math.max(0, dayFactor - 0.65 * effDusk);

    // 1) Smoothly animate all 4 interactive Venetian blinds at full framerate
    const blindTrans = { win0: 0.45, win1: 1.0, winE_N: 0.16, winE_S: 0.18 };
    let anyBlindMoved = false;
    for (const b of blinds) {
      const diff = b.targetDrop - b.curDrop;
      if (Math.abs(diff) > 0.001) {
        b.curDrop += diff * Math.min(1.0, safeDt * 5.2);
        b.ent.setLocalScale(1.0, b.curDrop, 1.0);
        anyBlindMoved = true;
      }
      const openFrac = Math.max(0, Math.min(1, 1.0 - (b.curDrop - 0.06) / 0.92));
      blindTrans[b.key] = 0.14 + 0.86 * openFrac;
    }

    // Run radiosity, window portals, shadow selection, and light culling at 18 Hz (or immediately on change!)
    const runRadiosity = lightingDirty || anyBlindMoved || (perfNow - lastRadiosityMs >= 55);
    if (practicalLightsRoot && runRadiosity) {
      lightingDirty = false;
      lastRadiosityMs = perfNow;

      let cu = -3.0, cw = 0.0;
      if (cameraEntity) {
        toL(cameraEntity.getPosition(), tmpCamLocal);
        cu = tmpCamLocal[0];
        cw = tmpCamLocal[2];
      }

      // 2) Real NYC East/West Solar Direction & Sky Colors
      let nyHour = 14.5;
      if (timeOfDayMode === 'live') {
        try {
          const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
          const hh = Number(parts.find((p) => p.type === 'hour')?.value || 14);
          const mm = Number(parts.find((p) => p.type === 'minute')?.value || 30);
          nyHour = hh + mm / 60.0;
        } catch (_) {}
      } else if (timeOfDayMode === 'day') {
        nyHour = 14.5;
      } else if (timeOfDayMode === 'dusk') {
        nyHour = 18.5;
      } else {
        nyHour = 23.0;
      }
      const westSunDir = timeOfDayMode === 'dusk' ? 1.0 : (timeOfDayMode === 'day' ? 0.96 : Math.max(0.32, Math.min(1.0, (nyHour - 10.5) / 5.5)));
      const eastSunDir = timeOfDayMode === 'dusk' ? 0.12 : (timeOfDayMode === 'day' ? 0.72 : Math.max(0.25, Math.min(1.0, (16.5 - nyHour) / 6.0)));
      const cloudAtten = timeOfDayMode === 'day' ? 1.0 : (1.0 - 0.40 * Math.max(0, Math.min(1, effWx.clouds || 0)));

      const wSkyR = 0.34 * effNight * (1 - effDusk) + 0.96 * pureDay + 1.00 * effDusk;
      const wSkyG = 0.48 * effNight * (1 - effDusk) + 0.98 * pureDay + 0.56 * effDusk;
      const wSkyB = 0.82 * effNight * (1 - effDusk) + 1.00 * pureDay + 0.30 * effDusk;
      const eSkyR = 0.30 * effNight * (1 - effDusk) + 0.94 * pureDay + 0.62 * effDusk;
      const eSkyG = 0.44 * effNight * (1 - effDusk) + 0.97 * pureDay + 0.58 * effDusk;
      const eSkyB = 0.78 * effNight * (1 - effDusk) + 1.00 * pureDay + 0.88 * effDusk;

      const livBlindAvg = 0.5 * (blindTrans.win0 + blindTrans.win1);
      const bedBlindAvg = 0.5 * (blindTrans.winE_N + blindTrans.winE_S);
      const wSkyBase = (0.045 + 2.35 * pureDay + 0.68 * effDusk) * (0.76 + 0.24 * cloudAtten);
      const eSkyBase = (0.032 + 2.05 * pureDay + 0.22 * effDusk) * (0.76 + 0.24 * cloudAtten);

      const wPortLe = lightMap.get('day-west-sky');
      if (wPortLe && wPortLe.light) {
        wPortLe.light.color = wPortLe.light.color.set(wSkyR, wSkyG, wSkyB);
        wPortLe.light.intensity = wSkyBase * livBlindAvg * 0.44;
      }
      const ePortLe = lightMap.get('day-east-sky');
      if (ePortLe && ePortLe.light) {
        ePortLe.light.color = ePortLe.light.color.set(eSkyR, eSkyG, eSkyB);
        ePortLe.light.intensity = eSkyBase * bedBlindAvg * 0.44;
      }

      // 3) Real Outside Shadow-Casting Sunbeams (512px soft window shafts — BOTH stay permanently active on desktop -> ZERO popping, baked ONCE!)
      const sunWInt = (1.55 * pureDay * westSunDir + 1.15 * effDusk * westSunDir) * cloudAtten * livBlindAvg;
      const sunEInt = (1.35 * pureDay * eastSunDir + 0.20 * effDusk * eastSunDir) * cloudAtten * bedBlindAvg;
      const sunR = 1.00;
      const sunG = 0.94 * pureDay + 0.52 * effDusk + 0.40 * effNight;
      const sunB = 0.82 * pureDay + 0.22 * effDusk + 0.60 * effNight;
      for (const [nm, inten] of [
        ['sun-west-living',  sunWInt],
        ['sun-east-bedroom', sunEInt],
      ]) {
        const le = lightMap.get(nm);
        if (!le || !le.light) continue;
        le.light.color = le.light.color.set(sunR, sunG, sunB);
        le.light.intensity = inten;
        const wantSunShadow = !isMobileGpu && inten > 0.08;
        if (!shadowInitDone.has(nm)) {
          shadowInitDone.add(nm);
          le.light.shadowResolution = 512;
          le.light.shadowBias = 0.06;
          le.light.normalOffsetBias = 0.022;
          le.light.shadowDistance = 7.8;
          le.light.castShadows = wantSunShadow;
          if (wantSunShadow) le.light.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME;
        } else if (le.light.castShadows !== wantSunShadow) {
          le.light.castShadows = wantSunShadow;
          if (wantSunShadow) le.light.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME;
        } else if (wantSunShadow && anyBlindMoved) {
          le.light.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME;
        }
      }

      // 4) Live LG OLED TV + Office monitors + Tidbyt + Echo Dot + Kitchen digital clocks
      let tvR = 0, tvG = 0, tvB = 0;
      const tvLe = lightMap.get('elec-tv');
      if (tvLe && tvLe.light && liveTv) {
        const tm = liveTv.getMode();
        if (tm === 'fireplace') {
          const flk = 0.84 + 0.16 * Math.sin(totalTime * 7.8) * Math.cos(totalTime * 3.3);
          const ti = (0.52 + 0.48 * effNight) * flk;
          tvLe.light.color = tvLe.light.color.set(1.0, 0.44 + 0.06 * flk, 0.14);
          tvLe.light.intensity = ti;
          tvR = ti * 1.0; tvG = ti * 0.47; tvB = ti * 0.14;
        } else if (tm === 'off') {
          tvLe.light.intensity = 0.0;
        } else {
          const ti = 0.24 + 0.30 * effNight;
          tvLe.light.color = tvLe.light.color.set(0.46, 0.74, 1.0);
          tvLe.light.intensity = ti;
          tvR = ti * 0.46; tvG = ti * 0.74; tvB = ti * 1.0;
        }
      }
      const monInt = monitorsOn ? (0.34 + 0.24 * effNight) : 0.0;
      const monLe = lightMap.get('elec-monitors');
      if (monLe && monLe.light) monLe.light.intensity = monInt;
      const tidInt = 0.10 + 0.18 * effNight;
      const tidLe = lightMap.get('elec-tidbyt');
      if (tidLe && tidLe.light) tidLe.light.intensity = tidInt;
      const echoInt = totalTime < echoSwirlUntil ? 0.40 : 0.09 + 0.16 * effNight;
      const echoLe = lightMap.get('elec-echo');
      if (echoLe && echoLe.light) echoLe.light.intensity = echoInt;
      const clkInt = 0.05 + 0.11 * effNight;
      const clkLe = lightMap.get('elec-kitchen-clk');
      if (clkLe && clkLe.light) clkLe.light.intensity = clkInt;

      // 5) REAL 3-BOUNCE PHYSICAL RADIOSITY SOLVER ACROSS ALL 6 ROOMS & REAL DOORWAYS!
      const direct = {
        living:  [0, 0, 0],
        kitchen: [0, 0, 0],
        hallway: [0, 0, 0],
        bath:    [0, 0, 0],
        office:  [0, 0, 0],
        bedroom: [0, 0, 0],
      };
      const addFlux = (rm, inten, r, g, b) => {
        const d = direct[rm];
        d[0] += inten * r; d[1] += inten * g; d[2] += inten * b;
      };
      const wPortSum = wSkyBase * (blindTrans.win0 + blindTrans.win1) * 0.62;
      const ePortSum = eSkyBase * (blindTrans.winE_N + blindTrans.winE_S) * 0.62;
      addFlux('living',  wPortSum, wSkyR, wSkyG, wSkyB);
      addFlux('living',  sunWInt * 0.55, sunR, sunG, sunB);
      addFlux('bedroom', ePortSum, eSkyR, eSkyG, eSkyB);
      addFlux('bedroom', sunEInt * 0.55, sunR, sunG, sunB);
      if (ceilState.living)       addFlux('living',  0.92, 1.00, 0.92, 0.78);
      if (lampState.living)       addFlux('living',  0.72, 1.00, 0.86, 0.64);
      addFlux('living', 0.45, tvR, tvG, tvB);
      addFlux('living', tidInt * 0.35, 1.00, 0.74, 0.42);
      if (ceilState.kitchen_uc)   addFlux('kitchen', 0.74, 1.00, 0.92, 0.78);
      if (ceilState.kitchen_ceil) addFlux('kitchen', 0.82, 1.00, 0.94, 0.84);
      addFlux('kitchen', clkInt * 0.25, 0.38, 0.86, 1.00);
      if (lampState.hall_mirror)  addFlux('hallway', 0.58, 1.00, 0.97, 0.92);
      if (lampState.bath)         addFlux('bath',    0.78, 1.00, 0.94, 0.84);
      if (ceilState.office)       addFlux('office',  0.88, 1.00, 0.92, 0.78);
      if (lampState.office)       addFlux('office',  0.64, 1.00, 0.85, 0.62);
      if (lampState.happylight)   addFlux('office',  0.46, 1.00, 0.97, 0.90);
      if (hueBarsOn)              addFlux('office',  0.56, 1.00, 0.66, 0.34);
      addFlux('office', monInt * 0.45, 0.80, 0.88, 1.00);
      if (ceilState.bedroom)      addFlux('bedroom', 0.88, 1.00, 0.91, 0.76);
      if (lampState.bedroom)      addFlux('bedroom', 0.68, 1.00, 0.82, 0.56);
      addFlux('bedroom', echoInt * 0.25, 0.15, 0.82, 1.00);

      const bathDoorFrac = Math.max(0.015, Math.min(1.0, bathDoorAngle / 92.0));
      const links = [
        ['living',  'kitchen', 0.42],
        ['kitchen', 'hallway', 0.26],
        ['hallway', 'bath',    0.24 * bathDoorFrac],
        ['hallway', 'office',  0.17],
        ['office',  'bedroom', 0.22],
      ];
      const wallAlb = [0.56, 0.52, 0.47];
      const rooms = ['living', 'kitchen', 'hallway', 'bath', 'office', 'bedroom'];
      let rad = {};
      const bounceAcc = {};
      for (const rm of rooms) {
        rad[rm] = [direct[rm][0], direct[rm][1], direct[rm][2]];
        bounceAcc[rm] = [0, 0, 0];
      }
      for (let iter = 0; iter < 3; iter++) {
        const next = {};
        for (const rm of rooms) next[rm] = [0, 0, 0];
        for (const rm of rooms) {
          for (let c = 0; c < 3; c++) next[rm][c] += rad[rm][c] * 0.34 * wallAlb[c];
        }
        for (const [a, b, ap] of links) {
          for (let c = 0; c < 3; c++) {
            next[b][c] += rad[a][c] * ap * wallAlb[c];
            next[a][c] += rad[b][c] * ap * wallAlb[c];
          }
        }
        for (const rm of rooms) {
          for (let c = 0; c < 3; c++) bounceAcc[rm][c] += next[rm][c];
        }
        rad = next;
      }

      const roomBounceLum = { living: 0, kitchen: 0, hallway: 0, bath: 0, office: 0, bedroom: 0 };
      for (const rm of rooms) {
        const ba = bounceAcc[rm];
        const peak = Math.max(ba[0], ba[1], ba[2], 1e-5);
        const inten = Math.min(0.68, peak / (1.0 + 0.45 * peak) * 0.78);
        roomBounceLum[rm] = inten;
        const le = lightMap.get(`bounce-${rm}`);
        if (le && le.light) {
          le.light.color = le.light.color.set(ba[0] / peak, ba[1] / peak, ba[2] / peak);
          le.light.intensity = inten;
        }
      }

      // 6) Camera-independent apartment IBL & minimal dark-floor ambient (computed purely from 6-room radiosity average -> ZERO threshold/doorway brightness jumps!)
      if (app && app.scene) {
        const avgLum = (
          roomBounceLum.living + roomBounceLum.kitchen + roomBounceLum.hallway +
          roomBounceLum.bath + roomBounceLum.office + roomBounceLum.bedroom
        ) / 6.0;
        const skyTgt = Math.min(0.26, 0.025 + avgLum * 0.40);
        app.scene.skyboxIntensity += (skyTgt - app.scene.skyboxIntensity) * 0.25;
        const ambFloor = 0.012 + avgLum * 0.042;
        app.scene.ambientLight.set(ambFloor, ambFloor * 1.01, ambFloor * 1.05);
      }

      // 7) ZERO-POPPING light enable: ONLY disable lights that are genuinely off (`intensity <= 0.005`)!
      //    PlayCanvas Clustered Lighting (`12x4x12` GPU grid) culls distant rooms per-pixel automatically with ZERO pop!
      for (const ent of lightMap.values()) {
        const wantOn = ent.light.intensity > 0.005;
        if (ent.enabled !== wantOn) ent.enabled = wantOn;
      }

      // 8) ZERO-POPPING permanent static room shadows (baked ONCE via SHADOWUPDATE_THISFRAME -> 0.00 ms/frame render cost!):
      //    256px desktop / 128px mobile fits ALL 4 room cubemaps + BOTH 512px sunbeams in the single shadow atlas simultaneously!
      for (const nm of roomShadowLights) {
        const le = lightMap.get(nm);
        if (!le || !le.light) continue;
        const active = le.enabled && le.light.intensity > 0.05;
        if (!shadowInitDone.has(nm)) {
          shadowInitDone.add(nm);
          le.light.shadowResolution = isMobileGpu ? 128 : 256;
          le.light.shadowBias = isMobileGpu ? 0.15 : 0.11;
          le.light.normalOffsetBias = isMobileGpu ? 0.045 : 0.032;
          le.light.shadowDistance = 7.0;
          le.light.castShadows = active;
          if (active) le.light.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME;
        } else if (le.light.castShadows !== active) {
          le.light.castShadows = active;
          if (active) le.light.shadowUpdateMode = pc.SHADOWUPDATE_THISFRAME;
        }
      }
    }

    // Only update exterior building materials when time-of-day actually changes (zero 60Hz material.update() churn!)
    if (Math.abs(effNight - lastExtNight) > 0.003 || Math.abs(effDusk - lastExtDusk) > 0.003) {
      lastExtNight = effNight;
      lastExtDusk = effDusk;
      const extLitMat = mats.get('ext_win_lit');
      if (extLitMat) {
        const litGain = 0.04 + 0.96 * effNight + 0.48 * effDusk;
        extLitMat.emissive.set(0.95 * litGain, 0.78 * litGain, 0.48 * litGain);
        extLitMat.update();
      }
      const dayScale = Math.max(0.08, 1.0 - 0.86 * effNight) * (1.0 + 0.78 * pureDay);
      for (const [mName, baseRgb] of [
        ['ext_brick_red', [0.22, 0.14, 0.11]],
        ['ext_brick_brown', [0.19, 0.15, 0.12]],
        ['ext_limestone', [0.24, 0.21, 0.18]],
        ['ext_concrete', [0.20, 0.20, 0.20]],
        ['ext_tree_leaf', [0.16, 0.25, 0.12]],
        ['ext_tree_leaf_d', [0.11, 0.18, 0.09]],
        ['ext_skyline', [0.28, 0.32, 0.38]],
      ]) {
        const em = mats.get(mName);
        if (em) {
          em.emissive.set(
            baseRgb[0] * dayScale + 0.10 * effDusk,
            baseRgb[1] * dayScale + 0.05 * effDusk,
            baseRgb[2] * dayScale
          );
          em.update();
        }
      }
    }

    // J) Spatial ambient audio + firm bouncy pillows + live soft bed/duvet depression + kickable soccer ball + first-floor sidewalk dog-walkers
    const camPos = cameraEntity.getPosition();
    sound.update(camPos, wx, fanSpeedMode, liveTv ? liveTv.getMode() : '');
    pillowSys.update(safeDt, camPos, perfNow);
    soccerSys.update(safeDt, camPos, state.vel, perfNow);
    if (updateChair(safeDt, camPos, state.vel)) {
      refreshRoomShadows(['ceil-office']);
    }
    const bedWeights = pillowSys.getBedWeights();
    if (soccerSys.exists() && soccerSys.getPosW) {
      const spW = soccerSys.getPosW();
      const spL = [0, 0, 0];
      toL(spW, spL);
      if (spL[0] >= 5.65 && spL[0] <= 7.45 && spL[2] >= -0.70 && spL[2] <= 1.55 && spL[1] >= 0.45 && spL[1] <= 0.85) {
        bedWeights.push({ u: spL[0], w: spL[2], r: 0.24, depth: 0.048 });
      }
    }
    softBedSys.update(safeDt, bedWeights);
    sidewalkWalkers.update(safeDt, totalTime, effNight, effDusk);
    windowVideos.update(effNight, effDusk, perfNow);

    // L) Real planar mirrors — select AT MOST 1 visible mirror to render per frame (round-robin when 2 visible!),
    //    using tight frustum check (`lookDot > 0.12`) & 1x MSAA (zero first-mirror pipeline recompile hitch!)
    const forward = cameraEntity.forward;
    const right = cameraEntity.right;
    let mirrorRenderedThisFrame = false;
    if (mirrorSys) {
      if (!mirrorSys.enabled) {
        for (const m of mirrorSys.mirrors) m.camEnt.enabled = false;
        mirrorSys.activeMirrorName = null;
      } else {
        const visible = [];
        const maxMirrorDist = isInAppGpu ? 5.5 : (isMobileGpu ? 7.0 : 9.0);
        for (const m of mirrorSys.mirrors) {
          m.camEnt.enabled = false;
          tmpDiff.sub2(camPos, m.centerW);
          const dPlane = tmpDiff.dot(m.normalW);
          if (dPlane <= 0.05) continue;
          const dist = tmpDiff.length();
          if (dist >= maxMirrorDist) continue;
          const dirToM = tmpToM.sub2(m.centerW, camPos).normalize();
          const lookDot = forward.dot(dirToM);
          if (lookDot > -0.15) {
            // Test center + left/right mirror edges so peeking past a doorframe (e.g. bathroom doorway) updates smoothly without snapping!
            let unblocked = !isRayBlockedByWall(camPos, dirToM, dist);
            if (!unblocked) {
              const halfW = m.w * 0.36;
              for (const sgn of [-1, 1]) {
                tmpRef.set(
                  m.centerW.x + m.camX.x * halfW * sgn - camPos.x,
                  m.centerW.y + m.camX.y * halfW * sgn - camPos.y,
                  m.centerW.z + m.camX.z * halfW * sgn - camPos.z
                );
                const dEdge = tmpRef.length();
                if (dEdge > 0.05) {
                  tmpRef.mulScalar(1 / dEdge);
                  if (!isRayBlockedByWall(camPos, tmpRef, dEdge)) {
                    unblocked = true;
                    break;
                  }
                }
              }
            }
            if (unblocked) visible.push({ m, dist });
          }
        }
        let activeName = null;
        if (visible.length > 0) {
          // Pick the stalest visible mirror (round-robin when 2 mirrors are visible -> NEVER double-renders scene in 1 frame!)
          visible.sort((a, b) => a.m.lastRenderMs - b.m.lastRenderMs);
          const pick = visible[0];
          const m = pick.m;
          // Adaptive FPS-governed mirror refresh: runs silky 45-60Hz close-up / while moving when GPU has headroom,
          // and automatically eases back on older phones if frame times climb > 28ms -> smooth reflections without tanking FPS!
          const camMoving = Boolean(
            (state && state.vel && state.vel.lengthSq() > 0.002) ||
            Math.abs((state.targetYaw || 0) - (state.yaw || 0)) > 0.15 ||
            Math.abs((state.targetPitch || 0) - (state.pitch || 0)) > 0.15
          );
          const closeOrMoving = pick.dist < 2.6 || camMoving;
          let mirrorMinMs;
          if (isInAppGpu) {
            mirrorMinMs = emaFrameMs < 24 ? (closeOrMoving ? 32 : 55) : 75;
          } else if (isMobileGpu) {
            if (emaFrameMs < 22) mirrorMinMs = closeOrMoving ? 16 : 32;
            else if (emaFrameMs < 30) mirrorMinMs = closeOrMoving ? 28 : 48;
            else mirrorMinMs = closeOrMoving ? 48 : 75;
          } else {
            mirrorMinMs = closeOrMoving ? 16 : (pick.dist < 4.8 ? 32 : 55);
          }
          if (!m.initialized || perfNow - m.lastRenderMs >= mirrorMinMs) {
            positionMirrorCamera(m, camPos);
            m.camEnt.camera.frustumCulling = mirrorSys.warmedUp;
            m.camEnt.enabled = true;
            m.initialized = true;
            mirrorSys.warmedUp = true;
            m.lastRenderMs = perfNow;
            mirrorRenderedThisFrame = true;
          }
          activeName = m.name;
        } else {
          const uninit = mirrorSys.mirrors.find((m) => !m.initialized);
          if (uninit) {
            const fakeEye = uninit.centerW.clone().add(uninit.normalW.clone().mulScalar(1.15));
            positionMirrorCamera(uninit, fakeEye);
            // Very first mirror warmup frame runs with frustumCulling=false behind loading screen to pre-compile ALL mirror-RT shaders!
            uninit.camEnt.camera.frustumCulling = mirrorSys.warmedUp;
            uninit.camEnt.enabled = true;
            uninit.initialized = true;
            mirrorSys.warmedUp = true;
            uninit.lastRenderMs = perfNow;
            activeName = uninit.name;
            mirrorRenderedThisFrame = true;
          }
        }
        mirrorSys.activeMirrorName = activeName;
      }
    }

    // K) Tiny flying flapping mini-Benson avatar — always advance flapPhase in real time so arms never stutter in slow-mo,
    //    and run vertex skinning in exact 1:1 lockstep with every rendered mirror frame!
    const fwdSpeed = state.vel.dot(forward);
    const sideSpeed = state.vel.dot(right);
    const climbSpeed = Math.max(0, state.vel.y || 0);
    const horizSpeed = Math.hypot(fwdSpeed, sideSpeed);
    const effort = Math.min(1.0, horizSpeed * 0.42 + climbSpeed * 0.85);
    const flapRadPerSec = 14.4 + effort * 11.8;
    flapPhase = (flapPhase + flapRadPerSec * safeDt) % (Math.PI * 2);

    drone.root.enabled = mirrorRenderedThisFrame || drone.forcedFlapDeg !== null;
    if (drone.root.enabled) {
      const bobY = Math.sin(flapPhase - 1.15) * (0.0085 + effort * 0.005);
      drone.root.setPosition(camPos.x, camPos.y + bobY, camPos.z);

      const pitchTilt = Math.max(-20, Math.min(20, -fwdSpeed * 5.2 + state.pitch * 0.35 + Math.cos(flapPhase) * 2.2));
      const rollTilt = Math.max(-24, Math.min(24, -sideSpeed * 7.5 + state.roll * 2.2));
      drone.root.setEulerAngles(0, state.yaw, 0);
      drone.bodyRoot.setLocalEulerAngles(pitchTilt, 0, rollTilt);

      const wave = Math.sin(flapPhase) + 0.16 * Math.sin(2.0 * flapPhase);
      const ampDeg = 27.0 + effort * 12.0;
      const flapDeg = drone.forcedFlapDeg !== null ? drone.forcedFlapDeg : (wave * ampDeg + 4.0);
      const sweepDeg = drone.forcedFlapDeg !== null ? 0.0 : (Math.cos(flapPhase) * (4.5 + effort * 3.0));
      if (drone.skinBody) {
        const sb = drone.skinBody;
        sb.lastSkinMs = perfNow;
        const flapRad = (flapDeg * Math.PI) / 180.0;
        const sweepRad = (sweepDeg * Math.PI) / 180.0;
        const rp = sb.restPos;
        const cp = sb.curPos;
        const idx = sb.idx;
        const side = sb.side;
        const wArr = sb.w;
        const px = sb.px;
        const py = sb.py;
        const pz = sb.pz;
        for (let k = 0; k < idx.length; k++) {
          const vi = idx[k] * 3;
          const s = side[k];
          const w = wArr[k];
          const pivX = s * px;
          const dx = rp[vi] - pivX;
          const dy = rp[vi + 1] - py;
          const dz = rp[vi + 2] - pz;
          const az = s * w * flapRad;
          const cz = Math.cos(az);
          const sz = Math.sin(az);
          const rx = dx * cz - dy * sz;
          const ry = dx * sz + dy * cz;
          const ay = s * w * sweepRad;
          const cy = Math.cos(ay);
          const sy = Math.sin(ay);
          cp[vi]     = pivX + (rx * cy + dz * sy);
          cp[vi + 1] = py + ry;
          cp[vi + 2] = pz + (-rx * sy + dz * cy);
        }
        writeDeformableMesh(sb.mesh, cp);
      } else if (drone.armL || drone.armR) {
        if (drone.armL) drone.armL.setLocalEulerAngles(0, -sweepDeg, -flapDeg);
        if (drone.armR) drone.armR.setLocalEulerAngles(0, sweepDeg, flapDeg);
      }
    }
  }

  return {
    update,
    cycleFan,
    toggleCeilingLight,
    toggleLamp,
    toggleHueBars,
    cycleHueBars: toggleHueBars,
    toggleMonitors,
    toggleAllRoomLights,
    setTimeOfDayMode,
    toggleMirrors: () => {
      if (!mirrorSys) return false;
      mirrorSys.enabled = !mirrorSys.enabled;
      return mirrorSys.enabled;
    },
    toggleSound: () => sound.toggle(),
    isSoundEnabled: () => sound.isEnabled(),
    setPresence: (p) => {
      presence = p || null;
      bensonSite.setPresence(presence);
    },
    hoverScreen: (x, y) => pickScreen(x, y),
    hoverCenter: () => pickCenter(),
    interactScreen: (x, y, camVelW = null) => {
      if (pillowSys.isDragging()) return pillowSys.throwHeld(camVelW);
      return activateItem(pickScreen(x, y));
    },
    interactCenter: (camVelW) => {
      if (pillowSys.isDragging()) return pillowSys.throwHeld(camVelW);
      const hit = pickCenter();
      if (hit && hit.id === 'pillow') return pillowSys.beginGrab(hit);
      return activateItem(hit);
    },
    pickupOrDrop: (camVelW) => {
      if (pillowSys.isDragging()) return pillowSys.dropHeld(camVelW);
      const hit = pickCenter();
      if (hit && hit.id === 'pillow') return pillowSys.beginGrab(hit);
      return null;
    },
    dropHeldPillow: (camVelW) => pillowSys.dropHeld(camVelW),
    throwHeldPillow: (camVelW) => pillowSys.throwHeld(camVelW),
    startPillowDrag: (x, y) => {
      const hit = pickScreen(x, y);
      if (hit && hit.id === 'pillow') return pillowSys.beginGrab(hit);
      return null;
    },
    movePillowDrag: () => {},
    adjustPillowDragDist: (d) => pillowSys.adjustDragDist(d),
    endPillowDrag: () => null,
    isDraggingPillow: () => pillowSys.isDragging(),
    resetPillows: () => {
      pillowSys.resetAll();
      soccerSys.reset();
      if (chairState.exists) {
        chairState.u = chairState.homeU;
        chairState.w = chairState.homeW;
        chairState.vu = 0;
        chairState.vw = 0;
        chairState.baseYaw = 0;
        chairState.seatYaw = 0;
        chairState.seatSpinVel = 0;
        chairState.moving = false;
        syncChairTransforms();
        refreshRoomShadows(['ceil-office']);
      }
      for (const b of blinds) {
        b.targetDrop = b.initDrop;
      }
      return 'everything reset (pillows, ball, chair & blinds)';
    },
    kickSoccer: () => soccerSys.kickFromCamera(),
    getDebugState: () => ({
      bensonSiteFrames: siteState ? siteState.frames : 0,
      bensonSiteLive: bensonSite.isLiveFetched(),
      tvMode: liveTv ? liveTv.getMode() : null,
      weather: bensonSite.getWeather(),
      presence,
      soundEnabled: sound.isEnabled(),
      mirrors: mirrorSys ? mirrorSys.mirrors.map((m) => ({ name: m.name, initialized: m.initialized })) : [],
      activeMirror: mirrorSys ? mirrorSys.activeMirrorName : null,
      plantsCount: plants.length,
      coatsCount: danglingCoats.length,
      windowVideoSides: windowVideos.activeSides(),
      pillowsCount: pillowSys.count(),
      soccerExists: soccerSys.exists(),
      chairExists: chairState.exists,
      blindsCount: blinds.length,
      toggleBlindByKey: (k) => { const b = blinds.find((x) => x.key === k); return b ? toggleBlind(b) : null; },
      spinChair: () => spinAndRollChairFromCamera(),
      chairPos: () => ({ u: chairState.u, w: chairState.w, seatYaw: chairState.seatYaw }),
      sidewalkWalkers: sidewalkWalkers.count(),
      sunClockHands: Boolean(sunBase.h && sunBase.m && sunBase.s),
      fanSpeed: FAN_SPEED_NAMES[fanSpeedMode] || 'medium',
      fanRoomSpeeds: { ...fanRoomSpeeds },
      ceilState: { ...ceilState },
      bathDoorOpen,
      bathDoorAngle: Math.round(bathDoorAngle),
      activeLights: [...lightMap.values()].filter((e) => e.enabled).length,
      activeShadowCasters: [...lightMap.values()].filter((e) => e.enabled && e.light && e.light.castShadows).length,
      hueBarsOn,
      monitorsOn,
      hueMode: hueBarsOn ? 'on' : 'off',
      timeOfDay: timeOfDayMode,
      anyRoomLightOn: anyRoomLightOn(),
      lamps: { ...lampState },
      ceilLights: { ...ceilState },
    }),
  };
}

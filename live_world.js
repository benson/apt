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

  function drawFullMonitor() {
    stepSky();
    const cw = canvas.width;
    const chH = canvas.height;

    ctx.fillStyle = '#202124';
    ctx.fillRect(0, 0, cw, 22);
    ctx.fillStyle = '#323639';
    ctx.fillRect(0, 22, cw, 22);
    ctx.fillStyle = '#323639';
    ctx.fillRect(10, 4, 156, 18);
    ctx.fillStyle = '#f8f7f4';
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

    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 44, cw, chH - 72);

    const lx = 34;
    ctx.fillStyle = '#111111';
    ctx.font = '400 24px Georgia, "Times New Roman", serif';
    ctx.fillText('benson perry', lx, 78);
    ctx.fillStyle = '#767676';
    ctx.font = '400 12px Georgia, "Times New Roman", serif';
    ctx.fillText('ideas both good and bad', lx, 95);

    const navItems = ['email', 'linkedin', 'twitter', 'github', 'store', 'resume [.md]'];
    let nx = lx;
    ctx.font = '400 12.5px Georgia, "Times New Roman", serif';
    for (const item of navItems) {
      ctx.fillStyle = '#555555';
      ctx.fillText(item, nx, 114);
      const tw = ctx.measureText(item).width;
      ctx.fillStyle = '#cccccc';
      ctx.fillRect(nx, 117, tw, 1);
      nx += tw + 16;
    }

    const wx0 = lx;
    const wy0 = 136;
    const cellW = 7.25;
    const cellH = 12.2;
    ctx.font = '11.2px "Courier New", Courier, monospace';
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
    ctx.fillStyle = '#9a9288';
    ctx.font = '10.5px "Courier New", Courier, monospace';
    const capW = ctx.measureText(caption).width;
    ctx.fillText(caption, wx0 + W * cellW - capW, wy0 + H * cellH + 8);

    ctx.fillStyle = '#767676';
    ctx.font = '10.5px Georgia, serif';
    ctx.fillText('recent listens', lx, 372);
    const albColors = ['#3b2f2f', '#4e6b58', '#8a4c32', '#2d3f5e', '#6f4c7a', '#b08b46', '#33423b', '#7b323b'];
    for (let i = 0; i < albColors.length; i++) {
      ctx.fillStyle = albColors[i];
      ctx.fillRect(lx + i * 26, 378, 20, 20);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.strokeRect(lx + i * 26 + 0.5, 378.5, 19, 19);
    }

    const rx = 632;
    ctx.fillStyle = '#767676';
    ctx.font = '11px Georgia, serif';
    ctx.fillText('projects', rx, 72);
    ctx.fillText('ongoing', rx, 92);

    const ongoing = [
      ['tomebound', ' [beta] [new]', ' — manage a magic collection'],
      ['recipeboy', ' [new]', ' — shared recipe box'],
      ['mare infinitus', ' [new]', ' — living pixel ocean sim'],
      ['vellum ui', '', ' — shared design system'],
    ];
    let ry = 110;
    for (const [name, tag, desc] of ongoing) {
      ctx.font = '13px Georgia, serif';
      ctx.fillStyle = '#111111';
      ctx.fillText(name, rx, ry);
      const nw = ctx.measureText(name).width;
      ctx.fillStyle = '#999999';
      ctx.fillRect(rx, ry + 2, nw, 1);
      let curX = rx + nw;
      if (tag) {
        ctx.font = '10px Georgia, serif';
        ctx.fillStyle = '#506a4c';
        ctx.fillText(tag, curX, ry);
        curX += ctx.measureText(tag).width;
      }
      ctx.font = '11.5px Georgia, serif';
      ctx.fillStyle = '#767676';
      ctx.fillText(desc, curX, ry);
      ry += 20;
    }

    ctx.fillStyle = '#767676';
    ctx.font = '11px Georgia, serif';
    ctx.fillText('completed', rx, ry + 8);
    ry += 26;
    const completed = [
      ['dork simulator', ' — pixel pug you can boss around'],
      ['pack cracker', ' — mtg booster value guide'],
      ['trophy seat', ' — replay a 7-win mtg draft'],
      ['apartment', ' — live 3d twin (you are here)'],
    ];
    for (const [name, desc] of completed) {
      ctx.font = '13px Georgia, serif';
      ctx.fillStyle = '#111111';
      ctx.fillText(name, rx, ry);
      const nw = ctx.measureText(name).width;
      ctx.fillStyle = '#999999';
      ctx.fillRect(rx, ry + 2, nw, 1);
      ctx.font = '11.5px Georgia, serif';
      ctx.fillStyle = '#767676';
      ctx.fillText(desc, rx + nw, ry);
      ry += 20;
    }

    ctx.fillStyle = '#767676';
    ctx.font = '11px Georgia, serif';
    ctx.fillText('thoughts', rx, ry + 10);
    ry += 28;
    const thoughts = [
      ['the best way to work', ' — jun 2026'],
      ["don't build bidoolies", ' — mar 2026'],
      ['process', ' — feb 2026'],
      ['taste ?', ' — feb 2026'],
    ];
    for (const [name, dt] of thoughts) {
      ctx.font = '12.5px Georgia, serif';
      ctx.fillStyle = '#111111';
      ctx.fillText(name, rx, ry);
      const nw = ctx.measureText(name).width;
      ctx.fillStyle = '#999999';
      ctx.fillRect(rx, ry + 2, nw, 1);
      ctx.fillStyle = '#767676';
      ctx.font = '11px Georgia, serif';
      ctx.fillText(dt, rx + nw, ry);
      ry += 18;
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

  setLight(getNycTimeDetailed().minutesOfDay);
  Object.assign(cur, target);
  for (let i = 0; i < 45; i++) stepSky();
  fetchWeather();
  setInterval(fetchWeather, 15 * 60 * 1000);
  setInterval(() => setLight(getNycTimeDetailed().minutesOfDay), 60 * 1000);

  return {
    canvas,
    drawFullMonitor,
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

    // Brooklyn street brownstone / brick facades across Eckford St
    const bShade = 1.0 - 0.62 * n;
    for (const b of buildings) {
      const r0 = Math.round(parseInt(b.col.slice(1, 3), 16) * bShade);
      const g0 = Math.round(parseInt(b.col.slice(3, 5), 16) * bShade);
      const b0 = Math.round(parseInt(b.col.slice(5, 7), 16) * bShade);
      ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
      ctx.fillRect(b.x, H - b.h, b.w - 2, b.h);
      // Rooftop cornice lip
      ctx.fillStyle = `rgb(${Math.max(12, r0 - 18)},${Math.max(12, g0 - 18)},${Math.max(12, b0 - 18)})`;
      ctx.fillRect(b.x - 1, H - b.h - 4, b.w, 6);
      // Apartment windows (warm amber glow at dusk/night, subtle glass reflections by day)
      const litThresh = 0.08 + 0.55 * n + 0.22 * dk;
      for (const w of b.wins) {
        if (w.lit < litThresh) {
          ctx.fillStyle = n > 0.35 ? 'rgba(255, 212, 132, 0.92)' : 'rgba(252, 224, 168, 0.58)';
        } else {
          ctx.fillStyle = n > 0.4 ? 'rgba(18, 22, 34, 0.78)' : 'rgba(116, 138, 158, 0.55)';
        }
        ctx.fillRect(w.x, w.y, 10, 15);
      }
    }

    // Green Brooklyn street trees silhouette along bottom edge
    ctx.fillStyle = n > 0.5 ? 'rgba(22, 42, 28, 0.95)' : 'rgba(56, 94, 52, 0.92)';
    for (let tx = 20; tx < W + 20; tx += 52) {
      ctx.beginPath();
      ctx.arc(tx, H - 14, 34, 0, Math.PI * 2);
      ctx.fill();
    }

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
  return {
    update: (wx, tSec, perfNow) => {
      if (perfNow - lastMs < 130) return;
      lastMs = perfNow;
      draw(wx, tSec);
      tex.upload();
      const emScale = 0.92 - 0.25 * (wx.night || 0);
      for (const m of winMats) {
        m.emissive.set(emScale, emScale, emScale + 0.02);
        m.update();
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
    for (const u of ['../', 'https://bensonperry.com/']) {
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

  Promise.all([
    fetchHomepageSpotify(),
    fetchJsonWithFallback(['../league-history.json', 'https://bensonperry.com/league-history.json'], null),
    fetchJsonWithFallback(['../league-client-history.json', 'https://bensonperry.com/league-client-history.json'], null),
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
    update: (tSec, perfNow, presence) => {
      const interval = MODES[modeIdx] === 'fireplace' ? 42 : 95;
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

    sources = {
      street,
      rain,
      airflow,
      fridgeGain,
      deskGain,
      posWinW: toW(-6.1, 1.5, 0.2),
      posWinE: toW(7.8, 1.5, 0.1),
      posFridge: toW(-3.18, 0.9, -0.95),
      posCoway: toW(4.88, 0.3, 1.48),
      posFan: toW(-4.75, 2.5, 0.2),
      posDesk: toW(2.85, 0.95, -0.94),
    };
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
    update: (camPos, wx, fanSpeedMode) => {
      if (!enabled || !ctx || !sources) return;
      const now = ctx.currentTime;
      const winNear = Math.max(falloff(camPos, sources.posWinW, 4.8), falloff(camPos, sources.posWinE, 4.8));
      const fridgeNear = falloff(camPos, sources.posFridge, 3.2);
      const airNear = Math.max(
        falloff(camPos, sources.posCoway, 3.4) * 0.7,
        fanSpeedMode > 0 ? falloff(camPos, sources.posFan, 4.5) * (fanSpeedMode === 2 ? 0.95 : 0.42) : 0
      );
      const deskNear = falloff(camPos, sources.posDesk, 3.6);
      sources.street.g.gain.setTargetAtTime(0.05 + winNear * 0.14, now, 0.15);
      sources.rain.g.gain.setTargetAtTime((wx.rain || 0) * (0.04 + winNear * 0.22), now, 0.15);
      sources.airflow.g.gain.setTargetAtTime(0.02 + airNear * 0.12, now, 0.15);
      sources.fridgeGain.gain.setTargetAtTime(fridgeNear * 0.75, now, 0.15);
      sources.deskGain.gain.setTargetAtTime(deskNear * 0.45, now, 0.15);
    },
  };
}

// =============================================================================
// 5. CUTE HOVERING MINI CINEWHOOP FPV DRONE (visible ONLY inside real mirrors!)
// =============================================================================
function buildCinewhoopDroneEntity(app, droneLayerId) {
  const root = new pc.Entity('fpv-drone-self');
  const bodyRoot = new pc.Entity('fpv-drone-body');
  root.addChild(bodyRoot);

  const mkMat = (r, g, b, rough = 0.35, metal = 0.25, em = null) => {
    const m = new pc.StandardMaterial();
    m.diffuse.set(r, g, b);
    m.gloss = 1 - rough;
    m.metalness = metal;
    m.useMetalness = true;
    if (em) m.emissive.set(em[0], em[1], em[2]);
    m.update();
    return m;
  };

  const matCarbon = mkMat(0.11, 0.12, 0.14, 0.40, 0.35);
  const matDuct = mkMat(0.10, 0.80, 0.68, 0.32, 0.15, [0.04, 0.22, 0.19]);
  const matLens = mkMat(0.04, 0.06, 0.12, 0.05, 0.6);
  const matEye = mkMat(0.35, 0.95, 1.0, 0.1, 0.0, [0.45, 0.95, 1.0]);
  const matHeadlight = mkMat(1.0, 0.96, 0.85, 0.1, 0.0, [1.0, 0.92, 0.72]);
  const matProp = mkMat(0.82, 0.92, 0.98, 0.2, 0.1, [0.16, 0.24, 0.28]);
  matProp.opacity = 0.58;
  matProp.blendType = pc.BLEND_NORMAL;
  matProp.update();
  const matTail = mkMat(1.0, 0.24, 0.22, 0.1, 0.0, [0.95, 0.18, 0.14]);

  const addPart = (name, type, pos, scale, mat, parent = bodyRoot) => {
    const e = new pc.Entity(name);
    e.addComponent('render', { type, material: mat, layers: [droneLayerId], castShadows: false, receiveShadows: false });
    e.setLocalPosition(pos[0], pos[1], pos[2]);
    e.setLocalScale(scale[0], scale[1], scale[2]);
    parent.addChild(e);
    return e;
  };

  addPart('drone-core', 'box', [0, 0, 0], [0.095, 0.032, 0.110], matCarbon);
  addPart('drone-lipo', 'box', [0, 0.024, 0.008], [0.064, 0.022, 0.078], matCarbon);
  const camLens = addPart('drone-lens', 'cylinder', [0, 0.004, -0.058], [0.028, 0.020, 0.028], matLens);
  camLens.setLocalEulerAngles(90, 0, 0);
  addPart('drone-eye-L', 'sphere', [-0.026, 0.006, -0.056], [0.012, 0.012, 0.010], matEye);
  addPart('drone-eye-R', 'sphere', [0.026, 0.006, -0.056], [0.012, 0.012, 0.010], matEye);
  addPart('drone-hl', 'box', [0, -0.012, -0.055], [0.044, 0.007, 0.006], matHeadlight);
  addPart('drone-tail', 'box', [0, 0.004, 0.056], [0.036, 0.008, 0.006], matTail);

  const rotors = [];
  const corners = [
    [-0.068, 0.008, -0.064],
    [0.068, 0.008, -0.064],
    [-0.068, 0.008, 0.064],
    [0.068, 0.008, 0.064],
  ];
  corners.forEach(([cx, cy, cz], idx) => {
    const arm = addPart(`drone-arm-${idx}`, 'box', [cx * 0.52, -0.004, cz * 0.52], [0.016, 0.008, 0.085], matCarbon);
    arm.setLocalEulerAngles(0, idx === 0 || idx === 3 ? -45 : 45, 0);
    const duct = new pc.Entity(`drone-duct-${idx}`);
    duct.setLocalPosition(cx, cy, cz);
    bodyRoot.addChild(duct);
    const rDuct = 0.046;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const seg = addPart(`dseg-${idx}-${k}`, 'box', [Math.cos(a) * rDuct, 0, Math.sin(a) * rDuct], [0.007, 0.022, 0.030], matDuct, duct);
      seg.setLocalEulerAngles(0, (-a * 180) / Math.PI, 0);
    }
    addPart(`drone-hub-${idx}`, 'cylinder', [cx, cy - 0.002, cz], [0.016, 0.016, 0.016], matCarbon);
    const rotor = new pc.Entity(`drone-rotor-${idx}`);
    rotor.setLocalPosition(cx, cy + 0.004, cz);
    bodyRoot.addChild(rotor);
    addPart(`drone-b1-${idx}`, 'box', [0, 0, 0], [0.076, 0.0025, 0.010], matProp, rotor);
    addPart(`drone-b2-${idx}`, 'box', [0, 0, 0], [0.010, 0.0025, 0.076], matProp, rotor);
    rotors.push(rotor);
  });

  app.root.addChild(root);
  return { root, bodyRoot, rotors };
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

  const kYaw = (30.0 * Math.PI) / 180.0;
  const kLean = (-4.8 * Math.PI) / 180.0;
  const kNx = -Math.sin(kYaw) * Math.cos(kLean);
  const kNy = Math.sin(kLean);
  const kNz = -Math.cos(kYaw) * Math.cos(kLean);
  const kRx = -Math.cos(kYaw);
  const kRz = Math.sin(kYaw);

  const specs = [
    { name: 'mat_mirror_hall', center: [0.690, 1.110, 0.340], normal: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], w: 0.990, h: 1.990, flipU: true, resW: 1024, resH: 2048 },
    { name: 'mat_mirror_bath', center: [0.270, 1.600, -1.132], normal: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], w: 0.656, h: 0.736, flipU: true, resW: 1024, resH: 1024 },
    { name: 'mat_mirror_bed', center: [4.674, 1.025, -0.370], normal: [1, 0, 0], right: [0, 0, -1], up: [0, 1, 0], w: 0.820, h: 2.010, flipU: true, resW: 1024, resH: 2048 },
    { name: 'mat_mirror_knife', center: [-1.840, 0.720, 1.240], normal: [kNx, kNy, kNz], right: [kRx, 0, kRz], up: [0, 1, 0], w: 0.300, h: 1.350, flipU: false, resW: 512, resH: 2048 },
  ];

  const worldLayer = app.scene.layers.getLayerByName('World');
  const mirrorLayers = worldLayer ? [worldLayer.id, droneLayerId] : [droneLayerId];
  const rtFlipV = !device.isWebGPU;
  const msaaSamples = Math.min(4, device.maxSamples || 4);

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
      anisotropy: Math.min(8, device.maxAnisotropy || 4),
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    const rt = new pc.RenderTarget({ colorBuffer: colorBuf, depth: true, flipY: false, samples: msaaSamples });

    const camEnt = new pc.Entity(`cam-${sp.name}`);
    const frustumState = { l: -0.5, r: 0.5, b: -0.5, t: 0.5, near: 0.1, far: 24.0 };
    camEnt.addComponent('camera', {
      clearColor: new pc.Color(0.86, 0.84, 0.80, 1),
      clearColorBuffer: true,
      clearDepthBuffer: true,
      nearClip: 0.05,
      farClip: 24.0,
      priority: -1,
      frustumCulling: false,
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
      name: sp.name, mat, mi: miByName.get(sp.name), rt, camEnt, frustumState,
      centerW, normalW, camX, camY, camQuat, w: sp.w, h: sp.h, initialized: false, lastRenderMs: 0,
    });
  }

  return { mirrors, enabled: true, activeMirrorName: null };
}

// =============================================================================
// 6b. REAL-TIME SOFT-BODY PHYSICS (Pillows, Blankets, Mattress & Couch Cushions)
// =============================================================================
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
      return { label: 'click · squish xp bliss pillow', toast: 'xp bliss pillow · squish', radius: 0.20, depth: 0.056, stiffness: 16.0, damping: 5.2, bulge: 0.28, pushAlongRay: true };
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
        if (!mesh || typeof mesh.getPositions !== 'function') continue;
        const posArr = [];
        const normArr = [];
        const idxArr = [];
        const vCount = mesh.getPositions(posArr);
        if (!vCount || posArr.length < 9) continue;
        mesh.getNormals(normArr);
        mesh.getIndices(idxArr);

        const restPos = new Float32Array(posArr);
        const curPos = new Float32Array(posArr);
        const restNorm = normArr.length === posArr.length ? new Float32Array(normArr) : new Float32Array(posArr.length);
        const indices = idxArr.length >= 3 ? new Uint32Array(idxArr) : null;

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
    if (n.startsWith('soft_')) {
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
    b.mesh.setPositions(cur);
    if (b.indices && typeof pc.calculateNormals === 'function') {
      const norms = pc.calculateNormals(cur, b.indices);
      b.mesh.setNormals(norms);
    }
    b.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }

  function update(dt, camPosW) {
    if (bodies.length === 0) return;
    const safeDt = Math.min(dt, 0.033);

    for (const b of bodies) {
      ensureTransforms(b);

      // 1) Live drone proximity / prop downwash soft indentation!
      b.invWorldMat.transformPoint(camPosW, tmpCamL);
      const cx = Math.max(b.minX, Math.min(b.maxX, tmpCamL.x));
      const cy = Math.max(b.minY, Math.min(b.maxY, tmpCamL.y));
      const cz = Math.max(b.minZ, Math.min(b.maxZ, tmpCamL.z));
      const dist = Math.hypot(tmpCamL.x - cx, tmpCamL.y - cy, tmpCamL.z - cz);
      const hd = b.hoverDent;
      if (dist < 0.68) {
        const prox = (1.0 - dist / 0.68);
        hd.target = b.cfg.depth * 0.72 * prox * prox;
        const blend = Math.min(1, safeDt * 10);
        hd.lx += (cx - hd.lx) * blend;
        hd.ly += (cy - hd.ly) * blend;
        hd.lz += (cz - hd.lz) * blend;
        if (b.cfg.pushAlongRay && dist > 0.01) {
          const invD = 1.0 / dist;
          hd.dx = (cx - tmpCamL.x) * invD;
          hd.dy = (cy - tmpCamL.y) * invD;
          hd.dz = (cz - tmpCamL.z) * invD;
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
        b.mesh.setPositions(b.curPos);
        if (b.restNorm.length === b.curPos.length) b.mesh.setNormals(b.restNorm);
        b.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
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

  const drone = buildCinewhoopDroneEntity(app, droneLayer.id);
  const bensonSite = createBensonSiteRenderer();
  const sound = createSpatialSoundscape(collisionGrid);

  // Gather named materials for live wiring & interactive toggles
  const mats = new Map();
  const winMats = [];
  for (const rc of rootEntity.findComponents('render')) {
    for (const mi of rc.meshInstances || []) {
      const m = mi.material;
      if (!m || !m.name) continue;
      if (!mats.has(m.name)) mats.set(m.name, m);
      if (m.name.startsWith('win_daylight_') && !winMats.includes(m)) winMats.push(m);
    }
  }

  // Ultrawide live bensonperry.com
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
    uwMat.emissive.set(1.0, 1.0, 1.0);
    uwMat.update();
    siteState = { mat: uwMat, tex, lastDrawMs: 0, frames: 1 };
  }

  const winWeather = createBrooklynWindowRenderer(device, winMats);
  const liveTv = createLiveTvController(device, mats.get('mat_tv_live'));
  const mirrorSys = buildPlanarMirrors(app, rootEntity, collisionGrid, droneLayer.id, mirrorsLayer.id);
  const softSys = createSoftBodySystem(rootEntity, sound);

  const echoRingMat = mats.get('mat_echo_ring');
  const pcLedMat = mats.get('mat_pc_pwr_led');
  const steamLedMat = mats.get('mat_steam_led');
  const vinylMat = mats.get('mat_at_the_gates');
  const origVinylTex = vinylMat ? vinylMat.diffuseMap : null;
  let vinylIdx = -1; // -1 = original At the Gates!
  let vinylTex = null;

  // Interactive lamps & Echo Dot state
  const lampState = { living: true, office: true, bedroom: true, happylight: true };
  let echoSwirlUntil = 0;
  let presence = null;

  function setLightEnabled(name, on, origIntensity) {
    if (!practicalLightsRoot) return;
    const ent = practicalLightsRoot.findByName(name);
    if (ent && ent.light) ent.light.intensity = on ? origIntensity : 0.0;
  }

  function toggleLamp(which) {
    lampState[which] = !lampState[which];
    const on = lampState[which];
    sound.playFoley('switch');
    if (which === 'living') {
      setLightEnabled('lamp-living-west', on, 0.48);
      const sm = mats.get('mta_drum_shade');
      if (sm) { sm.emissive.set(on ? 0.84 : 0.0, on ? 0.68 : 0.0, on ? 0.36 : 0.0); sm.update(); }
      return `living floor lamp · ${on ? 'on' : 'off'}`;
    }
    if (which === 'office') {
      setLightEnabled('lamp-office-flr', on, 0.38);
      const om = mats.get('hero_brightech_floor_lamp');
      if (om) { om.emissive.set(on ? 0.14 : 0.0, on ? 0.10 : 0.0, on ? 0.05 : 0.0); om.update(); }
      return `office floor lamp · ${on ? 'on' : 'off'}`;
    }
    if (which === 'bedroom') {
      setLightEnabled('lamp-bedroom-se', on, 0.40);
      const bm = mats.get('bed_lamp_shade');
      if (bm) { bm.emissive.set(on ? 0.56 : 0.0, on ? 0.42 : 0.0, on ? 0.18 : 0.0); bm.update(); }
      const bl = mats.get('hero_bed_se_table_lamp');
      if (bl) { bl.emissive.set(on ? 0.86 : 0.0, on ? 0.66 : 0.0, on ? 0.30 : 0.0); bl.update(); }
      return `bedroom lamp · ${on ? 'on' : 'off'}`;
    }
    if (which === 'happylight') {
      const hm = mats.get('hero_verilux_happylight');
      if (hm) { hm.emissive.set(on ? 0.72 : 0.0, on ? 0.68 : 0.0, on ? 0.56 : 0.0); hm.update(); }
      return `verilux happylight · ${on ? 'on' : 'off'}`;
    }
    return '';
  }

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
  const toW = (u, y, w) => (Rl2w ? mulMat3(Rl2w, u, y, w) : new pc.Vec3(u, y, w));
  const tvYawRad = (20.0 * Math.PI) / 180.0;
  const tvU = -5.34 - 0.04 * Math.cos(tvYawRad);
  const tvW = -0.74 + 0.04 * Math.sin(tvYawRad);

  const interactables = [
    { id: 'tv', label: 'click · switch tv (spotify / league / fire / off)', posW: toW(tvU, 0.99, tvW), radius: 0.62, maxDist: 5.5 },
    { id: 'living_lamp', label: 'click · toggle living floor lamp', posW: toW(-5.80, 1.36, 1.44), radius: 0.25, maxDist: 4.5 },
    { id: 'office_lamp', label: 'click · toggle office floor lamp', posW: toW(1.75, 1.44, -1.11), radius: 0.24, maxDist: 4.5 },
    { id: 'bedroom_lamp', label: 'click · toggle bedroom corner lamp', posW: toW(7.66, 0.92, 1.50), radius: 0.22, maxDist: 4.5 },
    { id: 'happylight', label: 'click · toggle verilux happylight', posW: toW(3.70, 0.89, -0.80), radius: 0.20, maxDist: 4.0 },
    { id: 'echo_dot', label: 'click · ping amazon echo dot', posW: toW(7.575, 0.81, 1.385), radius: 0.16, maxDist: 3.8 },
    { id: 'tidbyt', label: 'click · tap tidbyt background', posW: toW(-3.83, 1.60, -0.78), radius: 0.17, maxDist: 3.8 },
    { id: 'vinyl', label: 'click · swap vinyl cover (spotify)', posW: toW(-4.18, 1.22, -0.88), radius: 0.20, maxDist: 3.8 },
    { id: 'fan', label: 'click · cycle ceiling fans speed', posW: toW(-4.75, 2.52, 0.20), radius: 0.45, maxDist: 5.0 },
    { id: 'fan', label: 'click · cycle ceiling fans speed', posW: toW(2.76, 2.52, -0.10), radius: 0.42, maxDist: 5.0 },
    { id: 'fan', label: 'click · cycle ceiling fans speed', posW: toW(6.20, 2.52, 0.25), radius: 0.45, maxDist: 5.0 },
  ];

  const rayOrigin = new pc.Vec3();
  const rayTarget = new pc.Vec3();
  const rayDir = new pc.Vec3();
  const toObj = new pc.Vec3();

  function pickInteractableByRay(origin, dir) {
    let best = null;
    let bestT = Infinity;
    for (const item of interactables) {
      toObj.sub2(item.posW, origin);
      const t = toObj.dot(dir);
      if (t < 0.12 || t > item.maxDist) continue;
      const d2 = toObj.lengthSq() - t * t;
      if (d2 <= item.radius * item.radius && t < bestT) {
        bestT = t;
        best = item;
      }
    }
    const softHit = softSys.pickSoft(origin, dir);
    if (softHit && softHit.dist < bestT) {
      best = softHit;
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
    if (item.id === 'living_lamp') return toggleLamp('living');
    if (item.id === 'office_lamp') return toggleLamp('office');
    if (item.id === 'bedroom_lamp') return toggleLamp('bedroom');
    if (item.id === 'happylight') return toggleLamp('happylight');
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
      return `ceiling fan · ${cycleFan()}`;
    }
    if (item.id === 'soft') {
      return softSys.pokeSoft(item);
    }
    return null;
  }

  // Animated pivoted nodes: 3D Sun Clock hands, 14 Plants, Ceiling Fan
  const sunHands = {
    h: rootEntity.findByName('anim_sun_hand_h'),
    m: rootEntity.findByName('anim_sun_hand_m'),
    s: rootEntity.findByName('anim_sun_hand_s'),
  };
  const fanNodes = [
    rootEntity.findByName('anim_ceiling_fan'),
    rootEntity.findByName('anim_ceiling_fan_s0'),
    rootEntity.findByName('anim_ceiling_fan_s1'),
    rootEntity.findByName('anim_office_fan'),
    rootEntity.findByName('anim_office_fan_s0'),
    rootEntity.findByName('anim_office_fan_s1'),
    rootEntity.findByName('anim_bedroom_fan'),
    rootEntity.findByName('anim_bedroom_fan_s0'),
    rootEntity.findByName('anim_bedroom_fan_s1'),
  ].filter(Boolean);

  const plants = [];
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
    }
    for (const ch of node.children || []) walk(ch);
  };
  walk(rootEntity);

  const sunBase = {
    h: sunHands.h ? captureBase(sunHands.h) : null,
    m: sunHands.m ? captureBase(sunHands.m) : null,
    s: sunHands.s ? captureBase(sunHands.s) : null,
  };
  const fanBases = fanNodes.map(captureBase);
  let fanAngle = 0;
  let fanSpeedMode = 1;
  function cycleFan() {
    fanSpeedMode = (fanSpeedMode + 1) % 3;
    return ['off', 'lazy', 'breezy'][fanSpeedMode];
  }

  let totalTime = 0;
  let rotorSpin = 0;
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
    const near = Math.max(0.05, dPlane + 0.015);
    const scale = near / dPlane;
    m.frustumState.l = (cx - m.w * 0.5) * scale;
    m.frustumState.r = (cx + m.w * 0.5) * scale;
    m.frustumState.b = (cy - m.h * 0.5) * scale;
    m.frustumState.t = (cy + m.h * 0.5) * scale;
    m.frustumState.near = near;
    m.frustumState.far = 22.0;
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
    const perfNow = performance.now();
    const wx = bensonSite.getWeather();

    // A) Live animated bensonperry.com on left curved 34" ultrawide
    if (siteState && perfNow - siteState.lastDrawMs >= 100) {
      siteState.lastDrawMs = perfNow;
      bensonSite.drawFullMonitor();
      siteState.tex.upload();
      siteState.frames++;
    }

    // B) Live Brooklyn weather windows (sky, clouds, brownstones, rain/snow!)
    if (winWeather) {
      winWeather.update(wx, totalTime, perfNow);
    }

    // C) Live interactive LG OLED TV (Spotify / League / Fireplace / Off)
    if (liveTv) {
      liveTv.update(totalTime, perfNow, presence);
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

    // E) Gently swaying indoor plants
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

    // F) Ceiling fan rotation
    if (fanBases.length > 0 && fanSpeedMode > 0) {
      const degPerSec = fanSpeedMode === 1 ? 38.0 : 125.0;
      fanAngle = (fanAngle + degPerSec * safeDt) % 360.0;
      for (const fb of fanBases) {
        fb.tmpQ.setFromEulerAngles(0, fanAngle, 0);
        fb.outQ.mul2(fb.baseQ, fb.tmpQ);
        fb.ent.setLocalRotation(fb.outQ);
      }
    }

    // G) Amazon Echo Dot Alexa ring (gentle idle breath OR vivid cyan-blue listening swirl on click!)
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

    // H) Live PC presence indicator on Fractal North power LED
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

    // H2) Valve Steam Machine customizable front LED bar subtle SteamOS pulse
    if (steamLedMat) {
      const sp = 0.68 + 0.32 * Math.sin(totalTime * 1.9);
      steamLedMat.emissive.set(0.18 * sp, 0.72 * sp, 1.0 * sp);
      steamLedMat.update();
    }

    // I) Window daylight warmth sync
    if (practicalLightsRoot && wx.ready) {
      const dayIntensity = 0.28 * (1.0 - 0.55 * wx.night);
      const winR = 0.96 + 0.04 * wx.dusk - 0.14 * wx.night;
      const winG = 0.98 - 0.14 * wx.dusk - 0.12 * wx.night;
      const winB = 1.00 - 0.28 * wx.dusk;
      for (const nm of ['day-living-win', 'day-bedroom-win']) {
        const le = practicalLightsRoot.findByName(nm);
        if (le && le.light) {
          le.light.intensity = dayIntensity;
          le.light.color.set(winR, winG, winB);
        }
      }
    }

    // J) Spatial ambient audio & live soft-body cushion/pillow/blanket physics update
    const camPos = cameraEntity.getPosition();
    sound.update(camPos, wx, fanSpeedMode);
    softSys.update(safeDt, camPos);

    // K) Hovering mini cinewhoop FPV drone pose
    drone.root.enabled = true;
    const bobY = Math.sin(totalTime * 3.4) * 0.0065;
    drone.root.setPosition(camPos.x, camPos.y + bobY, camPos.z);
    const forward = cameraEntity.forward;
    const right = cameraEntity.right;
    const fwdSpeed = state.vel.dot(forward);
    const sideSpeed = state.vel.dot(right);
    const pitchTilt = Math.max(-18, Math.min(18, -fwdSpeed * 5.5 + state.pitch * 0.35));
    const rollTilt = Math.max(-18, Math.min(18, -sideSpeed * 6.5 + state.roll * 1.8));
    drone.root.setEulerAngles(0, state.yaw, 0);
    drone.bodyRoot.setLocalEulerAngles(pitchTilt, 0, rollTilt);
    rotorSpin = (rotorSpin + 1680.0 * safeDt) % 360.0;
    for (let i = 0; i < drone.rotors.length; i++) {
      drone.rotors[i].setLocalEulerAngles(0, i % 2 === 0 ? rotorSpin : -rotorSpin, 0);
    }

    // L) Real planar mirrors
    if (mirrorSys) {
      if (!mirrorSys.enabled) {
        for (const m of mirrorSys.mirrors) m.camEnt.enabled = false;
        mirrorSys.activeMirrorName = null;
        return;
      }

      let bestMirror = null;
      let bestDist = Infinity;
      for (const m of mirrorSys.mirrors) {
        m.camEnt.enabled = false;
        tmpDiff.sub2(camPos, m.centerW);
        const dPlane = tmpDiff.dot(m.normalW);
        if (dPlane <= 0.06) continue;
        const dist = tmpDiff.length();
        const dirToM = tmpToM.sub2(m.centerW, camPos).normalize();
        const lookDot = forward.dot(dirToM);
        if (!m.initialized) { bestMirror = m; bestDist = 0; break; }
        if (dist < 6.5 && lookDot > -0.15 && dist < bestDist) {
          bestDist = dist;
          bestMirror = m;
        }
      }

      if (!bestMirror) {
        const uninit = mirrorSys.mirrors.find((m) => !m.initialized);
        if (uninit) {
          const fakeEye = uninit.centerW.clone().add(uninit.normalW.clone().mulScalar(1.15));
          positionMirrorCamera(uninit, fakeEye);
          uninit.camEnt.enabled = true;
          uninit.initialized = true;
          uninit.lastRenderMs = perfNow;
          mirrorSys.activeMirrorName = uninit.name;
        } else {
          mirrorSys.activeMirrorName = null;
        }
        return;
      }

      const minInterval = bestDist < 3.0 ? 16 : 40;
      if (!bestMirror.initialized || perfNow - bestMirror.lastRenderMs >= minInterval) {
        positionMirrorCamera(bestMirror, camPos);
        bestMirror.camEnt.enabled = true;
        bestMirror.initialized = true;
        bestMirror.lastRenderMs = perfNow;
        mirrorSys.activeMirrorName = bestMirror.name;
      }
    }
  }

  return {
    update,
    cycleFan,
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
    interactScreen: (x, y) => activateItem(pickScreen(x, y)),
    interactCenter: () => activateItem(pickCenter()),
    getDebugState: () => ({
      bensonSiteFrames: siteState ? siteState.frames : 0,
      tvMode: liveTv ? liveTv.getMode() : null,
      weather: bensonSite.getWeather(),
      presence,
      soundEnabled: sound.isEnabled(),
      mirrors: mirrorSys ? mirrorSys.mirrors.map((m) => ({ name: m.name, initialized: m.initialized })) : [],
      activeMirror: mirrorSys ? mirrorSys.activeMirrorName : null,
      plantsCount: plants.length,
      softBodiesCount: softSys.count(),
      sunClockHands: Boolean(sunBase.h && sunBase.m && sunBase.s),
      fanSpeed: ['off', 'lazy', 'breezy'][fanSpeedMode],
      lamps: { ...lampState },
    }),
  };
}

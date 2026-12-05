import * as pc from './vendor/playcanvas.mjs';

const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=40.6782&longitude=-73.9442' +
  '&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m&daily=sunrise,sunset' +
  '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America%2FNew_York&forecast_days=1';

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
  let weatherReady = false;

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
      caption = `brooklyn · ${liveTemp}° · ${label}`;
      weatherReady = true;
    } catch {
      caption = 'brooklyn · live sky';
    }
    setLight(getNycTimeDetailed().minutesOfDay);
    Object.assign(cur, target);
  }

  // Deterministic Brooklyn skyline geometry matching window.js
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
    // Pigeons in fair daylight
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
    // Skyline silhouettes + rooftop water towers + twinkling windows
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
    // Rain / snow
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
    // Sash window frame
    boxG(0, 0, W - 1, H - 1, '=', '|', '+', C.frame);
    boxG(1, 1, W - 2, H - 2, '-', '|', '+', C.frame);
    for (const x of [38, 39]) { vline(x, 2, H - 3, '|', C.frame); setG(x, 1, '+', C.frame); setG(x, H - 2, '+', C.frame); }
  }

  // Canvas 1024x432 (exact 21:9 ultrawide!)
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 432;
  const ctx = canvas.getContext('2d', { alpha: false });

  function drawFullMonitor() {
    stepSky();
    const cw = canvas.width;
    const chH = canvas.height;

    // 1. Subtle Chrome dark top tab bar + address bar (y = 0..42)
    ctx.fillStyle = '#202124';
    ctx.fillRect(0, 0, cw, 22);
    ctx.fillStyle = '#323639';
    ctx.fillRect(0, 22, cw, 22);
    // Active Chrome tab "benson perry"
    ctx.fillStyle = '#323639';
    ctx.fillRect(10, 4, 156, 18);
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(18, 10, 8, 8);
    ctx.fillStyle = '#e8eaed';
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.fillText('benson perry', 32, 16);
    // Inactive tabs
    ctx.fillStyle = '#9aa0a6';
    ctx.fillText('bensonperry.com/apt', 180, 16);
    ctx.fillText('github · benson', 320, 16);
    // Window controls
    ctx.fillStyle = '#9aa0a6';
    ctx.fillText('—    □    ✕', cw - 72, 15);
    // URL omnibox
    ctx.fillStyle = '#202124';
    ctx.fillRect(72, 25, 420, 16);
    ctx.fillStyle = '#bdc1c6';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('←   →   ↻', 14, 37);
    ctx.fillStyle = '#e8eaed';
    ctx.fillText('https://bensonperry.com', 86, 37);

    // 2. Warm vellum bensonperry.com page body (y = 44..404)
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(0, 44, cw, chH - 72);

    // Left main column: Header + Live Animated Brooklyn ASCII Window!
    const lx = 34;
    ctx.fillStyle = '#111111';
    ctx.font = '400 24px Georgia, "Times New Roman", serif';
    ctx.fillText('benson perry', lx, 78);
    ctx.fillStyle = '#767676';
    ctx.font = '400 12px Georgia, "Times New Roman", serif';
    ctx.fillText('ideas both good and bad', lx, 95);

    // Nav links with subtle underlines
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

    // Live 78x17 ASCII Brooklyn Window (exact window.js character grid!)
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
    // Live weather caption under window
    ctx.fillStyle = '#9a9288';
    ctx.font = '10.5px "Courier New", Courier, monospace';
    const capW = ctx.measureText(caption).width;
    ctx.fillText(caption, wx0 + W * cellW - capW, wy0 + H * cellH + 8);

    // Subtle footer row of recent listens album swatches under window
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

    // Right column (ultrawide view): Projects & Thoughts straight from bensonperry.com!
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

    // 3. Dark Windows 11 taskbar at bottom (y = 404..432) with live NYC clock
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, chH - 28, cw, 28);
    ctx.fillStyle = '#2d3139';
    ctx.fillRect(0, chH - 28, cw, 1);
    // Centered pinned app icons
    const iconCols = ['#38bdf8', '#facc15', '#34d399', '#fb7185', '#a78bfa'];
    for (let i = 0; i < iconCols.length; i++) {
      ctx.fillStyle = iconCols[i];
      ctx.fillRect(cw * 0.5 - 66 + i * 28, chH - 20, 14, 13);
    }
    const nowT = getNycTimeDetailed();
    const h12 = nowT.h % 12 || 12;
    const ampm = nowT.h >= 12 ? 'PM' : 'AM';
    const timeStr = `${h12}:${String(nowT.m).padStart(2, '0')} ${ampm}`;
    ctx.fillStyle = '#e8eaed';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(timeStr, cw - 66, chH - 10);
  }

  // Warm up 45 ticks so clouds & sky are already populated on frame 1
  setLight(getNycTimeDetailed().minutesOfDay);
  Object.assign(cur, target);
  for (let i = 0; i < 45; i++) stepSky();
  fetchWeather();
  setInterval(fetchWeather, 15 * 60 * 1000);
  setInterval(() => setLight(getNycTimeDetailed().minutesOfDay), 60 * 1000);

  return {
    canvas,
    drawFullMonitor,
    getWeather: () => ({ ...cur, temp: liveTemp, caption, ready: weatherReady }),
  };
}

// =============================================================================
// 2. CUTE HOVERING MINI CINEWHOOP FPV DRONE (visible ONLY inside real mirrors!)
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
  const matDuct = mkMat(0.10, 0.80, 0.68, 0.32, 0.15, [0.04, 0.22, 0.19]); // teal-mint cinewhoop prop guards!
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

  // Central beveled carbon-fiber fuselage pod + top LiPo battery pack
  addPart('drone-core', 'box', [0, 0, 0], [0.095, 0.032, 0.110], matCarbon);
  addPart('drone-lipo', 'box', [0, 0.024, 0.008], [0.064, 0.022, 0.078], matCarbon);
  // Cute forward-facing FPV camera snout (`-Z` is forward in PlayCanvas camera space!)
  const camLens = addPart('drone-lens', 'cylinder', [0, 0.004, -0.058], [0.028, 0.020, 0.028], matLens);
  camLens.setLocalEulerAngles(90, 0, 0);
  // Warm front LED headlight bar + 2 expressive glowing cyan micro-LED "eyes" flanking the lens!
  addPart('drone-eye-L', 'sphere', [-0.026, 0.006, -0.056], [0.012, 0.012, 0.010], matEye);
  addPart('drone-eye-R', 'sphere', [0.026, 0.006, -0.056], [0.012, 0.012, 0.010], matEye);
  addPart('drone-hl', 'box', [0, -0.012, -0.055], [0.044, 0.007, 0.006], matHeadlight);
  // Rear crimson tail status LED
  addPart('drone-tail', 'box', [0, 0.004, 0.056], [0.036, 0.008, 0.006], matTail);

  // 4 ducted cinewhoop prop guards + 4 spinning rotor blades!
  const rotors = [];
  const corners = [
    [-0.068, 0.008, -0.064],
    [0.068, 0.008, -0.064],
    [-0.068, 0.008, 0.064],
    [0.068, 0.008, 0.064],
  ];
  corners.forEach(([cx, cy, cz], idx) => {
    // Arm strut from fuselage to duct
    const arm = addPart(`drone-arm-${idx}`, 'box', [cx * 0.52, -0.004, cz * 0.52], [0.016, 0.008, 0.085], matCarbon);
    arm.setLocalEulerAngles(0, idx === 0 || idx === 3 ? -45 : 45, 0);
    // Ducted guard ring (torus-like hollow ring using 8 slim curved segments)
    const duct = new pc.Entity(`drone-duct-${idx}`);
    duct.setLocalPosition(cx, cy, cz);
    bodyRoot.addChild(duct);
    const rDuct = 0.046;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const seg = addPart(`dseg-${idx}-${k}`, 'box', [Math.cos(a) * rDuct, 0, Math.sin(a) * rDuct], [0.007, 0.022, 0.030], matDuct, duct);
      seg.setLocalEulerAngles(0, (-a * 180) / Math.PI, 0);
    }
    // Motor hub + spinning cross-blade rotor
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
// 3. REAL PLANAR MIRRORS (Off-Axis Exact Frustum Reflection + Drone Self)
// =============================================================================
function buildPlanarMirrors(app, rootEntity, collisionGrid, droneLayerId, mirrorsLayerId) {
  if (!collisionGrid || !collisionGrid.R_l2w) return null;
  const R = collisionGrid.R_l2w;
  const device = app.graphicsDevice;

  // Locate the 4 dedicated mirror materials AND move their render components onto the dedicated `Mirrors` layer
  // so mirror cameras (rendering [World, DroneSelf]) NEVER sample their own active WebGPU RenderTarget!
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

  // Exact local-space mirror definitions matching build_semantic_apartment.py
  const kYaw = (30.0 * Math.PI) / 180.0;
  const kLean = (-4.8 * Math.PI) / 180.0;
  const kNx = -Math.sin(kYaw) * Math.cos(kLean);
  const kNy = Math.sin(kLean);
  const kNz = -Math.cos(kYaw) * Math.cos(kLean);
  const kRx = -Math.cos(kYaw);
  const kRz = Math.sin(kYaw);

  const specs = [
    {
      name: 'mat_mirror_hall',
      center: [0.690, 1.110, 0.340],
      normal: [0, 0, 1],
      right: [1, 0, 0],
      up: [0, 1, 0],
      w: 0.990,
      h: 1.990,
      flipU: true,
      res: 512,
    },
    {
      name: 'mat_mirror_bath',
      center: [0.270, 1.600, -1.132],
      normal: [0, 0, 1],
      right: [1, 0, 0],
      up: [0, 1, 0],
      w: 0.656,
      h: 0.736,
      flipU: true,
      res: 512,
    },
    {
      name: 'mat_mirror_bed',
      center: [4.674, 1.025, -0.370],
      normal: [1, 0, 0],
      right: [0, 0, -1],
      up: [0, 1, 0],
      w: 0.820,
      h: 2.010,
      flipU: true,
      res: 512,
    },
    {
      name: 'mat_mirror_knife',
      center: [-1.840, 0.720, 1.240],
      normal: [kNx, kNy, kNz],
      right: [kRx, 0, kRz],
      up: [0, 1, 0],
      w: 0.300,
      h: 1.350,
      flipU: false,
      res: 384,
    },
  ];

  const worldLayer = app.scene.layers.getLayerByName('World');
  const mirrorLayers = worldLayer ? [worldLayer.id, droneLayerId] : [droneLayerId];
  const rtFlipV = !device.isWebGPU;

  const mirrors = [];
  for (const sp of specs) {
    const mat = matByName.get(sp.name);
    if (!mat) continue;

    const colorBuf = new pc.Texture(device, {
      name: `rt-${sp.name}`,
      width: sp.res,
      height: sp.res,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: false,
      minFilter: pc.FILTER_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    const rt = new pc.RenderTarget({
      colorBuffer: colorBuf,
      depth: true,
      flipY: false,
    });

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
      projMat.setFrustum(
        frustumState.l,
        frustumState.r,
        frustumState.b,
        frustumState.t,
        frustumState.near,
        frustumState.far
      );
    };
    camEnt.enabled = false;
    app.root.addChild(camEnt);

    // Bind live RenderTarget cleanly as reflective mirror glass surface (unlit direct reflection + crisp silver tint!)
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
    const rightW = mulMat3(R, sp.right[0], sp.right[1], sp.right[2]).normalize();
    const upW = mulMat3(R, sp.up[0], sp.up[1], sp.up[2]).normalize();

    // Camera basis looking straight OUT of mirror along +normalW:
    // PlayCanvas camera looks along -Z, so camZ = -normalW, camY = upW, camX = camY x camZ!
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
      name: sp.name,
      mat,
      mi: miByName.get(sp.name),
      rt,
      camEnt,
      frustumState,
      centerW,
      normalW,
      camX,
      camY,
      camQuat,
      w: sp.w,
      h: sp.h,
      initialized: false,
      lastRenderMs: 0,
    });
  }

  return {
    mirrors,
    enabled: true,
    activeMirrorName: null,
  };
}

// =============================================================================
// 4. MAIN LIVE WORLD CONTROLLER (Site + Mirrors + Drone + Sun Clock + Plants)
// =============================================================================
export function createLiveWorld(app, rootEntity, cameraEntity, collisionGrid, practicalLightsRoot) {
  const device = app.graphicsDevice;

  // Add dedicated `Mirrors` layer (main camera ONLY -> prevents WebGPU read-write RT hazard!)
  // and `DroneSelf` layer (mirror cameras ONLY -> hidden from first-person view, visible in reflections!)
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
  // Main camera renders Mirrors (NOT DroneSelf!)
  if (cameraEntity && cameraEntity.camera) {
    const mainLayers = cameraEntity.camera.layers.filter((id) => id !== droneLayer.id && id !== mirrorsLayer.id);
    mainLayers.push(mirrorsLayer.id);
    cameraEntity.camera.layers = mainLayers;
  }
  // Ensure scene lights also illuminate DroneSelf layer so the drone looks crisp in reflections
  for (const lc of app.root.findComponents('light')) {
    if (lc && Array.isArray(lc.layers) && !lc.layers.includes(droneLayer.id)) {
      lc.layers = [...lc.layers, droneLayer.id];
    }
  }

  // 1) Build cute hovering mini cinewhoop FPV drone self
  const drone = buildCinewhoopDroneEntity(app, droneLayer.id);

  // 2) Build live animated bensonperry.com on left 34" curved ultrawide (`ultrawide_monitor`)
  const bensonSite = createBensonSiteRenderer();
  let siteState = null;
  let echoRingMat = null;
  for (const rc of rootEntity.findComponents('render')) {
    for (const mi of rc.meshInstances || []) {
      const m = mi.material;
      if (!m || !m.name) continue;
      if (m.name === 'ultrawide_monitor' && !siteState) {
        bensonSite.drawFullMonitor();
        const origMap = m.emissiveMap || m.diffuseMap;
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
        m.diffuseMap = tex;
        m.emissiveMap = tex;
        m.emissive.set(1.0, 1.0, 1.0);
        m.update();
        siteState = { mat: m, tex, lastDrawMs: 0, frames: 1 };
      } else if (m.name === 'mat_echo_ring') {
        echoRingMat = m;
      }
    }
  }

  // 3) Build real planar mirrors (`mat_mirror_hall`, `mat_mirror_bath`, `mat_mirror_bed`, `mat_mirror_knife`)
  const mirrorSys = buildPlanarMirrors(app, rootEntity, collisionGrid, droneLayer.id, mirrorsLayer.id);

  // 4) Find pivoted animated nodes: 3D Bedroom Sun Clock hands, 14 Plant nodes, Ceiling Fan!
  const sunHands = {
    h: rootEntity.findByName('anim_sun_hand_h'),
    m: rootEntity.findByName('anim_sun_hand_m'),
    s: rootEntity.findByName('anim_sun_hand_s'),
  };
  const fanNodes = [
    rootEntity.findByName('anim_ceiling_fan'),
    rootEntity.findByName('anim_ceiling_fan_s0'),
    rootEntity.findByName('anim_ceiling_fan_s1'),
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

  // Cache base rotations of clock hands & fan blades (their nodes carry R_l2w orientation!)
  const sunBase = {
    h: sunHands.h ? captureBase(sunHands.h) : null,
    m: sunHands.m ? captureBase(sunHands.m) : null,
    s: sunHands.s ? captureBase(sunHands.s) : null,
  };
  const fanBases = fanNodes.map(captureBase);
  let fanAngle = 0;
  let fanSpeedMode = 1; // 0=off, 1=lazy, 2=breezy

  let totalTime = 0;
  let rotorSpin = 0;
  const tmpDiff = new pc.Vec3();
  const tmpRef = new pc.Vec3();
  const tmpToM = new pc.Vec3();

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

    // A) Update live animated bensonperry.com on curved left 34" ultrawide (~10 fps)
    if (siteState && perfNow - siteState.lastDrawMs >= 100) {
      siteState.lastDrawMs = perfNow;
      bensonSite.drawFullMonitor();
      siteState.tex.upload();
      siteState.frames++;
    }

    // B) Live 3D Bedroom Sun Clock Hands (exact NYC time!)
    if (sunBase.h || sunBase.m || sunBase.s) {
      const t = getNycTimeDetailed();
      const secExact = t.s + t.ms / 1000.0;
      const minExact = t.m + secExact / 60.0;
      const hrExact = (t.h % 12) + minExact / 60.0;
      // Clock face points along local +U (+X); clockwise when facing +U from +U side = +X right-hand rotation!
      // Verify: hand rests along +Y; 3 o'clock is toward -W (-Z) when looking at +U face from bedroom (+U):
      // R_x(+90°) maps (0, 1, 0) -> (0, 0, +1) = +W (left/9 o'clock), so clockwise (toward -W) is -angle around +X!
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

    // C) Gently swaying indoor plants (subtle organic multi-sine airflow, gently scaled by live Brooklyn wind!)
    const wx = bensonSite.getWeather();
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

    // D) Lazy living room ceiling fan rotation (`F` cycles off / lazy / breezy)
    if (fanBases.length > 0 && fanSpeedMode > 0) {
      const degPerSec = fanSpeedMode === 1 ? 38.0 : 125.0;
      fanAngle = (fanAngle + degPerSec * safeDt) % 360.0;
      for (const fb of fanBases) {
        fb.tmpQ.setFromEulerAngles(0, fanAngle, 0);
        fb.outQ.mul2(fb.baseQ, fb.tmpQ);
        fb.ent.setLocalRotation(fb.outQ);
      }
    }

    // E) Gentle breathing glow on bedroom Amazon Echo Dot Alexa cyan LED ring
    if (echoRingMat) {
      const pulse = 0.72 + 0.28 * Math.sin(totalTime * 2.1);
      echoRingMat.emissive.set(0.14 * pulse, 0.80 * pulse, 1.0 * pulse);
      echoRingMat.update();
    }

    // F) Subtle live Brooklyn sky/time-of-day warmth sync on living & bedroom window daylight lamps
    if (practicalLightsRoot && wx.ready) {
      const dayIntensity = 0.28 * (1.0 - 0.55 * wx.night);
      const winR = 0.96 + 0.04 * wx.dusk - 0.14 * wx.night;
      const winG = 0.98 - 0.14 * wx.dusk - 0.12 * wx.night;
      const winB = 1.00 - 0.28 * wx.dusk + 0.00 * wx.night;
      for (const nm of ['day-living-win', 'day-bedroom-win']) {
        const le = practicalLightsRoot.findByName(nm);
        if (le && le.light) {
          le.light.intensity = dayIntensity;
          le.light.color.set(winR, winG, winB);
        }
      }
    }

    // G) Cute Hovering Mini Cinewhoop FPV Drone pose (follows player camera, banks with velocity!)
    drone.root.enabled = true;
    const camPos = cameraEntity.getPosition();
    const bobY = Math.sin(totalTime * 3.4) * 0.0065;
    drone.root.setPosition(camPos.x, camPos.y + bobY, camPos.z);
    // Align drone yaw to player yaw so it faces the mirror right back at you, plus live velocity pitch/roll!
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

    // H) Real Planar Mirrors: render uninitialized mirrors once, then update closest front-facing mirror at ~30 fps!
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
        if (dPlane <= 0.06) continue; // player behind mirror plane
        const dist = tmpDiff.length();
        // Check if player is roughly within 6.5m and at least vaguely looking toward mirror (or uninitialized)
        const dirToM = tmpToM.sub2(m.centerW, camPos).normalize();
        const lookDot = forward.dot(dirToM);
        if (!m.initialized) {
          bestMirror = m;
          bestDist = 0;
          break;
        }
        if (dist < 6.5 && lookDot > -0.15 && dist < bestDist) {
          bestDist = dist;
          bestMirror = m;
        }
      }

      // First-time warm-up fallback for mirrors player isn't standing in front of yet: use a clean front vantage point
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

      const minInterval = bestDist < 2.6 ? 28 : 55; // ~35 fps up close, ~18 fps across room
      if (!bestMirror.initialized || perfNow - bestMirror.lastRenderMs >= minInterval) {
        positionMirrorCamera(bestMirror, camPos);
        bestMirror.camEnt.enabled = true;
        bestMirror.initialized = true;
        bestMirror.lastRenderMs = perfNow;
        mirrorSys.activeMirrorName = bestMirror.name;
      }
    }
  }

  function positionMirrorCamera(m, eyeW) {
    tmpDiff.sub2(eyeW, m.centerW);
    const dPlane = Math.max(0.08, tmpDiff.dot(m.normalW));
    // Virtual reflected eye behind mirror plane
    tmpRef.set(
      eyeW.x - 2.0 * dPlane * m.normalW.x,
      eyeW.y - 2.0 * dPlane * m.normalW.y,
      eyeW.z - 2.0 * dPlane * m.normalW.z
    );
    m.camEnt.setPosition(tmpRef);
    m.camEnt.setRotation(m.camQuat);

    // Exact off-axis frustum matching mirror quad bounds at distance dPlane (near plane = mirror plane clips behind-wall!)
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

  return {
    update,
    cycleFan: () => {
      fanSpeedMode = (fanSpeedMode + 1) % 3;
      return ['off', 'lazy', 'breezy'][fanSpeedMode];
    },
    toggleMirrors: () => {
      if (!mirrorSys) return false;
      mirrorSys.enabled = !mirrorSys.enabled;
      return mirrorSys.enabled;
    },
    getDebugState: () => ({
      bensonSiteFrames: siteState ? siteState.frames : 0,
      weather: bensonSite.getWeather(),
      mirrors: mirrorSys ? mirrorSys.mirrors.map((m) => ({ name: m.name, initialized: m.initialized })) : [],
      activeMirror: mirrorSys ? mirrorSys.activeMirrorName : null,
      plantsCount: plants.length,
      sunClockHands: Boolean(sunBase.h && sunBase.m && sunBase.s),
      fanSpeed: ['off', 'lazy', 'breezy'][fanSpeedMode],
    }),
  };
}

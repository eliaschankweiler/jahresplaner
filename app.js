(function () {
  'use strict';

  /* ============================================================
     Daten & Helfer
     ============================================================ */
  const STORE_KEY = 'jahresplaner-v1';

  const DEFAULT_CATEGORIES = [
    { id: 'uni',    label: 'Uni',    color: '#6f9fd8' },
    { id: 'lernen', label: 'Lernen', color: '#a98bd6' },
    { id: 'abgabe', label: 'Abgabe', color: '#e2725b' },
    { id: 'privat', label: 'Privat', color: '#7fb069' },
    { id: 'termin', label: 'Termin', color: '#d39b2a' }
  ];

  const BG_PRESETS = [
    { id: 'creme',    label: 'Creme',    color: '#f3e3c3' },
    { id: 'minze',    label: 'Minze',    color: '#d6ebd9' },
    { id: 'rose',     label: 'Rosé',     color: '#f5dbe0' },
    { id: 'lavendel', label: 'Lavendel', color: '#e2daf0' },
    { id: 'himmel',   label: 'Himmel',   color: '#d5e6f2' },
    { id: 'apfel',    label: 'Apfel',    color: '#e3edc9' }
  ];

  const FUR_PRESETS = [
    { id: 'orange',  label: 'Orange',  base: '#e6a15c', stripe: '#c07a3a', light: '#f6d7a9' },
    { id: 'grau',    label: 'Grau',    base: '#a9a9b3', stripe: '#7c7c8a', light: '#e4e4ec' },
    { id: 'schwarz', label: 'Schwarz', base: '#5a5049', stripe: '#3a322c', light: '#9c9088' },
    { id: 'braun',   label: 'Braun',   base: '#b07a4f', stripe: '#86573a', light: '#e8c7a0' },
    { id: 'creme',   label: 'Creme',   base: '#f0dcc0', stripe: '#d3b58f', light: '#fff6e8' },
    { id: 'rosa',    label: 'Rosé',    base: '#e8a8b0', stripe: '#c9808c', light: '#fbe0e4' }
  ];

  const EYE_PRESETS = [
    { id: 'gruen', label: 'Grün', color: '#7fbf4d' },
    { id: 'gold',  label: 'Gold', color: '#e3b23c' },
    { id: 'blau',  label: 'Blau', color: '#5fa8d3' }
  ];

  const SLOT_LABELS = { hat: 'Kopf', schal: 'Hals', brille: 'Gesicht' };

  const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const WEEKDAY_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
  function todayYmd() { return ymd(new Date()); }
  function startOfWeek(s) {
    const d = parseYmd(s);
    const wd = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - wd);
    return ymd(d);
  }
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function isYmd(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function isHex(s) { return typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function tint(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function findCat(id) {
    return state.categories.find(function (c) { return c.id === id; }) || null;
  }
  function catOf(e) {
    return findCat(e.category) || state.categories[0] || DEFAULT_CATEGORIES[0];
  }
  function catName() {
    return (state.cat && typeof state.cat.name === 'string' && state.cat.name.trim()) ? state.cat.name : 'Mausi';
  }

  /* ============================================================
     Zustand
     ============================================================ */
  function defaultState() {
    const t = todayYmd();
    return {
      entries: [],
      categories: DEFAULT_CATEGORIES.map(function (c) { return Object.assign({}, c); }),
      bg: '#f3e3c3',
      cat: {
        name: 'Mausi',
        fur: 'orange',
        eyes: 'gruen',
        sat: 100,
        lastFedAt: Date.now(),
        celebrateUntil: 0,
        coins: 0,
        feedDays: [],
        awardedWeeks: [],
        unlocked: [],
        equipped: { hat: null, schal: null, brille: null },
        coinBannerUntil: 0
      },
      view: 'month',
      cursor: t,
      selected: t,
      place: null,
      wxBg: true,
      wx: null,
      showCustomize: false
    };
  }

  function validEntry(e) {
    return e && typeof e === 'object' && typeof e.id === 'string' && isYmd(e.date) &&
      typeof e.title === 'string' && e.title.length > 0;
  }

  // Ein Eintrag gilt von date bis endDate. endDate fehlt bei alten Daten: dann ein Tag.
  function normEntry(e) {
    const start = e.date;
    const end = (isYmd(e.endDate) && e.endDate >= start) ? e.endDate : start;
    const allDay = !!e.allDay;
    const time = allDay ? '' : (typeof e.time === 'string' ? e.time.slice(0, 5) : '');
    return {
      id: e.id,
      date: start,
      endDate: end,
      allDay: allDay,
      title: e.title,
      time: time,
      category: e.category,
      type: e.type === 'termin' ? 'termin' : 'todo',
      done: !!e.done
    };
  }

  function isMultiDay(e) {
    return (e.endDate || e.date) !== e.date;
  }

  function shortDate(key) {
    const d = parseYmd(key);
    return d.getDate() + '.' + (d.getMonth() + 1) + '.';
  }

  function validCategories(list) {
    const out = [];
    (Array.isArray(list) ? list : []).forEach(function (c) {
      if (c && typeof c.id === 'string' && c.id &&
          typeof c.label === 'string' && c.label.trim() &&
          typeof c.color === 'string' && isHex(c.color)) {
        out.push({ id: c.id, label: c.label.trim().slice(0, 24), color: c.color.toLowerCase() });
      }
    });
    return out;
  }

  function validCat(raw, d) {
    const c = Object.assign({}, d.cat, { equipped: { hat: null, schal: null, brille: null } });
    if (!raw || typeof raw !== 'object') return c;
    if (typeof raw.name === 'string' && raw.name.trim()) c.name = raw.name.trim().slice(0, 16);
    if (FUR_PRESETS.some(function (p) { return p.id === raw.fur; })) c.fur = raw.fur;
    if (EYE_PRESETS.some(function (p) { return p.id === raw.eyes; })) c.eyes = raw.eyes;
    if (typeof raw.sat === 'number' && isFinite(raw.sat)) c.sat = Math.max(0, Math.min(100, raw.sat));
    if (typeof raw.lastFedAt === 'number' && isFinite(raw.lastFedAt)) c.lastFedAt = raw.lastFedAt;
    if (typeof raw.celebrateUntil === 'number' && isFinite(raw.celebrateUntil)) c.celebrateUntil = raw.celebrateUntil;
    if (typeof raw.coinBannerUntil === 'number' && isFinite(raw.coinBannerUntil)) c.coinBannerUntil = raw.coinBannerUntil;
    if (typeof raw.coins === 'number' && isFinite(raw.coins) && raw.coins >= 0) c.coins = Math.floor(raw.coins);
    if (Array.isArray(raw.feedDays)) c.feedDays = raw.feedDays.filter(isYmd).slice(-90);
    if (Array.isArray(raw.awardedWeeks)) c.awardedWeeks = raw.awardedWeeks.filter(isYmd).slice(-60);
    if (Array.isArray(raw.unlocked)) {
      c.unlocked = raw.unlocked.filter(function (id) {
        return ACCESSORIES.some(function (a) { return a.id === id; });
      });
    }
    if (raw.equipped && typeof raw.equipped === 'object') {
      Object.keys(c.equipped).forEach(function (slot) {
        const id = raw.equipped[slot];
        if (id && c.unlocked.indexOf(id) >= 0 &&
            ACCESSORIES.some(function (a) { return a.id === id && a.slot === slot; })) {
          c.equipped[slot] = id;
        }
      });
    }
    return c;
  }

  // Ort für die Wetteranzeige: Name und Koordinaten, sonst nichts.
  function validPlace(p) {
    if (!p || typeof p !== 'object') return null;
    if (typeof p.name !== 'string' || !p.name.trim()) return null;
    const lat = Number(p.latitude);
    const lon = Number(p.longitude);
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return {
      name: p.name.trim().slice(0, 60),
      admin: typeof p.admin === 'string' ? p.admin.trim().slice(0, 60) : '',
      country: typeof p.country === 'string' ? p.country.trim().slice(0, 60) : '',
      latitude: lat,
      longitude: lon
    };
  }

  // Zwischengespeichertes Wetter (damit es auch ohne Internet kurz sichtbar bleibt).
  function validWx(w, place) {
    if (!w || typeof w !== 'object' || !place) return null;
    if (typeof w.temp !== 'number' || !isFinite(w.temp)) return null;
    if (typeof w.code !== 'number' || !isFinite(w.code)) return null;
    if (typeof w.at !== 'number' || !isFinite(w.at)) return null;
    return {
      temp: w.temp,
      code: w.code,
      isDay: w.isDay === 1 ? 1 : 0,
      at: w.at,
      latitude: place.latitude,
      longitude: place.longitude
    };
  }

  function load() {
    const d = defaultState();
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return d;
      const s = JSON.parse(raw);
      const cats = validCategories(s.categories);
      const place = validPlace(s.place);
      const st = {
        entries: Array.isArray(s.entries) ? s.entries.filter(validEntry).map(normEntry) : [],
        categories: cats.length ? cats : d.categories,
        bg: isHex(s.bg) ? s.bg.toLowerCase() : d.bg,
        cat: validCat(s.cat, d),
        view: ['week', 'month', 'year'].indexOf(s.view) >= 0 ? s.view : 'month',
        cursor: isYmd(s.cursor) ? s.cursor : d.cursor,
        selected: isYmd(s.selected) ? s.selected : d.selected,
        place: place,
        wxBg: s.wxBg !== false,
        wx: place ? validWx(s.wx, place) : null,
        showCustomize: false
      };
      return st;
    } catch (err) {
      return d;
    }
  }

  let state = load();

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        entries: state.entries,
        categories: state.categories,
        bg: state.bg,
        cat: state.cat,
        view: state.view,
        cursor: state.cursor,
        selected: state.selected,
        place: state.place,
        wxBg: state.wxBg,
        wx: state.wx
      }));
    } catch (err) { /* Speicher nicht verfügbar: App läuft trotzdem */ }
  }

  function entriesOn(dateKey) {
    return state.entries
      .filter(function (e) { return e.date <= dateKey && dateKey <= (e.endDate || e.date); })
      .sort(function (a, b) {
        const aa = a.allDay ? 0 : 1;
        const ab = b.allDay ? 0 : 1;
        if (aa !== ab) return aa - ab;
        const ta = a.time || '99:99';
        const tb = b.time || '99:99';
        if (ta !== tb) return ta < tb ? -1 : 1;
        return a.title.localeCompare(b.title, 'de');
      });
  }

  /* ============================================================
     Katze: Sättigung, Füttern & Münzen
     ============================================================ */
  const DECAY_PER_HOUR = 4;    // Sättigung sinkt um 4 pro Stunde
  const FEED_AMOUNT = 25;      // ein abgehaktes ToDo gibt 25 Sättigung
  const CELEBRATE_MS = 4500;   // so lange freut sich die Katze
  const STREAK_DAYS = 3;       // so viele Füttertage pro Woche für eine Münze

  function satNow() {
    const c = state.cat;
    const hrs = Math.max(0, (Date.now() - (c.lastFedAt || Date.now())) / 3600000);
    return Math.max(0, Math.min(100, c.sat - hrs * DECAY_PER_HOUR));
  }

  function weekFeedCount() {
    const week = startOfWeek(todayYmd());
    return state.cat.feedDays.filter(function (d) { return startOfWeek(d) === week; }).length;
  }

  function feedCat() {
    const now = Date.now();
    const today = todayYmd();
    const c = state.cat;

    c.sat = Math.min(100, satNow() + FEED_AMOUNT);
    c.lastFedAt = now;
    c.celebrateUntil = now + CELEBRATE_MS;

    // Füttertag eintragen
    if (c.feedDays.indexOf(today) < 0) c.feedDays.push(today);
    c.feedDays = c.feedDays.slice(-90);

    // Entspannte Streak: 3 Füttertage in derselben Woche = 1 Münze
    const week = startOfWeek(today);
    const count = c.feedDays.filter(function (d) { return startOfWeek(d) === week; }).length;
    if (count >= STREAK_DAYS && c.awardedWeeks.indexOf(week) < 0) {
      c.awardedWeeks.push(week);
      c.awardedWeeks = c.awardedWeeks.slice(-60);
      c.coins += 1;
      c.coinBannerUntil = now + CELEBRATE_MS + 600;
    }
  }

  /* ============================================================
     Pixel-Art-Katze
     ============================================================ */
  const PALETTE = {
    o: '#3a2a1e', // Umriss
    b: '#e6a15c', // Fell
    d: '#c07a3a', // Streifen
    l: '#f6d7a9', // helles Fell
    p: '#f2a2a0', // Nase / Ohr innen
    w: '#fff4e0', // weiß / Glanz
    k: '#2b1c14', // Auge
    g: '#7fbf4d'  // Augenfarbe
  };

  const CAT_ROWS = [
    '........................',
    '.....oo..........oo.....',
    '.....obo........obo.....',
    '....obpbo......obpbo....',
    '....obbbbbbbbbbbbbbo....',
    '....obdbdbbbbbbdbdbo....',
    '....obbbbbbbbbbbbbbo....',
    '....obbwggbbbbwggbbo....',
    '....obbgkgbbbbgkgbbo....',
    '....obllwppwllbbbbbo....',
    '....oblwwoowwlbbbbbo....',
    '.....obllllllllllbo.....',
    '....odbbllllllllbbdoooo.',
    '....obbbllllllllbbboobo.',
    '....obbdlllllllldbboobo.',
    '....obbbbllllllbbbboobo.',
    '....obllllllllllllboodo.',
    '.....obllb....bllbboodo.',
    '......oooo....oooo..ooo.',
    '........................'
  ];
  const BLINK_ROW7 = '....obbbbbbbbbbbbbbo....';
  const BLINK_ROW8 = '....obbkkkbbbbkkkbbo....';

  const ART_SCALE = 8;
  const CAT_OFFSET_Y = 8; // so viele Reihen bleiben oben frei für Hüte
  const ART_H = CAT_ROWS.length + CAT_OFFSET_Y;
  const CANVAS_W = 24 * ART_SCALE;
  const CANVAS_H = ART_H * ART_SCALE;

  /* ---------- Zubehör (Pixel-Reihen, Koordinaten relative zur Zeichenfläche) ---------- */
  const ACC_COLORS = {
    o: '#3a2a1e',
    c: '#f2d9b0',
    r: '#c94f4f',
    s: '#4f9a9a',
    y: '#f0c04a',
    p: '#f08fa8',
    g: '#e2556b'
  };

  const ACC_BEANIE = [
    [8,  '........oooooooo........'],
    [9,  '.......orrrrrrrro.......'],
    [10, '......orrrrrrrrrro......'],
    [11, '......ocrcrcrcrcro......'],
    [12, '.....occcccccccccco.....']
  ];

  const ACC_PARTY = [
    [4,  '..........ppp...........'],
    [5,  '..........ppp...........'],
    [6,  '.........ccccc..........'],
    [7,  '........ppppppp.........'],
    [8,  '.......ccccccccc........'],
    [9,  '......ppppppppppp.......'],
    [10, '.....ccccccccccccc......'],
    [11, '.....ppppppppppppp......'],
    [12, '.....ooooooooooooo......']
  ];

  const ACC_CROWN = [
    [7,  '.......y..y..y..y.......'],
    [8,  '......yyyyyyyyyyyy......'],
    [9,  '......yyryyyyyyryy......'],
    [10, '......oooooooooooo......']
  ];

  const ACC_SCARF = [
    [19, '.....osssssssssssso.....'],
    [20, '....osssssssssssssso....'],
    [21, '..oso...................'],
    [22, '..oso...................'],
    [23, '..oso...................'],
    [24, '..oso...................'],
    [25, '..ooo...................']
  ];

  const ACC_GLASSES = [
    [15, '......ooooo..ooooo......'],
    [16, '......o...oooo...o......'],
    [17, '......ooooo..ooooo......']
  ];

  const ACCESSORIES = [
    { id: 'muetze',   label: 'Mütze',    slot: 'hat',    cost: 1, rows: ACC_BEANIE },
    { id: 'schal',    label: 'Schal',    slot: 'schal',  cost: 1, rows: ACC_SCARF },
    { id: 'brille',   label: 'Brille',   slot: 'brille', cost: 1, rows: ACC_GLASSES },
    { id: 'partyhut', label: 'Partyhut', slot: 'hat',    cost: 2, rows: ACC_PARTY },
    { id: 'krone',    label: 'Krone',    slot: 'hat',    cost: 2, rows: ACC_CROWN }
  ];

  function drawHeart(ctx, px, py, size, color) {
    const heart = ['h.h', 'hhh', '.h.'];
    ctx.fillStyle = color;
    for (let y = 0; y < heart.length; y++) {
      for (let x = 0; x < heart[y].length; x++) {
        if (heart[y][x] === 'h') ctx.fillRect(px + x * size, py + y * size, size, size);
      }
    }
  }

  function drawCat(now) {
    const canvas = document.getElementById('cat-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const s = ART_SCALE;
    const c = state.cat;
    const happy = now < c.celebrateUntil;
    const sat = satNow();

    /* Farben aus der Anpassung */
    const fur = FUR_PRESETS.find(function (p) { return p.id === c.fur; }) || FUR_PRESETS[0];
    const eye = EYE_PRESETS.find(function (p) { return p.id === c.eyes; }) || EYE_PRESETS[0];
    const pal = Object.assign({}, PALETTE, { b: fur.base, d: fur.stripe, l: fur.light, g: eye.color });

    /* Schatten */
    ctx.fillStyle = 'rgba(58, 42, 30, 0.16)';
    ctx.fillRect(4 * s, (CAT_OFFSET_Y + 18.6) * s, 16 * s, 0.5 * s);
    ctx.fillRect(6 * s, (CAT_OFFSET_Y + 19.1) * s, 12 * s, 0.4 * s);

    /* Atmen / Wackeln */
    let bob;
    if (happy) {
      const t = now - (c.celebrateUntil - CELEBRATE_MS);
      if (t < 1700) {
        bob = -Math.round(Math.abs(Math.sin(now / 90)) * 4); // mampfen
      } else {
        bob = -Math.round(Math.abs(Math.sin(now / 160)) * 5); // hüpfen vor Glück
      }
    } else if (sat < 35) {
      bob = 1; // geduckt, wenn hungrig
    } else {
      bob = (Math.floor(now / 650) % 2) ? 0 : -1; // ruhiges Atmen
    }

    /* Blinzeln */
    const blink = !happy && (now % 4200) < 150;

    const rows = CAT_ROWS.slice();
    if (blink) {
      rows[7] = BLINK_ROW7;
      rows[8] = BLINK_ROW8;
    }

    const oy = CAT_OFFSET_Y * s + bob;
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        ctx.fillStyle = pal[ch] || '#000';
        ctx.fillRect(x * s, oy + y * s, s, s);
      }
    }

    /* Angezogenes Zubehör */
    ACCESSORIES.forEach(function (a) {
      if (!c.equipped || c.equipped[a.slot] !== a.id) return;
      a.rows.forEach(function (r) {
        const y = r[0];
        const row = r[1];
        for (let x = 0; x < row.length; x++) {
          const ch = row[x];
          if (ch === '.') continue;
          ctx.fillStyle = ACC_COLORS[ch] || '#000';
          ctx.fillRect(x * s, y * s + bob, s, s);
        }
      });
    });

    /* Herzchen beim Füttern */
    if (happy) {
      const t = (now - (c.celebrateUntil - CELEBRATE_MS)) / 1000;
      for (let i = 0; i < 2; i++) {
        const ph = ((t * 0.85) + i * 0.45) % 1;
        const baseX = i === 0 ? 0 : 20;
        const px = Math.round((baseX + Math.sin(ph * 7 + i * 2) * 0.8) * s);
        const py = Math.round((CAT_OFFSET_Y + 5 - ph * 7) * s);
        ctx.globalAlpha = ph > 0.75 ? (1 - ph) / 0.25 : 1;
        drawHeart(ctx, px, py, 3, i === 0 ? '#e56b7a' : '#f28b8b');
      }
      ctx.globalAlpha = 1;
    }
  }

  function updateCatUI() {
    const fill = document.getElementById('cat-fill');
    const status = document.getElementById('cat-status');
    if (!fill || !status) return;

    const c = state.cat;
    const name = catName();
    const sat = Math.round(satNow());
    fill.style.width = sat + '%';
    fill.className = 'fill' + (sat >= 70 ? '' : sat >= 35 ? ' mid' : ' low');

    const now = Date.now();
    const happy = now < c.celebrateUntil;
    const feeding = now < (c.celebrateUntil - CELEBRATE_MS + 1700);

    if (happy && feeding) status.textContent = name + ' mampft genüsslich! Mjam!';
    else if (happy) status.textContent = name + ' schnurrt vor Glück!';
    else if (sat >= 70) status.textContent = name + ' ist satt und zufrieden.';
    else if (sat >= 35) status.textContent = name + ' hat ein bisschen Hunger.';
    else status.textContent = name + ' hat großen Hunger! Hake ein ToDo ab.';

    const prog = document.getElementById('cat-progress');
    if (prog) {
      prog.textContent = 'Diese Woche ' + Math.min(STREAK_DAYS, weekFeedCount()) + '/' + STREAK_DAYS + ' Füttertage · ' + c.coins + ' 🪙';
    }

    const banner = document.getElementById('coin-banner');
    if (banner) {
      if (now < c.coinBannerUntil) {
        banner.textContent = 'Streak geschafft! +1 Münze 🪙';
        banner.hidden = false;
      } else {
        banner.hidden = true;
      }
    }
  }

  function tick() {
    const now = Date.now();
    drawCat(now);
    updateCatUI();
    updateClock();
  }

  /* ============================================================
     Ansichten
     ============================================================ */
  const app = document.getElementById('app');

  function headerLabel() {
    const c = parseYmd(state.cursor);
    if (state.view === 'week') {
      const start = parseYmd(startOfWeek(state.cursor));
      const end = parseYmd(addDays(startOfWeek(state.cursor), 6));
      const sameMonth = start.getMonth() === end.getMonth();
      const sameYear = start.getFullYear() === end.getFullYear();
      if (sameMonth) {
        return 'Woche ' + start.getDate() + '.–' + end.getDate() + '. ' + MONTHS[start.getMonth()] + ' ' + start.getFullYear();
      }
      if (sameYear) {
        return 'Woche ' + start.getDate() + '. ' + MONTHS[start.getMonth()].slice(0, 3) + ' – ' + end.getDate() + '. ' + MONTHS[end.getMonth()].slice(0, 3) + ' ' + start.getFullYear();
      }
      return 'Woche ' + start.getDate() + '. ' + MONTHS[start.getMonth()].slice(0, 3) + ' ' + start.getFullYear() + ' – ' + end.getDate() + '. ' + MONTHS[end.getMonth()].slice(0, 3) + ' ' + end.getFullYear();
    }
    if (state.view === 'year') {
      return String(c.getFullYear());
    }
    return MONTHS[c.getMonth()] + ' ' + c.getFullYear();
  }

  function chipHTML(e) {
    const c = catOf(e);
    const done = e.type === 'todo' && e.done;
    const mark = e.type === 'todo' ? (done ? '✓ ' : '□ ') : '';
    const multi = isMultiDay(e) ? ' multi' : '';
    return '<span class="chip' + (done ? ' done' : '') + multi + '" title="' + esc(spanLabel(e)) + '" style="--c:' + c.color + ';--t:' + tint(c.color, 0.26) + '">' +
      mark + esc(e.title) + '</span>';
  }

  function monthView() {
    const c = parseYmd(state.cursor);
    const y = c.getFullYear();
    const m = c.getMonth();
    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7;
    const today = todayYmd();
    let cells = '';

    for (let i = 0; i < 42; i++) {
      const d = new Date(y, m, 1 - offset + i);
      const key = ymd(d);
      const other = d.getMonth() !== m;
      const es = entriesOn(key);
      const shown = es.slice(0, 3);
      const more = es.length - shown.length;
      cells += '<button type="button" class="daycell' +
        (other ? ' other' : '') +
        (key === today ? ' today' : '') +
        (key === state.selected ? ' selected' : '') +
        '" data-action="select-day" data-date="' + key + '">' +
        '<span class="dnum">' + d.getDate() + '</span>' +
        '<span class="chips">' + shown.map(chipHTML).join('') +
        (more > 0 ? '<span class="more">+' + more + ' weitere</span>' : '') + '</span>' +
        '</button>';
    }

    return '<div class="weekdays">' + WEEKDAYS.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div>' +
      '<div class="monthgrid">' + cells + '</div>';
  }

  function weekEntryHTML(e) {
    const c = catOf(e);
    const done = e.type === 'todo' && e.done;
    const prefix = e.allDay ? '<em>ganztägig</em> ' : (e.time ? '<em>' + esc(e.time) + '</em> ' : '');
    return '<div class="wentry' + (done ? ' done' : '') + (isMultiDay(e) ? ' multi' : '') + '" style="--c:' + c.color + ';--t:' + tint(c.color, 0.26) + '">' +
      (e.type === 'todo'
        ? '<button type="button" class="tick" data-action="toggle-done" data-id="' + e.id + '" aria-label="Erledigt abhaken">' + (done ? '✓' : '') + '</button>'
        : '') +
      '<span class="wtitle">' + prefix + esc(e.title) +
      '</span></div>';
  }

  function weekView() {
    const start = startOfWeek(state.cursor);
    const today = todayYmd();
    let cols = '';

    for (let i = 0; i < 7; i++) {
      const key = addDays(start, i);
      const d = parseYmd(key);
      const es = entriesOn(key);
      cols += '<div class="weekcol' +
        (key === today ? ' today' : '') +
        (key === state.selected ? ' selected' : '') +
        '" role="button" tabindex="0" data-action="select-day" data-date="' + key + '">' +
        '<div class="whead"><span class="wday">' + WEEKDAYS[i] + '</span>' +
        '<span class="wnum">' + d.getDate() + '.' + (d.getMonth() + 1) + '.</span></div>' +
        '<div class="wlist">' + (es.length ? es.map(weekEntryHTML).join('') : '<span class="empty">frei</span>') + '</div>' +
        '</div>';
    }

    return '<div class="weekscroll"><div class="weekgrid">' + cols + '</div></div>';
  }

  function yearView() {
    const y = parseYmd(state.cursor).getFullYear();
    const today = todayYmd();
    let out = '<div class="yeargrid">';

    for (let m = 0; m < 12; m++) {
      const first = new Date(y, m, 1);
      const offset = (first.getDay() + 6) % 7;
      const n = daysInMonth(y, m);
      let cells = '';
      for (let i = 0; i < offset; i++) cells += '<span class="ycell pad"></span>';
      for (let dd = 1; dd <= n; dd++) {
        const key = y + '-' + pad(m + 1) + '-' + pad(dd);
        const has = entriesOn(key).length > 0;
        cells += '<button type="button" class="ycell' +
          (key === today ? ' today' : '') +
          (has ? ' has' : '') +
          (key === state.selected ? ' selected' : '') +
          '" data-action="pick-day" data-date="' + key + '" title="' + dd + '. ' + MONTHS[m] + '">' + dd + '</button>';
      }
      out += '<div class="ymonth">' +
        '<button type="button" class="ymtitle" data-action="goto-month" data-date="' + y + '-' + pad(m + 1) + '-01">' + MONTHS[m] + '</button>' +
        '<div class="yweekdays">' + ['M', 'D', 'M', 'D', 'F', 'S', 'S'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
        '<div class="ygrid">' + cells + '</div>' +
        '</div>';
    }

    out += '</div>';
    return out;
  }

  function catCard() {
    const name = esc(catName());
    return '<section class="card catcard" aria-label="' + name + ', deine Katze">' +
      '<div class="catstage"><canvas id="cat-canvas" width="' + CANVAS_W + '" height="' + CANVAS_H + '" aria-label="Pixel-Art-Katze ' + name + '"></canvas></div>' +
      '<div class="catinfo">' +
        '<div class="catname"><h3 id="cat-name">' + name + '</h3><span class="tag">Getigerte Katze</span></div>' +
        '<div class="bar" role="img" aria-label="Sättigung von ' + name + '"><div id="cat-fill" class="fill"></div></div>' +
        '<p id="cat-status" class="catstatus"></p>' +
        '<p id="cat-progress" class="catprogress"></p>' +
        '<p id="coin-banner" class="coinbanner" hidden></p>' +
        '<p class="cathint">Jedes abgehakte ToDo gibt ' + name + ' Futter <span class="fish">🐟</span> und macht sie glücklich.</p>' +
      '</div>' +
      '</section>';
  }

  function spanLabel(e) {
    const parts = [];
    if (isMultiDay(e)) parts.push(shortDate(e.date) + ' – ' + shortDate(e.endDate));
    if (e.allDay) parts.push('ganztägig');
    else if (e.time) parts.push(e.time);
    return parts.join(' · ');
  }

  function entryRowHTML(e) {
    const c = catOf(e);
    const done = e.type === 'todo' && e.done;
    const when = [];
    if (isMultiDay(e)) when.push('<span class="edate">' + esc(shortDate(e.date) + ' – ' + shortDate(e.endDate)) + '</span>');
    if (e.allDay) when.push('<span class="etime">ganztägig</span>');
    else if (e.time) when.push('<span class="etime">' + esc(e.time) + '</span>');
    return '<li class="entry' + (done ? ' done' : '') + '" style="--c:' + c.color + ';--t:' + tint(c.color, 0.24) + '">' +
      (e.type === 'todo'
        ? '<button type="button" class="tick" data-action="toggle-done" data-id="' + e.id + '" aria-label="Erledigt abhaken">' + (done ? '✓' : '') + '</button>'
        : '<span class="dot" aria-hidden="true"></span>') +
      '<div class="etext">' +
        '<div class="etitle">' + esc(e.title) + '</div>' +
        '<div class="emeta">' +
          '<span class="badge" style="--c:' + c.color + '">' + esc(c.label) + '</span>' +
          when.join('') +
        '</div>' +
      '</div>' +
      '<button type="button" class="del" data-action="delete-entry" data-id="' + e.id + '" aria-label="Eintrag löschen">×</button>' +
      '</li>';
  }

  function dayPanel() {
    const key = state.selected;
    const d = parseYmd(key);
    const es = entriesOn(key);
    const title = WEEKDAY_LONG[(d.getDay() + 6) % 7] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();

    return '<section class="card daypanel" aria-label="Tagesplan">' +
      '<h2>' + title + '</h2>' +
      '<ul class="entrylist">' + (es.length ? es.map(entryRowHTML).join('') : '<li class="empty">Noch nichts geplant. Genieß die freie Zeit!</li>') + '</ul>' +
      '<form id="entry-form" class="entryform" autocomplete="off">' +
        '<h3>Neuer Eintrag</h3>' +
        '<label class="field"><span>Titel</span><input name="title" type="text" maxlength="80" placeholder="z. B. Vorlesung Mathe" required></label>' +
        '<div class="row2">' +
          '<label class="field"><span>Datum</span><input name="date" type="date" value="' + key + '" required></label>' +
          '<label class="field"><span>Bis (optional)</span><input name="endDate" type="date"></label>' +
        '</div>' +
        '<div class="row2">' +
          '<label class="field"><span>Uhrzeit</span><input name="time" type="time"></label>' +
          '<label class="field checkfield"><span>&nbsp;</span>' +
            '<span class="checkwrap"><input name="allDay" type="checkbox"> Ganztägig</span>' +
          '</label>' +
        '</div>' +
        '<div class="row2">' +
          '<label class="field"><span>Bereich</span><select name="category">' +
            state.categories.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.label) + '</option>'; }).join('') +
          '</select></label>' +
          '<label class="field"><span>Art</span><select name="type">' +
            '<option value="todo">ToDo</option><option value="termin">Termin</option>' +
          '</select></label>' +
        '</div>' +
        '<button class="pbtn primary" type="submit">Eintragen</button>' +
      '</form>' +
      '</section>';
  }

  function categoryCard() {
    const canDelete = state.categories.length > 1;
    const rows = state.categories.map(function (c) {
      return '<li class="catrow">' +
        '<input type="color" class="catcolor" data-cat-color="' + esc(c.id) + '" value="' + esc(c.color) + '" aria-label="Farbe von ' + esc(c.label) + '" title="Farbe ändern">' +
        '<input type="text" class="catnameinput" data-cat-name="' + esc(c.id) + '" value="' + esc(c.label) + '" maxlength="24" aria-label="Name von ' + esc(c.label) + '">' +
        '<button type="button" class="del" data-action="delete-category" data-id="' + esc(c.id) + '"' + (canDelete ? '' : ' disabled') + ' aria-label="Bereich ' + esc(c.label) + ' löschen" title="' + (canDelete ? 'Bereich löschen' : 'Mindestens ein Bereich muss bleiben') + '">×</button>' +
        '</li>';
    }).join('');

    return '<section class="card catmanager" aria-label="Bereiche bearbeiten">' +
      '<h2>Bereiche</h2>' +
      '<ul class="catlist">' + rows + '</ul>' +
      '<p class="catpad">Name ändern, Farbe wählen oder mit × löschen.</p>' +
      '<form id="cat-form" class="catadd" autocomplete="off">' +
        '<input type="text" name="label" maxlength="24" placeholder="Neuer Bereich" aria-label="Name des neuen Bereichs" required>' +
        '<input type="color" name="color" value="#e09145" aria-label="Farbe des neuen Bereichs" title="Farbe">' +
        '<button type="submit" class="pbtn small" aria-label="Bereich hinzufügen" title="Bereich hinzufügen">+</button>' +
      '</form>' +
      '</section>';
  }

  function placeLabel(p) {
    return p.name + (p.admin ? ', ' + p.admin : '') + (p.country ? ', ' + p.country : '');
  }

  function customizeDialog() {
    const c = state.cat;

    const furBtns = FUR_PRESETS.map(function (p) {
      const on = c.fur === p.id;
      return '<button type="button" class="swatch' + (on ? ' active' : '') + '" data-action="set-fur" data-id="' + p.id + '" style="--sw:' + p.base + '" aria-pressed="' + on + '"><span class="swatchdot"></span>' + p.label + '</button>';
    }).join('');

    const eyeBtns = EYE_PRESETS.map(function (p) {
      const on = c.eyes === p.id;
      return '<button type="button" class="swatch' + (on ? ' active' : '') + '" data-action="set-eyes" data-id="' + p.id + '" style="--sw:' + p.color + '" aria-pressed="' + on + '"><span class="swatchdot"></span>' + p.label + '</button>';
    }).join('');

    const bgBtns = BG_PRESETS.map(function (p) {
      const on = state.bg.toLowerCase() === p.color.toLowerCase();
      return '<button type="button" class="swatch' + (on ? ' active' : '') + '" data-action="set-bg" data-id="' + p.id + '" style="--sw:' + p.color + '" aria-pressed="' + on + '"><span class="swatchdot"></span>' + p.label + '</button>';
    }).join('');

    const accRows = ACCESSORIES.map(function (a) {
      const owned = c.unlocked.indexOf(a.id) >= 0;
      const on = c.equipped[a.slot] === a.id;
      let btn;
      if (!owned) {
        btn = '<button type="button" class="pbtn accbtn" data-action="buy-acc" data-id="' + a.id + '"' + (c.coins < a.cost ? ' disabled title="Zu wenig Münzen"' : '') + '>Freischalten · ' + a.cost + ' 🪙</button>';
      } else if (on) {
        btn = '<button type="button" class="pbtn accbtn active" data-action="toggle-acc" data-id="' + a.id + '">Ablegen</button>';
      } else {
        btn = '<button type="button" class="pbtn accbtn" data-action="toggle-acc" data-id="' + a.id + '">Anziehen</button>';
      }
      return '<li class="accrow' + (owned ? ' owned' : '') + (on ? ' on' : '') + '">' +
        '<div class="accinfo"><b>' + a.label + '</b><span class="accslot">' + SLOT_LABELS[a.slot] + (owned ? ' · freigeschaltet' : '') + '</span></div>' +
        btn +
        '</li>';
    }).join('');

    return '<div class="modal-backdrop" data-action="close-customize">' +
      '<div class="modal card" role="dialog" aria-modal="true" aria-label="Anpassen">' +
        '<div class="modal-head">' +
          '<h2>Anpassen</h2>' +
          '<button type="button" class="pbtn sq" data-action="close-customize" aria-label="Schließen">×</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<section class="custom-sec">' +
            '<h3>Katze</h3>' +
            '<label class="field"><span>Name</span><input type="text" id="cat-name-input" data-cat-field="name" value="' + esc(catName()) + '" maxlength="16"></label>' +
            '<p class="sec-label">Fellfarbe</p>' +
            '<div class="swatches">' + furBtns + '</div>' +
            '<p class="sec-label">Augenfarbe</p>' +
            '<div class="swatches">' + eyeBtns + '</div>' +
          '</section>' +
          '<section class="custom-sec">' +
            '<h3>Zubehör <span class="coinbalance">' + c.coins + ' 🪙</span></h3>' +
            '<p class="catpad">Entspannt: Jede Woche mit ' + STREAK_DAYS + ' Füttertagen bringt 1 Münze. Diese Woche: ' + Math.min(STREAK_DAYS, weekFeedCount()) + ' von ' + STREAK_DAYS + ' Tagen.</p>' +
            '<ul class="acclist">' + accRows + '</ul>' +
          '</section>' +
          '<section class="custom-sec">' +
            '<h3>Ort &amp; Wetter</h3>' +
            '<p class="catpad">Für die Wetteranzeige fragt die App Open-Meteo nach dem Wetter für diesen Ort. Es werden keine Daten gespeichert.</p>' +
            '<div class="placesearch">' +
              '<input type="text" id="place-input" maxlength="60" placeholder="Stadt, z. B. Berlin" aria-label="Ort suchen" value="' + esc(state.place ? state.place.name : '') + '">' +
              '<button type="button" class="pbtn" data-action="search-place">Suchen</button>' +
            '</div>' +
            '<div id="place-results" class="placeresults"></div>' +
            '<p class="placecurrent">' + (state.place ? 'Gewählt: ' + esc(placeLabel(state.place)) : 'Noch kein Ort gewählt.') + '</p>' +
            (state.place ? '<button type="button" class="pbtn" data-action="remove-place">Ort entfernen</button>' : '') +
            '<label class="check wxcheck"><input type="checkbox" data-wx-bg' + (state.wxBg ? ' checked' : '') + '> Wetter als Hintergrund</label>' +
          '</section>' +
          '<section class="custom-sec">' +
            '<h3>Planer</h3>' +
            '<p class="sec-label">Hintergrundfarbe</p>' +
            '<div class="swatches">' + bgBtns + '</div>' +
            '<label class="field colorfield"><span>Eigene Farbe</span><input type="color" id="bg-color-input" data-bg-color value="' + (isHex(state.bg) ? state.bg : '#f3e3c3') + '"></label>' +
          '</section>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ============================================================
     Updates (nur in der Desktop-App)
     ============================================================ */
  const hasUpdateBridge = !!(window.jahresplaner && typeof window.jahresplaner.checkUpdate === 'function');
  const updateInfo = { status: 'idle', current: '', latest: '', url: '' };

  function updateCard() {
    if (!hasUpdateBridge) return '';
    return '<section class="card updatecard" aria-label="Updates">' +
      '<h2>Updates</h2>' +
      '<div id="update-slot"></div>' +
      '</section>';
  }

  function syncUpdateCard() {
    const slot = document.getElementById('update-slot');
    if (!slot) return;
    const v = updateInfo.current ? 'Version ' + esc(updateInfo.current) : '';
    let html = '';
    if (updateInfo.status === 'checking') {
      html = '<p class="updatetext">' + (v || 'Version') + ' · Prüfe auf Updates …</p>';
    } else if (updateInfo.status === 'available') {
      html = '<p class="updatetext strong">Neue Version ' + esc(updateInfo.latest) + ' ist da!</p>' +
        '<button type="button" class="pbtn primary" data-action="download-update">Herunterladen</button>' +
        '<p class="updatetext small">Danach die neue App öffnen und in den Programme-Ordner ziehen.</p>';
    } else if (updateInfo.status === 'none') {
      html = '<p class="updatetext">' + v + ' · Alles aktuell.</p>' +
        '<button type="button" class="pbtn" data-action="check-update">Erneut prüfen</button>';
    } else if (updateInfo.status === 'error') {
      html = '<p class="updatetext">' + v + ' · Update-Prüfung gerade nicht möglich.</p>' +
        '<button type="button" class="pbtn" data-action="check-update">Erneut prüfen</button>';
    } else {
      html = '<p class="updatetext">' + v + '</p>' +
        '<button type="button" class="pbtn" data-action="check-update">Nach Updates suchen</button>';
    }
    slot.innerHTML = html;
  }

  function checkForUpdate() {
    if (!hasUpdateBridge) return;
    updateInfo.status = 'checking';
    syncUpdateCard();
    window.jahresplaner.checkUpdate().then(function (res) {
      if (res && res.current) updateInfo.current = res.current;
      if (res && res.ok) {
        updateInfo.status = res.available ? 'available' : 'none';
        updateInfo.latest = res.latest || '';
        updateInfo.url = res.url || '';
      } else {
        updateInfo.status = 'error';
      }
      syncUpdateCard();
    }).catch(function () {
      updateInfo.status = 'error';
      syncUpdateCard();
    });
  }

  function initUpdateCheck() {
    if (!hasUpdateBridge) return;
    syncUpdateCard();
    setTimeout(checkForUpdate, 1500);
  }

  /* ============================================================
     Uhrzeit und Wetter
     Wetter nur in der Desktop-App: main.js fragt Open-Meteo.
     ============================================================ */
  const WX_LABELS = {
    clear: 'Klar', partly: 'Leicht bewölkt', cloud: 'Bewölkt', fog: 'Nebel',
    rain: 'Regen', snow: 'Schnee', storm: 'Gewitter'
  };

  const WX_PALETTE = { y: '#f0c04a', w: '#ffffff', g: '#c9d4de', b: '#5fa8d3', m: '#f5e6a8' };

  const WX_SUN = [
    '......yy......',
    '..y...yy...y..',
    '...yy.yyyy.yy.',
    '....yyyyyyyy..',
    '...yyyyyyyyyy.',
    '.yyyyyyyyyyyy.',
    '.yyyyyyyyyyyy.',
    '..yyyyyyyyyy..',
    '...yyyyyyyy...',
    '....yyyyyy....',
    '...yy.yyyy.yy.',
    '..y...yy...y..',
    '......yy......',
    '..............'
  ];

  const WX_MOON = [
    '.....mmmm.....',
    '...mmmmm......',
    '..mmm.mm......',
    '..mmm.........',
    '.mmm..........',
    '.mmm..........',
    '.mmm..........',
    '..mmm.........',
    '..mmm..mm.....',
    '...mmm.mmm....',
    '....mmmmmm....',
    '.....mmmm.....',
    '..............',
    '..............'
  ];

  const WX_CLOUD = [
    '..............',
    '..............',
    '.....wwww.....',
    '...wwwwwwww...',
    '..wwwwwwwwww..',
    '.wwwwwwwwwwww.',
    'wwwwwwwwwwwwww',
    'wwwwwwwwwwwwww',
    '.gggggggggggg.',
    '..gggggggggg..',
    '..............',
    '..............',
    '..............',
    '..............'
  ];

  const WX_FOG = [
    '..............',
    '..............',
    '..gggggggggg..',
    '..gggggggggg..',
    '..............',
    '....gggggggg..',
    '....gggggggg..',
    '..............',
    '..gggggggggg..',
    '..gggggggggg..',
    '..............',
    '....gggggggg..',
    '....gggggggg..',
    '..............'
  ];

  const WX_RAIN = [
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '...b..b..b..b.',
    '.....b..b..b..',
    '...b..b..b..b.',
    '.....b..b..b..',
    '...b..b..b..b.',
    '..............'
  ];

  const WX_SNOW = [
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '...w..w..w..w.',
    '..............',
    '.....w..w..w..',
    '..............',
    '...w..w..w..w.',
    '..............'
  ];

  const WX_BOLT = [
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
    '.......yy.....',
    '......yy......',
    '.....yy.......',
    '....yyyyy.....',
    '......yy......',
    '.....yy.......'
  ];

  const weatherInfo = { status: 'idle' };
  const WX_TTL_MS = 20 * 60 * 1000;
  let placeResults = [];
  let placeSearchState = 'idle'; // idle | loading | done | none | error

  function hasWeatherBridge() {
    return !!(window.jahresplaner &&
      typeof window.jahresplaner.getWeather === 'function' &&
      typeof window.jahresplaner.searchPlace === 'function');
  }

  // Browser-Vorschau: Dort gibt es die Desktop-Brücke nicht, also fragt die Seite Open-Meteo direkt.
  function browserWeatherApi() {
    const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
    const FORECAST = 'https://api.open-meteo.com/v1/forecast';
    return {
      searchPlace: function (query) {
        const q = String(query || '').trim().slice(0, 60);
        if (!q) return Promise.resolve({ ok: true, results: [] });
        return fetch(GEO + '?name=' + encodeURIComponent(q) + '&count=6&language=de&format=json')
          .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
          .then(function (data) {
            const results = (Array.isArray(data.results) ? data.results : []).filter(function (r) {
              return r && typeof r.name === 'string' && typeof r.latitude === 'number' && typeof r.longitude === 'number';
            }).slice(0, 6).map(function (r) {
              return {
                name: r.name,
                admin: typeof r.admin1 === 'string' ? r.admin1 : '',
                country: typeof r.country === 'string' ? r.country : '',
                latitude: r.latitude,
                longitude: r.longitude
              };
            });
            return { ok: true, results: results };
          })
          .catch(function () { return { ok: false, results: [] }; });
      },
      getWeather: function (lat, lon) {
        const la = Number(lat);
        const lo = Number(lon);
        if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return Promise.resolve({ ok: false });
        return fetch(FORECAST + '?latitude=' + la.toFixed(4) + '&longitude=' + lo.toFixed(4) +
          '&current=temperature_2m,weather_code,is_day&timezone=auto')
          .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
          .then(function (data) {
            const cur = data && data.current;
            if (!cur || typeof cur.temperature_2m !== 'number' || typeof cur.weather_code !== 'number') return { ok: false };
            return { ok: true, temp: cur.temperature_2m, code: cur.weather_code, isDay: cur.is_day === 1 ? 1 : 0 };
          })
          .catch(function () { return { ok: false }; });
      }
    };
  }

  function weatherApi() {
    return hasWeatherBridge() ? window.jahresplaner : browserWeatherApi();
  }

  function wxKind(code) {
    const c = Number(code);
    if (c <= 1) return 'clear';
    if (c === 2) return 'partly';
    if (c === 3) return 'cloud';
    if (c === 45 || c === 48) return 'fog';
    if (c >= 51 && c <= 57) return 'rain';
    if (c >= 61 && c <= 67) return 'rain';
    if (c >= 71 && c <= 77) return 'snow';
    if (c >= 80 && c <= 82) return 'rain';
    if (c === 85 || c === 86) return 'snow';
    if (c >= 95) return 'storm';
    return 'cloud';
  }

  function wxLabel(code) {
    if (code >= 51 && code <= 57) return 'Nieselregen';
    if (code === 80 || code === 81 || code === 82) return 'Regenschauer';
    if (code === 85 || code === 86) return 'Schneeschauer';
    return WX_LABELS[wxKind(code)] || 'Wetter';
  }

  function drawWxIcon() {
    const canvas = document.getElementById('wx-icon');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const wx = state.wx;
    if (!wx) return;
    const kind = wxKind(wx.code);
    const night = wx.isDay !== 1;
    const S = 4;
    const G = 14;

    function layer(rows, ox, oy) {
      for (let y = 0; y < rows.length; y++) {
        const row = rows[y];
        for (let x = 0; x < row.length; x++) {
          const ch = row[x];
          if (ch === '.') continue;
          const px = x + ox;
          const py = y + oy;
          if (px < 0 || px >= G || py < 0 || py >= G) continue;
          ctx.fillStyle = WX_PALETTE[ch] || '#000';
          ctx.fillRect(px * S, py * S, S, S);
        }
      }
    }

    if (kind === 'clear') { layer(night ? WX_MOON : WX_SUN, 0, 0); return; }
    if (kind === 'partly') {
      layer(night ? WX_MOON : WX_SUN, night ? 0 : -1, -3);
      layer(WX_CLOUD, 0, 1);
      return;
    }
    if (kind === 'cloud') { layer(WX_CLOUD, 0, 0); return; }
    if (kind === 'fog') { layer(WX_FOG, 0, 0); return; }
    if (kind === 'rain') { layer(WX_CLOUD, 0, -2); layer(WX_RAIN, 0, 0); return; }
    if (kind === 'snow') { layer(WX_CLOUD, 0, -2); layer(WX_SNOW, 0, 0); return; }
    if (kind === 'storm') { layer(WX_CLOUD, 0, -2); layer(WX_BOLT, 0, 0); return; }
    layer(WX_CLOUD, 0, 0);
  }

  function weatherCard() {
    return '<section class="card wxcard" id="wx-card" aria-label="Wetter">' +
      '<canvas id="wx-icon" width="56" height="56" aria-hidden="true" hidden></canvas>' +
      '<div class="wxinfo">' +
        '<p class="wxtemp" id="wx-temp" hidden></p>' +
        '<p class="wxlabel" id="wx-label" hidden></p>' +
        '<p class="wxplace" id="wx-place" hidden></p>' +
        '<p class="wxhint" id="wx-hint">Ort in „Anpassen“ wählen, dann erscheint hier das Wetter.</p>' +
      '</div>' +
      '</section>';
  }

  function updateWxUI() {
    const temp = document.getElementById('wx-temp');
    const label = document.getElementById('wx-label');
    const placeEl = document.getElementById('wx-place');
    const icon = document.getElementById('wx-icon');
    const hint = document.getElementById('wx-hint');
    if (!temp || !label || !placeEl || !icon || !hint) return;
    const wx = state.wx;

    if (!state.place) {
      icon.hidden = true;
      temp.hidden = true;
      label.hidden = true;
      placeEl.hidden = true;
      hint.hidden = false;
      hint.textContent = 'Ort in „Anpassen“ wählen, dann erscheint hier das Wetter.';
      return;
    }

    placeEl.hidden = false;
    placeEl.textContent = state.place.name + (state.place.admin ? ', ' + state.place.admin : '');

    if (weatherInfo.status === 'loading' && !wx) {
      icon.hidden = true;
      temp.hidden = true;
      label.hidden = false;
      label.textContent = 'Wetter wird geladen …';
      hint.hidden = true;
      return;
    }
    if (weatherInfo.status === 'error' && !wx) {
      icon.hidden = true;
      temp.hidden = true;
      label.hidden = false;
      label.textContent = 'Wetter gerade nicht möglich.';
      hint.hidden = true;
      return;
    }
    if (!wx) {
      icon.hidden = true;
      temp.hidden = true;
      label.hidden = false;
      label.textContent = 'Wetter wird geladen …';
      hint.hidden = true;
      return;
    }

    icon.hidden = false;
    temp.hidden = false;
    label.hidden = false;
    hint.hidden = true;
    temp.textContent = Math.round(wx.temp) + ' °C';
    label.textContent = wxLabel(wx.code) + (weatherInfo.status === 'error' ? ' · gerade offline' : '');
    drawWxIcon();
  }

  // Hintergrund nach Wetter und Tageszeit färben.
  function applyWxTheme() {
    const body = document.body;
    const wx = state.wx;
    if (state.wxBg && state.place && wx) {
      body.dataset.wx = wxKind(wx.code);
      body.dataset.daynight = wx.isDay === 1 ? 'day' : 'night';
    } else {
      delete body.dataset.wx;
      delete body.dataset.daynight;
    }
  }

  function wxFresh() {
    const w = state.wx;
    const p = state.place;
    return !!(w && p && w.latitude === p.latitude && w.longitude === p.longitude &&
      Date.now() - w.at < WX_TTL_MS);
  }

  function fetchWeather(force) {
    if (!state.place) {
      weatherInfo.status = 'idle';
      updateWxUI();
      applyWxTheme();
      return;
    }
    if (!force && wxFresh()) {
      weatherInfo.status = 'ok';
      updateWxUI();
      applyWxTheme();
      return;
    }
    const p = state.place;
    weatherInfo.status = 'loading';
    updateWxUI();
    weatherApi().getWeather(p.latitude, p.longitude).then(function (res) {
      // Ort kann sich während der Anfrage geändert haben.
      if (!state.place || state.place.latitude !== p.latitude || state.place.longitude !== p.longitude) return;
      if (res && res.ok) {
        state.wx = {
          temp: res.temp,
          code: res.code,
          isDay: res.isDay === 1 ? 1 : 0,
          at: Date.now(),
          latitude: p.latitude,
          longitude: p.longitude
        };
        weatherInfo.status = 'ok';
        save();
      } else {
        weatherInfo.status = 'error';
      }
      updateWxUI();
      applyWxTheme();
    }).catch(function () {
      weatherInfo.status = 'error';
      updateWxUI();
      applyWxTheme();
    });
  }

  function renderPlaceResults() {
    const box = document.getElementById('place-results');
    if (!box) return;
    if (placeSearchState === 'loading') {
      box.innerHTML = '<p class="catpad">Suche …</p>';
      return;
    }
    if (placeSearchState === 'error') {
      box.innerHTML = '<p class="catpad">Suche gerade nicht möglich. Dafür braucht die App Internet.</p>';
      return;
    }
    if (placeSearchState === 'none') {
      box.innerHTML = '<p class="catpad">Kein Ort gefunden. Andere Schreibweise probieren.</p>';
      return;
    }
    if (!placeResults.length) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = '<ul class="placeresultlist">' + placeResults.map(function (p, i) {
      return '<li><button type="button" class="pbtn placeresult" data-action="pick-place" data-idx="' + i + '">' + esc(placeLabel(p)) + '</button></li>';
    }).join('') + '</ul>';
  }

  function searchPlace() {
    const input = document.getElementById('place-input');
    if (!input) return;
    const q = input.value.trim();
    if (!q) {
      input.focus();
      return;
    }
    placeSearchState = 'loading';
    renderPlaceResults();
    weatherApi().searchPlace(q).then(function (res) {
      if (res && res.ok && Array.isArray(res.results) && res.results.length) {
        placeResults = res.results;
        placeSearchState = 'done';
      } else if (res && res.ok) {
        placeResults = [];
        placeSearchState = 'none';
      } else {
        placeSearchState = 'error';
      }
      renderPlaceResults();
    }).catch(function () {
      placeSearchState = 'error';
      renderPlaceResults();
    });
  }

  function pickPlace(idx) {
    const place = validPlace(placeResults[idx]);
    if (!place) return;
    state.place = place;
    state.wx = null;
    weatherInfo.status = 'idle';
    placeResults = [];
    placeSearchState = 'idle';
    save();
    render();
    fetchWeather(true);
  }

  function removePlace() {
    state.place = null;
    state.wx = null;
    weatherInfo.status = 'idle';
    placeResults = [];
    placeSearchState = 'idle';
    save();
    render();
    applyWxTheme();
  }

  function initWeather() {
    if (state.place && state.wx) weatherInfo.status = 'ok';
    else if (state.place) weatherInfo.status = 'loading';
    updateWxUI();
    applyWxTheme();
    if (state.place) fetchWeather(false);
    setInterval(function () {
      if (state.place) fetchWeather(false);
    }, WX_TTL_MS);
  }

  let lastClock = '';
  function updateClock() {
    const timeEl = document.getElementById('clock-time');
    const dateEl = document.getElementById('clock-date');
    if (!timeEl || !dateEl) return;
    const now = new Date();
    const time = pad(now.getHours()) + ':' + pad(now.getMinutes());
    const date = WEEKDAYS[(now.getDay() + 6) % 7] + ', ' + now.getDate() + '. ' + MONTHS[now.getMonth()];
    const key = time + '|' + date;
    if (key === lastClock) return;
    lastClock = key;
    timeEl.textContent = time;
    dateEl.textContent = date;
  }

  function render() {
    document.documentElement.style.setProperty('--bg', state.bg);
    applyWxTheme();
    const label = headerLabel();
    app.innerHTML =
      '<header class="topbar">' +
        '<div class="brand"><h1>Jahresplaner</h1><p class="period" id="period-label">' + esc(label) + '</p></div>' +
        '<div class="controls">' +
          '<div class="clock" aria-label="Uhrzeit und Datum"><span id="clock-time">--:--</span><span id="clock-date"></span></div>' +
          '<div class="viewswitch" role="group" aria-label="Ansicht">' +
            ['week', 'month', 'year'].map(function (v) {
              const name = v === 'week' ? 'Woche' : v === 'month' ? 'Monat' : 'Jahr';
              return '<button type="button" class="pbtn' + (state.view === v ? ' active' : '') + '" data-action="view" data-view="' + v + '" aria-pressed="' + (state.view === v) + '">' + name + '</button>';
            }).join('') +
          '</div>' +
          '<div class="nav">' +
            '<button type="button" class="pbtn sq" data-action="prev" aria-label="Zurück">‹</button>' +
            '<button type="button" class="pbtn" data-action="today">Heute</button>' +
            '<button type="button" class="pbtn sq" data-action="next" aria-label="Weiter">›</button>' +
          '</div>' +
          '<button type="button" class="pbtn" data-action="open-customize">Anpassen</button>' +
        '</div>' +
      '</header>' +
      '<main class="layout">' +
        '<section class="card calendar" aria-label="Kalender">' +
          (state.view === 'month' ? monthView() : state.view === 'week' ? weekView() : yearView()) +
        '</section>' +
        '<aside class="sidebar">' + catCard() + weatherCard() + dayPanel() + categoryCard() + updateCard() + '</aside>' +
      '</main>' +
      (state.showCustomize ? customizeDialog() : '');

    updateCatUI();
    syncUpdateCard();
    updateWxUI();
    lastClock = '';
    updateClock();
  }

  /* ============================================================
     Aktionen
     ============================================================ */
  function setView(v) {
    if (v === state.view) return;
    state.view = v;
    if (v === 'week') state.cursor = startOfWeek(state.selected);
    else if (v === 'month' || v === 'year') state.cursor = state.selected;
    save();
    render();
  }

  function move(dir) {
    if (state.view === 'month') {
      const d = parseYmd(state.cursor);
      d.setDate(1);
      d.setMonth(d.getMonth() + dir);
      state.cursor = ymd(d);
    } else if (state.view === 'week') {
      state.cursor = addDays(state.cursor, 7 * dir);
    } else {
      const d = parseYmd(state.cursor);
      d.setFullYear(d.getFullYear() + dir);
      state.cursor = ymd(d);
    }
    save();
    render();
  }

  function toggleDone(id) {
    const e = state.entries.find(function (x) { return x.id === id; });
    if (!e || e.type !== 'todo') return;
    e.done = !e.done;
    if (e.done) feedCat();
    save();
    render();
  }

  function deleteEntry(id) {
    state.entries = state.entries.filter(function (x) { return x.id !== id; });
    save();
    render();
  }

  function deleteCategory(id) {
    if (state.categories.length <= 1) return;
    if (!findCat(id)) return;
    state.categories = state.categories.filter(function (c) { return c.id !== id; });
    const fallback = state.categories[0].id;
    state.entries.forEach(function (e) {
      if (e.category === id) e.category = fallback;
    });
    save();
    render();
  }

  function accById(id) {
    return ACCESSORIES.find(function (a) { return a.id === id; }) || null;
  }

  function buyAccessory(id) {
    const a = accById(id);
    const c = state.cat;
    if (!a || c.unlocked.indexOf(id) >= 0 || c.coins < a.cost) return;
    c.coins -= a.cost;
    c.unlocked.push(id);
    c.equipped[a.slot] = id;
    save();
    render();
  }

  function toggleAccessory(id) {
    const a = accById(id);
    const c = state.cat;
    if (!a || c.unlocked.indexOf(id) < 0) return;
    c.equipped[a.slot] = c.equipped[a.slot] === id ? null : id;
    save();
    render();
  }

  app.addEventListener('click', function (ev) {
    const el = ev.target.closest('[data-action]');
    if (!el || !app.contains(el)) return;
    const a = el.dataset.action;

    if (a === 'view') {
      setView(el.dataset.view);
    } else if (a === 'prev') {
      move(-1);
    } else if (a === 'next') {
      move(1);
    } else if (a === 'today') {
      state.selected = todayYmd();
      state.cursor = state.selected;
      save();
      render();
    } else if (a === 'select-day') {
      state.selected = el.dataset.date;
      save();
      render();
    } else if (a === 'pick-day') {
      state.selected = el.dataset.date;
      state.cursor = el.dataset.date;
      state.view = 'month';
      save();
      render();
    } else if (a === 'goto-month') {
      state.view = 'month';
      state.cursor = el.dataset.date;
      save();
      render();
    } else if (a === 'toggle-done') {
      ev.stopPropagation();
      toggleDone(el.dataset.id);
    } else if (a === 'delete-entry') {
      ev.stopPropagation();
      deleteEntry(el.dataset.id);
    } else if (a === 'delete-category') {
      ev.stopPropagation();
      deleteCategory(el.dataset.id);
    } else if (a === 'open-customize') {
      state.showCustomize = true;
      render();
    } else if (a === 'close-customize') {
      if (el.classList.contains('modal-backdrop') && ev.target !== el) return;
      state.showCustomize = false;
      render();
    } else if (a === 'set-fur') {
      if (FUR_PRESETS.some(function (p) { return p.id === el.dataset.id; })) {
        state.cat.fur = el.dataset.id;
        save();
        render();
      }
    } else if (a === 'set-eyes') {
      if (EYE_PRESETS.some(function (p) { return p.id === el.dataset.id; })) {
        state.cat.eyes = el.dataset.id;
        save();
        render();
      }
    } else if (a === 'set-bg') {
      const p = BG_PRESETS.find(function (x) { return x.id === el.dataset.id; });
      if (p) {
        state.bg = p.color;
        save();
        render();
      }
    } else if (a === 'buy-acc') {
      buyAccessory(el.dataset.id);
    } else if (a === 'toggle-acc') {
      toggleAccessory(el.dataset.id);
    } else if (a === 'check-update') {
      checkForUpdate();
    } else if (a === 'download-update') {
      if (updateInfo.url) window.jahresplaner.openDownload(updateInfo.url);
    } else if (a === 'search-place') {
      searchPlace();
    } else if (a === 'pick-place') {
      pickPlace(Number(el.dataset.idx));
    } else if (a === 'remove-place') {
      removePlace();
    }
  });

  app.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const el = ev.target.closest('[data-action]');
    if (!el) return;
    const tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'A') return;
    ev.preventDefault();
    el.click();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && state.showCustomize) {
      state.showCustomize = false;
      render();
    }
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'place-input') {
      ev.preventDefault();
      searchPlace();
    }
  });

  app.addEventListener('change', function (ev) {
    const colorEl = ev.target.closest('[data-cat-color]');
    if (colorEl) {
      const c = findCat(colorEl.dataset.catColor);
      if (c && isHex(colorEl.value)) {
        c.color = colorEl.value.toLowerCase();
        save();
        render();
      }
      return;
    }
    const nameEl = ev.target.closest('[data-cat-name]');
    if (nameEl) {
      const c = findCat(nameEl.dataset.catName);
      if (!c) return;
      const v = nameEl.value.trim().slice(0, 24);
      if (v) {
        c.label = v;
        save();
        render();
      } else {
        nameEl.value = c.label;
      }
      return;
    }
    const catNameEl = ev.target.closest('[data-cat-field="name"]');
    if (catNameEl) {
      const v = catNameEl.value.trim().slice(0, 16);
      if (v) {
        state.cat.name = v;
        save();
        render();
      } else {
        catNameEl.value = catName();
      }
      return;
    }
    const allDayEl = ev.target.closest('#entry-form [name="allDay"]');
    if (allDayEl) {
      const f = ev.target.closest('#entry-form');
      const timeEl = f && f.elements.time;
      if (timeEl) {
        timeEl.disabled = allDayEl.checked;
        if (allDayEl.checked) timeEl.value = '';
      }
      return;
    }
    const dateEl = ev.target.closest('#entry-form [name="date"]');
    if (dateEl) {
      const f = ev.target.closest('#entry-form');
      const endEl = f && f.elements.endDate;
      if (endEl) {
        endEl.min = dateEl.value;
        if (endEl.value && endEl.value < dateEl.value) endEl.value = dateEl.value;
      }
      return;
    }
    const wxBgEl = ev.target.closest('[data-wx-bg]');
    if (wxBgEl) {
      state.wxBg = !!wxBgEl.checked;
      save();
      applyWxTheme();
      return;
    }
    const bgEl = ev.target.closest('[data-bg-color]');
    if (bgEl) {
      if (isHex(bgEl.value)) {
        state.bg = bgEl.value.toLowerCase();
        save();
        render();
      }
      return;
    }
  });

  app.addEventListener('submit', function (ev) {
    const f = ev.target;
    if (!f) return;

    if (f.id === 'cat-form') {
      ev.preventDefault();
      const cfd = new FormData(f);
      const label = String(cfd.get('label') || '').trim().slice(0, 24);
      const color = String(cfd.get('color') || '');
      if (!label) return;
      state.categories.push({
        id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        label: label,
        color: isHex(color) ? color.toLowerCase() : '#e09145'
      });
      save();
      render();
      const newInput = document.querySelector('#entry-form select[name="category"]');
      if (newInput) newInput.focus();
      return;
    }

    if (f.id !== 'entry-form') return;
    ev.preventDefault();

    const fd = new FormData(f);
    const title = String(fd.get('title') || '').trim();
    const date = String(fd.get('date') || '');
    if (!title || !isYmd(date)) return;

    const type = fd.get('type') === 'termin' ? 'termin' : 'todo';
    const chosen = findCat(fd.get('category'));
    const catKey = (chosen || state.categories[0]).id;
    const allDay = fd.get('allDay') === 'on';
    const endRaw = String(fd.get('endDate') || '');
    const endDate = (isYmd(endRaw) && endRaw >= date) ? endRaw : date;

    state.entries.push(normEntry({
      id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      date: date,
      endDate: endDate,
      allDay: allDay,
      title: title.slice(0, 80),
      time: allDay ? '' : String(fd.get('time') || '').slice(0, 5),
      category: catKey,
      type: type,
      done: false
    }));

    state.selected = date;
    if (state.view === 'week') state.cursor = startOfWeek(date);
    else if (state.view === 'month') state.cursor = date;
    else { state.view = 'month'; state.cursor = date; }

    save();
    render();

    const input = document.querySelector('#entry-form input[name="title"]');
    if (input) input.focus();
  });

  /* ============================================================
     Start
     ============================================================ */
  render();
  tick();
  setInterval(tick, 120);
  initUpdateCheck();
  initWeather();
})();

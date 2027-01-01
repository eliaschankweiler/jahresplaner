'use strict';

const { app, BrowserWindow, Menu, nativeImage, ipcMain, shell, net } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');

const RELEASES_API = 'https://api.github.com/repos/eliaschankweiler/jahresplaner/releases/latest';
const REPO_URL = 'https://github.com/eliaschankweiler/jahresplaner/';

// Testmodus: startet ohne Fenster und schreibt das Ergebnis auf die Konsole.
const SMOKE = process.env.JP_SMOKE === '1';
if (SMOKE) {
  const smokeDir = path.join(os.tmpdir(), 'jahresplaner-smoke');
  try { fs.rmSync(smokeDir, { recursive: true, force: true }); } catch (err) { /* egal */ }
  app.setPath('userData', smokeDir);
}

function createWindow(hidden) {
  const iconPath = path.join(__dirname, 'build', 'icon.png');
  const win = new BrowserWindow({
    width: 1240,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    show: !hidden,
    backgroundColor: '#f3e3c3',
    title: 'Jahresplaner',
    icon: fs.existsSync(iconPath) ? nativeImage.createFromPath(iconPath) : undefined,
    autoHideMenuBar: process.platform !== 'darwin',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  win.loadFile(path.join(__dirname, 'index.html'));

  // Die App braucht kein Netz: neue Fenster und fremde Adressen blockieren.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (ev, url) => {
    if (url !== win.webContents.getURL()) ev.preventDefault();
  });

  return win;
}

function compareVersions(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
  const pb = String(b).replace(/^v/i, '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function pickDownloadUrl(release, arch) {
  const dmgs = (release.assets || []).filter(function (a) {
    return a && typeof a.name === 'string' && /\.dmg$/i.test(a.name) && a.browser_download_url;
  });
  let asset = null;
  if (arch === 'arm64') {
    asset = dmgs.find(function (a) { return /arm64/i.test(a.name); }) || dmgs[0] || null;
  } else {
    asset = dmgs.find(function (a) { return !/arm64/i.test(a.name); }) || dmgs[0] || null;
  }
  return asset ? asset.browser_download_url : (release.html_url || REPO_URL + 'releases/latest');
}

async function checkForUpdate() {
  const current = app.getVersion();
  try {
    const res = await net.fetch(RELEASES_API, {
      headers: {
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'Jahresplaner'
      },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return { ok: false, current: current };
    const release = await res.json();
    const latest = String(release.tag_name || '').replace(/^v/i, '');
    if (!latest) return { ok: false, current: current };
    return {
      ok: true,
      current: current,
      latest: latest,
      available: compareVersions(latest, current) > 0,
      url: pickDownloadUrl(release, process.arch)
    };
  } catch (err) {
    return { ok: false, current: current };
  }
}

function registerUpdateHandlers() {
  ipcMain.handle('update:check', function () {
    return checkForUpdate();
  });
  ipcMain.handle('update:open', function (ev, url) {
    if (typeof url === 'string' && url.indexOf(REPO_URL) === 0) {
      shell.openExternal(url);
      return true;
    }
    return false;
  });
}

/* ---------- Wetter (Open-Meteo, kostenlos, ohne Konto) ---------- */
const GEOCODE_API = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_API = 'https://api.open-meteo.com/v1/forecast';

async function searchPlace(query) {
  const q = String(query || '').trim().slice(0, 60);
  if (!q) return { ok: true, results: [] };
  try {
    const url = GEOCODE_API + '?name=' + encodeURIComponent(q) + '&count=6&language=de&format=json';
    const res = await net.fetch(url, {
      headers: { 'User-Agent': 'Jahresplaner' },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return { ok: false, results: [] };
    const data = await res.json();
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
  } catch (err) {
    return { ok: false, results: [] };
  }
}

async function fetchWeather(lat, lon) {
  const la = Number(lat);
  const lo = Number(lon);
  if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) return { ok: false };
  try {
    const url = FORECAST_API + '?latitude=' + la.toFixed(4) + '&longitude=' + lo.toFixed(4) +
      '&current=temperature_2m,weather_code,is_day&timezone=auto';
    const res = await net.fetch(url, {
      headers: { 'User-Agent': 'Jahresplaner' },
      signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    const cur = data && data.current;
    if (!cur || typeof cur.temperature_2m !== 'number' || typeof cur.weather_code !== 'number') return { ok: false };
    return { ok: true, temp: cur.temperature_2m, code: cur.weather_code, isDay: cur.is_day === 1 ? 1 : 0 };
  } catch (err) {
    return { ok: false };
  }
}

function registerWeatherHandlers() {
  ipcMain.handle('weather:search', function (ev, query) {
    return searchPlace(query);
  });
  ipcMain.handle('weather:get', function (ev, lat, lon) {
    return fetchWeather(lat, lon);
  });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{
      label: 'Jahresplaner',
      submenu: [
        { role: 'about', label: 'Über Jahresplaner' },
        { type: 'separator' },
        { role: 'hide', label: 'Jahresplaner ausblenden' },
        { role: 'hideOthers', label: 'Andere ausblenden' },
        { role: 'unhide', label: 'Alle einblenden' },
        { type: 'separator' },
        { role: 'quit', label: 'Jahresplaner beenden' }
      ]
    }] : []),
    {
      label: 'Bearbeiten',
      submenu: [
        { role: 'undo', label: 'Widerrufen' },
        { role: 'redo', label: 'Wiederholen' },
        { type: 'separator' },
        { role: 'cut', label: 'Ausschneiden' },
        { role: 'copy', label: 'Kopieren' },
        { role: 'paste', label: 'Einfügen' },
        { role: 'selectAll', label: 'Alles auswählen' }
      ]
    },
    {
      label: 'Ansicht',
      submenu: [
        { role: 'reload', label: 'Neu laden' },
        { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge' },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Originalgröße' },
        { role: 'zoomIn', label: 'Vergrößern' },
        { role: 'zoomOut', label: 'Verkleinern' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Vollbild' }
      ]
    },
    {
      label: 'Fenster',
      submenu: [
        { role: 'minimize', label: 'Minimieren' },
        { role: 'zoom', label: 'Zoomen' },
        ...(isMac ? [{ type: 'separator' }, { role: 'front', label: 'Alle nach vorne bringen' }] : []),
        { role: 'close', label: 'Schließen' }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function runSmokeTest() {
  const win = createWindow(true);
  const exec = (code) => win.webContents.executeJavaScript(code);
  let phase = 1;

  // Phase 1: Grundfunktionen, Anpassen, Bereiche
  const PHASE1 = `(async () => {
    const out = {};
    try { await document.fonts.ready; } catch (e) {}
    out.cells = document.querySelectorAll('.monthgrid .daycell').length;
    out.cat = !!document.getElementById('cat-canvas');
    out.canvasH = document.getElementById('cat-canvas').height;
    out.fontBody = document.fonts.check('16px "Pixelify Sans"');
    out.fontHead = document.fonts.check('16px "Press Start 2P"');
    out.updateApi = !!(window.jahresplaner && typeof window.jahresplaner.checkUpdate === 'function');
    out.wxApi = !!(window.jahresplaner && typeof window.jahresplaner.getWeather === 'function' && typeof window.jahresplaner.searchPlace === 'function');
    out.clockText = (document.getElementById('clock-time') || {}).textContent || '';
    out.clock = out.clockText.length === 5 && out.clockText.charAt(2) === ':' &&
      out.clockText.replace(':', '').split('').every(function (c) { return c >= '0' && c <= '9'; });
    out.wxCard = !!document.getElementById('wx-card') && !!document.getElementById('wx-hint');
    const periodEl = document.getElementById('period-label');
    out.period = periodEl ? periodEl.textContent : '';
    out.noSubtitle = document.querySelector('.brand .sub') === null;
    const f = document.getElementById('entry-form');
    f.elements.title.value = 'Smoke Test ToDo';
    f.elements.category.value = 'uni';
    f.elements.type.value = 'todo';
    f.requestSubmit();
    out.entries = document.querySelectorAll('.entry').length;
    out.chips = document.querySelectorAll('.chip').length;
    document.querySelector('.entry .tick').click();
    out.done = document.querySelectorAll('.entry.done').length;
    let stored = JSON.parse(localStorage.getItem('jahresplaner-v1') || 'null');
    out.stored = stored ? stored.entries.length : 0;
    out.celebrating = !!(stored && stored.cat.celebrateUntil > Date.now());
    out.status = document.getElementById('cat-status').textContent;
    const cf = document.getElementById('cat-form');
    cf.elements.label.value = 'Sport';
    cf.elements.color.value = '#123456';
    cf.requestSubmit();
    out.catsAfterAdd = document.querySelectorAll('.catrow').length;
    out.newCatInSelect = Array.from(document.querySelectorAll('#entry-form select[name=category] option'))
      .some(function (o) { return o.textContent === 'Sport'; });
    const rows = Array.from(document.querySelectorAll('.catrow'));
    rows[rows.length - 1].querySelector('[data-action=delete-category]').click();
    out.catsAfterDelete = document.querySelectorAll('.catrow').length;
    // Anpassen
    document.querySelector('[data-action=open-customize]').click();
    out.modal = !!document.querySelector('.modal');
    out.placeInput = !!document.getElementById('place-input');
    out.wxBgToggle = !!document.querySelector('[data-wx-bg]');
    document.querySelector('[data-action=set-fur][data-id=grau]').click();
    stored = JSON.parse(localStorage.getItem('jahresplaner-v1'));
    out.fur = stored.cat.fur;
    document.querySelector('[data-action=set-bg][data-id=minze]').click();
    stored = JSON.parse(localStorage.getItem('jahresplaner-v1'));
    out.bg = stored.bg;
    const ni = document.getElementById('cat-name-input');
    ni.value = 'Tiger';
    ni.dispatchEvent(new Event('change', { bubbles: true }));
    stored = JSON.parse(localStorage.getItem('jahresplaner-v1'));
    out.name = stored.cat.name;
    out.renamedStatus = document.getElementById('cat-status').textContent.indexOf('Tiger') === 0;
    out.buyDisabled = document.querySelector('[data-action=buy-acc]').disabled;
    document.querySelector('.modal-head [data-action=close-customize]').click();
    out.modalClosed = !document.querySelector('.modal');
    // Mehrtägiger, ganztägiger Termin
    const f2 = document.getElementById('entry-form');
    const tkey = f2.elements.date.value;
    const p = tkey.split('-').map(Number);
    const fmtD = function (n) {
      const x = new Date(p[0], p[1] - 1, p[2] + n);
      return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
    };
    const ekey = fmtD(2);
    f2.elements.title.value = 'Klausurphase';
    f2.elements.date.value = tkey;
    f2.elements.endDate.value = ekey;
    f2.elements.allDay.checked = true;
    f2.elements.allDay.dispatchEvent(new Event('change', { bubbles: true }));
    out.timeDisabled = f2.elements.time.disabled;
    f2.elements.category.value = 'uni';
    f2.elements.type.value = 'termin';
    f2.requestSubmit();
    stored = JSON.parse(localStorage.getItem('jahresplaner-v1'));
    const me = stored.entries[stored.entries.length - 1];
    out.multiEnd = me.endDate === ekey;
    out.multiAllDay = me.allDay === true && me.time === '';
    out.multiChips = Array.from(document.querySelectorAll('.chip')).filter(function (ch) { return ch.textContent.indexOf('Klausurphase') >= 0; }).length;
    out.multiMeta = Array.from(document.querySelectorAll('.entrylist .edate')).some(function (x) { return x.textContent.indexOf('–') >= 0; }) &&
      Array.from(document.querySelectorAll('.entrylist .etime')).some(function (x) { return x.textContent === 'ganztägig'; });
    const midCell = document.querySelector('.daycell[data-date="' + fmtD(1) + '"]');
    if (midCell) midCell.click();
    out.midHasEntry = Array.from(document.querySelectorAll('.entrylist .etitle')).some(function (x) { return x.textContent === 'Klausurphase'; });
    document.querySelector('[data-action=view][data-view=week]').click();
    out.weekHasMulti = Array.from(document.querySelectorAll('.wentry .wtitle')).some(function (x) { return x.textContent.indexOf('Klausurphase') >= 0; });
    out.weekCols = document.querySelectorAll('.weekcol').length;
    document.querySelector('[data-action=view][data-view=year]').click();
    out.months = document.querySelectorAll('.ymonth').length;
    out.ok = out.cells === 42 && out.cat && out.canvasH === 224 && out.entries === 1 && out.chips === 1 &&
      out.done === 1 && out.stored === 1 && out.celebrating &&
      out.catsAfterAdd === 6 && out.newCatInSelect && out.catsAfterDelete === 5 &&
      out.modal && out.fur === 'grau' && out.bg === '#d6ebd9' && out.name === 'Tiger' &&
      out.renamedStatus && out.buyDisabled && out.modalClosed &&
      out.weekCols === 7 && out.months === 12 && out.fontBody && out.fontHead && out.updateApi &&
      out.wxApi && out.clock && out.wxCard && out.placeInput && out.wxBgToggle &&
      out.noSubtitle && out.period.indexOf('2027') >= 0 && out.period.indexOf('Unialltag') < 0 &&
      out.timeDisabled && out.multiEnd && out.multiAllDay && out.multiChips === 3 && out.multiMeta && out.midHasEntry && out.weekHasMulti;
    return out;
  })()`;

  // Phase 2: Streak-Münze und Zubehör-Kauf
  const PHASE2 = `(async () => {
    const out = {};
    const f = document.getElementById('entry-form');
    f.elements.title.value = 'Streak ToDo';
    f.requestSubmit();
    document.querySelector('.entry:not(.done) .tick').click();
    const s = JSON.parse(localStorage.getItem('jahresplaner-v1'));
    out.coins = s.cat.coins;
    out.feedDays = s.cat.feedDays.length;
    out.bannerVisible = !document.getElementById('coin-banner').hidden;
    out.progress = document.getElementById('cat-progress').textContent;
    document.querySelector('[data-action=open-customize]').click();
    const buy = document.querySelector('[data-action=buy-acc][data-id=muetze]');
    out.buyEnabled = !!buy && !buy.disabled;
    buy.click();
    const s2 = JSON.parse(localStorage.getItem('jahresplaner-v1'));
    out.coinsAfterBuy = s2.cat.coins;
    out.unlocked = s2.cat.unlocked;
    out.equippedHat = s2.cat.equipped.hat;
    document.querySelector('[data-action=toggle-acc][data-id=muetze]').click();
    out.hatAfterToggle = JSON.parse(localStorage.getItem('jahresplaner-v1')).cat.equipped.hat;
    out.ok = out.coins === 1 && out.feedDays >= 3 && out.bannerVisible && out.buyEnabled &&
      out.coinsAfterBuy === 0 && out.unlocked.length === 1 && out.unlocked[0] === 'muetze' &&
      out.equippedHat === 'muetze' && out.hatAfterToggle === null;
    return out;
  })()`;

  // Phase 3: drei Füttertage in dieser Woche in den Speicher legen und neu laden
  const SEED = `(function () {
    const now = new Date();
    const wd = (now.getDay() + 6) % 7;
    const fmt = function (d) {
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    };
    const days = [0, 1, 2].map(function (i) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - wd + i);
      return fmt(d);
    });
    const s = JSON.parse(localStorage.getItem('jahresplaner-v1'));
    s.cat.feedDays = days;
    s.cat.awardedWeeks = [];
    s.cat.coins = 0;
    s.cat.coinBannerUntil = 0;
    s.cat.unlocked = [];
    s.cat.equipped = { hat: null, schal: null, brille: null };
    s.view = 'month';
    s.selected = fmt(now);
    s.cursor = fmt(now);
    localStorage.setItem('jahresplaner-v1', JSON.stringify(s));
    location.reload();
  })()`;

  win.webContents.on('did-finish-load', async () => {
    try {
      if (phase === 1) {
        phase = 2;
        const res = await exec(PHASE1);
        console.log('SMOKE_RESULT_1 ' + JSON.stringify(res));
        if (!res.ok) { app.exit(1); return; }
        exec(SEED).catch(() => {});
      } else if (phase === 2) {
        phase = 3;
        const res = await exec(PHASE2);
        console.log('SMOKE_RESULT_2 ' + JSON.stringify(res));
        app.exit(res && res.ok ? 0 : 1);
      }
    } catch (err) {
      console.error('SMOKE_ERROR', err);
      app.exit(1);
    }
  });
}

app.whenReady().then(() => {
  buildMenu();
  registerUpdateHandlers();
  registerWeatherHandlers();
  if (SMOKE) {
    runSmokeTest();
    return;
  }

  createWindow(false);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(false);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

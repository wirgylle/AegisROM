// RU: Мастер в режиме «файлы через Go» (как своё окно на Windows) на большой базе.
//     Считает, сколько байт страница прочитала из /api/native/vfs/read целиком (без Range):
//     столько скан держит в Blob до конца сеанса. До исправления это были все ромы и картинки,
//     после — только то, что реально нужно прочитать. Проверяет, что шаги мастера без ошибок,
//     а aegisrom_db.json на диске записан целиком (запись частями).
//     Запуск: npm run build; go run ./cmd/aegis-server -data DATA -dev-pick-dir T -dist dist
//             node scripts/wizard-native-check.cjs T [ромов в хранилище] [своих ромов]
// EN: The wizard with files via Go (like the native window on Windows) on a large library.
//     Counts bytes the page read whole from /api/native/vfs/read (no Range): what the scan keeps
//     as Blobs for the session. Checks the wizard steps have no errors and that aegisrom_db.json
//     on disk is complete (chunked write).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const T = path.resolve(process.argv[2]);
const N_STORE = Number(process.argv[3] || 3000);
const N_OWN = Number(process.argv[4] || 1000);
const ROM_SIZE = Number(process.env.ROM_KB || 256) * 1024;
const URL0 = process.env.AEGIS_URL || 'http://127.0.0.1:38471/';

const W = ['Alpha', 'Brave', 'Cosmic', 'Dark', 'Eternal', 'Final', 'Golden', 'Hyper', 'Iron', 'Jungle', 'Knight', 'Lunar', 'Mega', 'Night', 'Omega', 'Power', 'Quest', 'Royal', 'Super', 'Turbo'];
const W2 = ['Racer', 'Fighter', 'Legend', 'Saga', 'Wars', 'Hunter', 'Story', 'Force', 'Strike', 'Kingdom'];
const consoles = [['nes', '.nes'], ['snes', '.sfc'], ['gba', '.gba'], ['megadrive', '.md'], ['gb', '.gb']];
const png = Buffer.alloc(40 * 1024, 7);

function makeRoms(dir, n, seed0, tag) {
  for (let i = 0; i < n; i++) {
    const [code, ext] = consoles[i % consoles.length];
    const d = path.join(dir, code);
    fs.mkdirSync(path.join(d, 'images'), { recursive: true });
    const title = `${W[i % W.length]} ${W2[Math.floor(i / W.length) % W2.length]} ${tag}${Math.floor(i / (W.length * W2.length)) + 1}`;
    const buf = Buffer.alloc(ROM_SIZE);
    buf.writeUInt32LE(seed0 + i, 32);
    if (code === 'nes') buf.set([0x4e, 0x45, 0x53, 0x1a, 2, 1]);
    fs.writeFileSync(path.join(d, `${title} (USA)${ext}`), buf);
    fs.writeFileSync(path.join(d, 'images', `${title} (USA)-image.png`), png);
  }
}

(async () => {
  for (const n of ['ROOT', 'OWN']) fs.rmSync(path.join(T, n), { recursive: true, force: true });
  makeRoms(path.join(T, 'ROOT', 'roms'), N_STORE, 1, 'S');
  makeRoms(path.join(T, 'OWN'), N_OWN, 900000, 'O');
  console.log('files written', N_STORE, '+', N_OWN);

  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('aegisrom_lang', 'ru'); } catch {} });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  let wholeReads = 0, wholeBytes = 0, rangeReads = 0, failed = 0, chunks = 0;
  p.on('request', (r) => {
    if (r.url().includes('/api/native/vfs/write') && r.url().includes('upload=')) chunks++;
    if (r.url().includes('/api/native/vfs/read')) {
      if (r.headers()['range']) rangeReads++;
      else wholeReads++;
    }
  });
  p.on('requestfailed', (r) => { if (r.url().includes('/api/native/')) { failed++; console.log('FAILED', r.url().slice(0, 160), r.failure()?.errorText); } });
  p.on('response', async (r) => {
    if (r.url().includes('/api/native/vfs/read') && !r.request().headers()['range']) {
      const len = Number(r.headers()['content-length'] || 0);
      wholeBytes += len;
    }
  });
  await p.goto(URL0, { waitUntil: 'load' });
  await p.waitForTimeout(2000);
  // Диалог Go всегда отдаёт T; подпапку выбираем сами. / The Go dialog always returns T; pick the subfolder here.
  await p.evaluate(() => {
    const orig = window.showDirectoryPicker;
    window.__pick = 'ROOT';
    window.showDirectoryPicker = async (o) => (await orig(o)).getDirectoryHandle(window.__pick);
  });

  const click = async (re) => { await p.getByRole('button', { name: re }).first().click(); await p.waitForTimeout(400); };
  const start = Date.now();
  if (!(await p.getByRole('button', { name: /^Далее/ }).count())) {
    await p.locator('button[aria-label="Мастер настройки"]').first().click();
    await p.waitForTimeout(500);
  }
  await click(/^Далее/);
  await p.getByText('Единая папка', { exact: true }).first().click();
  await p.waitForTimeout(300);
  await click(/^Далее/);
  await p.evaluate(() => { window.__pick = 'ROOT'; });
  await click(/Выбрать корневую папку|Сменить/);
  await p.waitForTimeout(800);
  await click(/^Далее/);
  await p.evaluate(() => { window.__pick = 'OWN'; });
  await click(/^Выбрать папку/);
  await p.waitForTimeout(500);
  await click(/^Далее/);
  await click(/^Далее|^Пропустить/);
  await click(/Собрать библиотеку/);
  let last = '';
  let lastChange = Date.now();
  for (;;) {
    const txt = await p.evaluate(() => document.body.innerText);
    if (await p.getByRole('button', { name: /^Перенести: / }).count()) { await p.getByRole('button', { name: /^Перенести: / }).first().click(); await p.waitForTimeout(400); continue; }
    if (/Уже есть в хранилище, но отличаются/.test(txt)) { await p.getByRole('button', { name: /^Не трогать/ }).first().click(); await p.waitForTimeout(500); continue; }
    const relayout = p.getByRole('button', { name: /^Перенести$|^Да, перенести/ });
    if (await relayout.count()) { await relayout.first().click(); await p.waitForTimeout(400); continue; }
    const sig = txt.split('\n').filter((l) => /найдено|ошибка|разложено|перенесено/.test(l)).slice(0, 6).join(' | ');
    if (sig !== last) { last = sig; lastChange = Date.now(); console.log(Math.round((Date.now() - start) / 1000) + 's', sig.slice(0, 300)); }
    if (/Библиотека готова/.test(txt)) break;
    if (Date.now() - lastChange > 300000) { console.log('STALLED'); break; }
    await p.waitForTimeout(2000);
  }
  const panel = await p.evaluate(() => {
    const el = [...document.querySelectorAll('div')].find((d) => /^Библиотека готова/.test(d.innerText || '') && d.innerText.length < 1500);
    return el ? el.innerText : '';
  });
  console.log('PANEL:\n' + panel);
  await p.screenshot({ path: path.join(T, 'wizard-native.png') });
  const dbPath = path.join(T, 'ROOT', 'base', 'aegisrom_db.json');
  let dbInfo = 'missing';
  if (fs.existsSync(dbPath)) {
    const raw = fs.readFileSync(dbPath, 'utf8');
    try { const j = JSON.parse(raw); dbInfo = `${(raw.length / 1048576).toFixed(1)} MB, valid JSON, keys ${Object.keys(j).length}`; } catch (e) { dbInfo = 'INVALID JSON ' + e.message; }
  }
  console.log('aegisrom_db.json:', dbInfo);
  console.log(`whole reads: ${wholeReads} (${(wholeBytes / 1048576).toFixed(1)} MB), range reads: ${rangeReads}, chunked write pieces: ${chunks}, failed: ${failed}, total ${Math.round((Date.now() - start) / 1000)}s`);
  console.log(/ошибка/.test(panel) ? 'RESULT: ERRORS' : 'RESULT: OK');
  await b.close();
})();

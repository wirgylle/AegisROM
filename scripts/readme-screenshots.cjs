// RU: Скриншоты для README (docs/screenshots, 1920x1080).
//     1) npm run dev:api  2) npx vite --port 5179  3) node scripts/readme-screenshots.cjs [папка]
//     Демо-баз в приложении больше нет (0.7.4), поэтому скрипт открывает пример базы
//     scripts/readme-sample-db.json через «Открыть базу». Снимает EN и RU, светлую и тёмную тему.
//     Обложки thumbnails.libretro.com берутся с зеркала github.com/libretro-thumbnails, Wikidata заглушена.
// EN: README screenshots. Run the Go API and Vite on port 5179, then this script.
//     The app has no demo databases since 0.7.4, so the script opens scripts/readme-sample-db.json
//     with "Open DB". Shoots EN and RU, light and dark theme.
const { chromium } = require('playwright');
const path = require('path');
// Копия под именем aegisrom_db.json, чтобы база в шапке называлась как настоящая.
// Copy named aegisrom_db.json so the header shows a real-looking database name.
const SAMPLE = path.join(require('os').tmpdir(), 'aegisrom-readme', 'aegisrom_db.json');
require('fs').mkdirSync(path.dirname(SAMPLE), { recursive: true });
require('fs').copyFileSync(path.join(__dirname, 'readme-sample-db.json'), SAMPLE);
const out = process.argv[2] || 'docs/screenshots';

// Подписи кнопок по языкам / Button labels per language.
const L = {
  en: { tools: /^Tools/, builds: /^Builds/, env: /^Emulators & BIOS/, library: /^Library/, list: 'List', editor: 'Editor', tiles: 'Tiles',
        settings: /^Settings$/, storage: /^Storage$/, media: /^Media/, groups: /^Groups/, sugg: /^Suggestions/, openDb: /Open DB/, bios: /^BIOS/ },
  ru: { tools: /^Инструменты/, builds: /^Сборки/, env: /^Эмуляторы и BIOS/, library: /^Библиотека/, list: 'Список', editor: 'Редактор', tiles: 'Плитки',
        settings: /^Настройки$/, storage: /^Хранение$/, media: /^Медиа/, groups: /^Группы/, sugg: /^Предложения/, openDb: /Открыть базу/, bios: /^BIOS/ },
};

async function session(lang, scheme) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: scheme });
  await ctx.route(/thumbnails\.libretro\.com/, async route => {
    const u = new URL(route.request().url());
    const parts = decodeURIComponent(u.pathname).split('/').filter(Boolean);
    const repo = parts[0].replace(/ /g, '_');
    const rest = parts.slice(1).map(encodeURIComponent).join('/');
    const gh = `https://raw.githubusercontent.com/libretro-thumbnails/${encodeURIComponent(repo)}/master/${rest}`;
    try { const r = await route.fetch({ url: gh }); await route.fulfill({ response: r }); } catch (e) { await route.abort(); }
  });
  await ctx.route(/wikidata\.org/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ search: [], entities: {} }) }));
  await ctx.route(/archive\.org/, r => r.abort());
  await ctx.addInitScript((lang) => { try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', lang); } catch {} }, lang);
  const p = await ctx.newPage();
  await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: L[lang].openDb }).first().click()]);
  await fc.setFiles(SAMPLE);
  await p.waitForTimeout(6000);
  return { b, p };
}

(async () => {
  const shotOf = (p) => async (n) => { await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/${n}.png` }); console.log('ok', n); };
  const clickOf = (p) => async (name, opts = {}) => { await p.getByRole('button', { name, exact: typeof name === 'string', ...opts }).first().click(); await p.waitForTimeout(700); };
  const escOf = (p) => async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(600); };

  // Тёмная тема / Dark theme.
  for (const lang of ['en', 'ru']) {
    const { b, p } = await session(lang, 'dark');
    const shot = shotOf(p);
    await shot(`theme-dark-${lang}`);
    await p.getByText('Chrono Trigger', { exact: true }).first().dblclick();
    await shot(`game-detail-dark-${lang}`);
    await b.close();
  }

  for (const lang of ['en', 'ru']) {
    const s = L[lang]; const sfx = lang === 'en' ? '' : '-ru';
    const { b, p } = await session(lang, 'light');
    const shot = shotOf(p), click = clickOf(p), esc = escOf(p);
    await shot(`theme-light-${lang}`);
    if (lang === 'en') await shot('library');
    await p.getByText('Chrono Trigger', { exact: true }).first().dblclick();
    await shot(`game-detail-${lang}`); await esc();
    await click(s.list); await shot(`compact${sfx}`);
    await click(s.editor); await shot(`editor${sfx}`);
    await click(s.tiles);
    await p.getByRole('button', { name: s.media }).first().click(); await shot(`library-media${sfx}`); await esc();
    await p.getByRole('button', { name: s.groups }).first().click(); await shot(`library-groups${sfx}`); await esc();
    const sug = p.getByRole('button', { name: s.sugg });
    if (await sug.count()) { await sug.first().click(); await shot(`manual-groups${sfx}`); await esc(); }
    await p.getByRole('button', { name: s.settings }).first().click(); await shot(`settings${sfx}`);
    await p.getByRole('dialog').getByRole('button', { name: s.storage }).first().click().catch(() => {}); await shot(`settings-storage-${lang}`); await esc();
    await click(s.tools, { exact: false }); await shot(`tools${sfx}`);
    await p.locator('[data-hub-group="library.media"]').first().click(); await p.waitForTimeout(800);
    await p.locator('[data-hub-window]:not([hidden]) [data-tool="scraper"]').first().click(); await shot(`scope-scraper${sfx}`); await esc(); await esc();
    await click(s.builds, { exact: false }); await shot(`builds${sfx}`);
    await click(s.env, { exact: false }); await shot(`environment${sfx}`);
    const bios = p.getByRole('button', { name: s.bios });
    if (await bios.count()) { await bios.first().click(); await shot(`bios${sfx}`); }
    await b.close();
  }
})().catch(e => { console.error(e.message); process.exit(1); });

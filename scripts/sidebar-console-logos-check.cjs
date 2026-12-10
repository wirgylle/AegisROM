// RU: Левая колонка Библиотеки, «По консоли»: логотипы вместо длинных названий, полное имя при наведении.
//     1) npm run dev:api  2) npx vite --port 5179  3) node scripts/sidebar-console-logos-check.cjs <папка> [ru|en]
// EN: Library left column, "By console": logos instead of long names, the full name on hover.
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp';
const lang = process.argv[3] || 'ru';
const sys = [
  ['NES', 'Nintendo Entertainment System'], ['SNES', 'Super Nintendo Entertainment System'],
  ['Genesis', 'Sega Genesis / Mega Drive'], ['GBA', 'Nintendo Game Boy Advance'],
  ['PSX', 'Sony PlayStation'], ['PS2', 'Sony PlayStation 2'], ['PS3', 'Sony PlayStation 3'],
  ['N64', 'Nintendo 64'], ['GC', 'Nintendo GameCube'], ['Wii', 'Nintendo Wii'],
  ['Saturn', 'Sega Saturn'], ['Dreamcast', 'Sega Dreamcast'], ['PSP', 'Sony PlayStation Portable'],
  ['NDS', 'Nintendo DS'], ['MasterSystem', 'Sega Master System'], ['GameGear', 'Sega Game Gear'],
  ['Atari2600', 'Atari 2600'], ['NeoGeo', 'SNK Neo Geo'], ['Xbox', 'Microsoft Xbox'], ['Switch', 'Nintendo Switch'],
  ['PCEngine', 'NEC PC Engine / TurboGrafx-16'], ['Arcade', 'Arcade'], ['PORTS', 'PortMaster ports'],
];
const rows = [];
sys.forEach(([cs, name], i) => {
  for (let k = 0; k <= i % 4; k++) rows.push({ id: `g${i}_${k}`, title: `${name} game ${k + 1}`, oldFile: `g${i}_${k}.bin`, cleanFile: `g${i}_${k}.bin`, console: name, consoleShort: cs, bitness: '16-bit', region: 'USA', genre: 'Action', year: 1990, size: '2 МБ', status: '✔' });
});
const dbs = [{ id: 'db_file_test', name: 'Test', pathHint: 'D:/AegisROM/aegisrom_db.json', updatedAt: '2026-12-10', rows }];
async function run(scheme, w, h, tag, hover) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
  await ctx.route(/thumbnails\.libretro\.com|wikidata\.org|wikipedia\.org/, (r) => r.abort());
  await ctx.addInitScript(({ lang, dbs }) => { try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', lang); localStorage.setItem('aegisrom_v0_5_multi_dbs', JSON.stringify(dbs)); } catch {} }, { lang, dbs });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2500);
  if (hover) {
    await p.locator(`[data-sidebar-key="${hover}"]`).hover();
    await p.waitForTimeout(300);
  }
  await p.screenshot({ path: `${out}/${tag}.png` });
  const info = await p.evaluate(() => {
    const chips = [...document.querySelectorAll('[data-console-chip]')];
    return {
      sidebarVisible: !!document.querySelector('[data-testid="sidebar-cats"]')?.offsetParent,
      chips: chips.length,
      withLogo: chips.filter((c) => c.querySelector('img')).length,
      overflow: chips.filter((c) => c.scrollWidth > c.clientWidth + 1).length,
      keys: [...document.querySelectorAll('[data-sidebar-key]')].map((e) => e.dataset.sidebarKey).join(','),
      tip: document.querySelector('[data-testid="sidebar-console-tip"]')?.textContent || null,
      select: !!document.querySelector('select[aria-label]')?.offsetParent,
    };
  });
  console.log(tag, JSON.stringify(info));
  await b.close();
}
(async () => {
  for (const scheme of ['light', 'dark']) {
    await run(scheme, 1440, 900, `sidebar-1440-${scheme}-${lang}`);
    await run(scheme, 1440, 900, `sidebar-1440-hover-${scheme}-${lang}`, 'PS2');
  }
  await run('light', 1280, 800, `sidebar-1280-light-${lang}`, 'PS3');
  await run('dark', 1100, 800, `sidebar-1100-dark-${lang}`);
  await run('light', 800, 700, `sidebar-800-light-${lang}`);
})();

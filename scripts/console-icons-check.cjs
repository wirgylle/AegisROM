// RU: Стиль «Иконки консолей» в Библиотеке: плитки и список без артов игр, правая панель с артом.
//     1) npm run dev:api  2) npx vite --port 5179  3) node scripts/console-icons-check.cjs <папка> [ru|en]
// EN: "Console icons" style in the Library: tiles and list without game art, the right panel keeps art.
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp';
const lang = process.argv[3] || 'ru';
const sys = [
  ['NES', 'Nintendo Entertainment System', '8-bit', 'Super Mario Bros. 3'],
  ['SNES', 'Super Nintendo', '16-bit', 'Chrono Trigger'],
  ['Genesis', 'Sega Genesis', '16-bit', 'Sonic the Hedgehog 2'],
  ['GBA', 'Game Boy Advance', '32-bit', 'Golden Sun'],
  ['PSX', 'PlayStation 1', '32-bit', 'Final Fantasy VII'],
  ['N64', 'Nintendo 64', '64-bit', 'Super Mario 64'],
  ['Saturn', 'Sega Saturn', '32-bit', 'Panzer Dragoon Saga'],
  ['Dreamcast', 'Sega Dreamcast', '128-bit', 'Shenmue'],
  ['GB', 'Game Boy', '8-bit', 'Tetris'],
  ['PCEngine', 'PC Engine', '16-bit', 'Bonk\'s Adventure'],
  ['NeoGeo', 'Neo Geo', '16-bit', 'Metal Slug'],
  ['PSP', 'PlayStation Portable', '32-bit', 'Lumines'],
  ['NDS', 'Nintendo DS', '32-bit', 'Professor Layton'],
  ['MasterSystem', 'Sega Master System', '8-bit', 'Alex Kidd'],
  ['GameGear', 'Sega Game Gear', '8-bit', 'Shinobi'],
  ['Atari2600', 'Atari 2600', '8-bit', 'Pitfall!'],
];
const rows = sys.map(([cs, name, bit, title], i) => ({
  id: `g${i}`, title, oldFile: `g${i}.bin`, cleanFile: `${title} (USA).bin`, console: name, consoleShort: cs,
  bitness: bit, region: 'USA', genre: 'Action', year: 1990 + i, size: '2 МБ', status: '✔',
  boxArtUrl: `https://thumbnails.libretro.com/x/Named_Boxarts/g${i}.png`,
}));
const dbs = [{ id: 'db_file_test', name: 'Test', pathHint: 'D:/AegisROM/aegisrom_db.json', updatedAt: '2026-12-09', rows }];
// Фальшивые обложки: цветной прямоугольник с названием. / Fake covers: a coloured box with the title.
const cover = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="hsl(${(n * 47) % 360} 60% 40%)"/><text x="150" y="200" font-size="28" fill="#fff" text-anchor="middle" font-family="sans-serif">COVER ${n}</text></svg>`;
async function run(scheme, w, h, tag, setup) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
  await ctx.route(/thumbnails\.libretro\.com/, (r) => {
    const n = Number((r.request().url().match(/g(\d+)\.png/) || [])[1] || 0);
    r.fulfill({ status: 200, contentType: 'image/svg+xml', body: cover(n) });
  });
  await ctx.route(/wikidata\.org|wikipedia\.org/, (r) => r.abort());
  await ctx.addInitScript(({ lang, dbs }) => { try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', lang); localStorage.setItem('aegisrom_v0_5_multi_dbs', JSON.stringify(dbs)); } catch {} }, { lang, dbs });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(2500);
  if (setup) await setup(p);
  const tile = p.locator('main div.cursor-pointer.flex.flex-col.group').nth(4);
  if (await tile.count()) { await tile.click(); await p.waitForTimeout(700); }
  await p.screenshot({ path: `${out}/${tag}.png` });
  const info = await p.evaluate(() => ({
    placeholders: document.querySelectorAll('main [data-placeholder="console"]').length,
    gameImgs: [...document.querySelectorAll('main img')].filter((i) => i.src.includes('libretro')).length,
    prefs: localStorage.getItem('aegis.lib.media'),
  }));
  console.log(tag, JSON.stringify(info));
  await b.close();
}
const pickIcons = (shape) => async (p) => {
  await p.locator('button[aria-haspopup="dialog"]', { hasText: /Медиа|Media/ }).first().click();
  await p.waitForTimeout(300);
  await p.locator('[data-testid="lv-style"] [role="radio"]').nth(1).click();
  if (shape != null) await p.locator('[role="dialog"] [role="radiogroup"]').nth(1).locator('[role="radio"]').nth(shape).click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${out}/panel-${shape ?? 'x'}-${lang}.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
};
const toList = async (p) => {
  await p.locator('button', { hasText: /^(Список|List)$/ }).first().click().catch(() => {});
  await p.waitForTimeout(800);
};
(async () => {
  for (const scheme of ['light', 'dark']) {
    await run(scheme, 1500, 900, `before-${scheme}-${lang}`);
    await run(scheme, 1500, 900, `after-box-${scheme}-${lang}`, pickIcons(0));
  }
  await run('dark', 1500, 900, `after-snap-dark-${lang}`, pickIcons(1));
  await run('dark', 1500, 900, `after-strip-dark-${lang}`, pickIcons(2));
  await run('light', 1100, 800, `after-1100-light-${lang}`, pickIcons(0));
  await run('dark', 800, 700, `after-800-dark-${lang}`, pickIcons(0));
  await run('light', 1500, 900, `after-list-light-${lang}`, async (p) => { await pickIcons(null)(p); await toList(p); });
  await run('dark', 1500, 900, `after-list-dark-${lang}`, async (p) => { await pickIcons(null)(p); await toList(p); });
})();

// RU: Правая панель рома и «Развернуть» коллекцию/серию в среднюю колонку.
//     1) npm run dev:api  2) npx vite --port 5179  3) node scripts/rom-panel-check.cjs <папка> [ru|en]
// EN: The ROM right panel and "Expand" a collection/series into the middle column.
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp';
const lang = process.argv[3] || 'ru';
// Тестовая база: коллекция (одна игра на 3 консолях) и серия, с описанием и данными об игре.
// Test database: a collection (one game on 3 consoles) and a series, with a description and game facts.
const row = (id, title, cs, consoleName, bit, year, extra = {}) => ({
  id, title, oldFile: `${id}.bin`, cleanFile: `${title} (USA).bin`, console: consoleName, consoleShort: cs,
  bitness: bit, region: 'USA', genre: 'RPG', year, size: '12 МБ', status: '✔', ...extra,
});
const desc = 'Cloud Strife, a former SOLDIER, joins the eco-terrorist group AVALANCHE to stop the Shinra company from draining the planet\'s life force. A story of identity, memory and a planet in danger, with turn-based ATB battles and materia customisation.';
const facts = { developer: 'Square', publisher: 'Sony Computer Entertainment', players: '1', rating: '0.9', desc };
const rows = [
  row('ff7_psx', 'Final Fantasy VII', 'PSX', 'PlayStation 1', '32-bit', 1997, facts),
  row('ff7_pc', 'Final Fantasy VII', 'PC', 'PC', '64-bit', 1998, facts),
  row('ff7_psp', 'Final Fantasy VII', 'PSP', 'PlayStation Portable', '32-bit', 2009, facts),
  row('ff8_psx', 'Final Fantasy VIII', 'PSX', 'PlayStation 1', '32-bit', 1999),
  row('ff9_psx', 'Final Fantasy IX', 'PSX', 'PlayStation 1', '32-bit', 2000),
  row('ff6_snes', 'Final Fantasy VI', 'SNES', 'Super Nintendo', '16-bit', 1994),
  row('ct_snes', 'Chrono Trigger', 'SNES', 'Super Nintendo', '16-bit', 1995),
];
const dbs = [{ id: 'db_master_full', name: 'Test', pathHint: 'D:/AegisROM/aegisrom_db.json', updatedAt: '2026-12-02', rows }];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1500, height: 900 } });
  await ctx.route(/thumbnails\.libretro\.com|wikidata\.org/, r => r.abort());
  await ctx.addInitScript(({ lang, dbs }) => { try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', lang); localStorage.setItem('aegisrom_v0_5_multi_dbs', JSON.stringify(dbs)); } catch {} }, { lang, dbs });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
  const ff7 = p.locator('main div.cursor-pointer.flex.flex-col.group', { hasText: 'Final Fantasy VII' }).filter({ hasNotText: 'VIII' }).first();
  await ff7.click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/panel-${lang}.png` });
  // Коллекция из правой панели → окно → «Развернуть» → Esc. / Collection from the panel → window → Expand → Esc.
  await p.locator('[data-testid="panel-group-collection"]').click();
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/modal-${lang}.png` });
  await p.locator('[data-testid="group-expand"]').click();
  await p.waitForTimeout(1000);
  await p.screenshot({ path: `${out}/expanded-${lang}.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  console.log('esc closes group page:', (await p.locator('[data-testid="group-page"]').count()) === 0);
  // Из полного вида: серия → «Развернуть» → «Назад» возвращает к игре.
  // From the full view: series → Expand → Back returns to the game.
  await ff7.dblclick();
  await p.waitForTimeout(800);
  await p.locator('[data-testid="game-detail"] button:has(svg.lucide-library-big)').first().click();
  await p.waitForTimeout(500);
  await p.locator('[data-testid="group-expand"]').click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/expanded-series-${lang}.png` });
  await p.locator('[data-testid="group-page-back"]').click();
  await p.waitForTimeout(600);
  console.log('back returns to detail:', (await p.locator('[data-testid="game-detail"]').count()) === 1);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  await p.setViewportSize({ width: 1100, height: 800 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/panel-1100-${lang}.png` });
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });

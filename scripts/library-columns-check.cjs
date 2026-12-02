// RU: Проверка колонок «Список» и «Редактор» на ширинах 800/1024/1100/1500 (QA B1, B2, B18).
//     1) npm run dev:api  2) npx vite --port 5179  3) node scripts/library-columns-check.cjs <папка> [ru|en]
// EN: Checks List and Editor columns at 800/1024/1100/1500 px (QA B1, B2, B18).
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp';
const lang = process.argv[3] || 'ru';
const widths = [800, 1024, 1100, 1500];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1500, height: 900 } });
  await ctx.route(/thumbnails\.libretro\.com|wikidata\.org/, r => r.abort());
  await ctx.addInitScript((lang) => { try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', lang); } catch {} }, lang);
  const p = await ctx.newPage();
  await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(3000);
  const btn = (re) => p.getByRole('button', { name: re }).first();
  const measure = () => p.evaluate(() => {
    const t = document.querySelector('table');
    if (!t) return null;
    const ths = [...t.querySelectorAll('thead th')].map(th => ({ text: th.textContent.trim(), w: Math.round(th.getBoundingClientRect().width), h: Math.round(th.getBoundingClientRect().height) }));
    const wrap = t.parentElement;
    const cols = [...t.querySelectorAll("col")].map(c => c.style.width || "auto"); return { cols, table: Math.round(t.getBoundingClientRect().width), wrap: wrap.clientWidth, scrollX: wrap.scrollWidth > wrap.clientWidth + 1, ths };
  });
  const modes = [['list', lang === 'ru' ? /^Список$/ : /^List$/], ['editor', lang === 'ru' ? /^Редактор$/ : /^Editor$/]];
  for (const [name, re] of modes) {
    await btn(re).click(); await p.waitForTimeout(800);
    for (const w of widths) {
      await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(900);
      // Выбираем строку, чтобы открылась правая панель игры / Select a row so the game panel opens.
      await p.locator('tbody tr[class*="cursor-pointer"]').nth(1).click().catch(() => {});
      await p.waitForTimeout(700);
      console.log(name, w, JSON.stringify(await measure()));
      await p.screenshot({ path: `${out}/${name}-${w}.png` });
    }
    await p.setViewportSize({ width: 1500, height: 800 });
  }
  await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });

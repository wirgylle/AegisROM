// RU: Проверка «Дублей медиа» (Упорядочить медиа → Найти дубли) на «Отдельных папках» (OPFS).
//     npx vite --port 5179, затем node scripts/media-dedup-check.cjs [папка-скриншотов]
// EN: Checks "Media duplicates" on separate folders (OPFS).
const { chromium } = require('playwright');
const OUT = process.argv[2] || '';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: OUT ? 2 : 1 });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', 'ru'); } catch {}
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('LIB', { create: true });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry('LIB', { recursive: true }); } catch {}
    const lib = await root.getDirectoryHandle('LIB', { create: true });
    const dirAt = async (rel) => { let d = lib; for (const s of rel.split('/').filter(Boolean)) d = await d.getDirectoryHandle(s, { create: true }); return d; };
    const put = async (rel, bytes) => {
      const parts = rel.split('/'); const name = parts.pop();
      const w = await (await (await dirAt(parts.join('/'))).getFileHandle(name, { create: true })).createWritable(); await w.write(bytes); await w.close();
    };
    const png = async (label, color) => {
      const c = new OffscreenCanvas(120, 160); const g = c.getContext('2d');
      g.fillStyle = color; g.fillRect(0, 0, 120, 160); g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.fillText(label.slice(0, 14), 6, 80);
      return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
    };
    const rom = (seed) => { const u = new Uint8Array(4096); for (let i = 16; i < u.length; i++) u[i] = (i * 31 + seed * 7) & 255; return u; };
    const games = { snes: ['Chrono Trigger (USA)', 'EarthBound (USA)'], gba: ['Metroid Fusion (USA)', 'Advance Wars (USA)'] };
    const ext = { snes: '.sfc', gba: '.gba' };
    let seed = 1;
    for (const [con, list] of Object.entries(games)) {
      for (const g of list) {
        await put(`${con}/${g}${ext[con]}`, rom(seed++));
        const box = await png(g, '#2563eb');
        // Своё место по схеме «Отдельные папки»: <консоль>/media/images. / The right place.
        await put(`${con}/media/images/${g}-image.png`, box);
        // Копии: старая раскладка рядом с ромами и Skraper box2dfront. / Copies: old layout and Skraper.
        await put(`${con}/images/${g}.png`, box);
        await put(`${con}/media/box2dfront/${g}.png`, box);
        // Другая версия обложки. / Another cover version.
        await put(`${con}/media/box2dfront/${g} (alt).jpg`, await png(g + ' alt', '#e11d48'));
      }
    }
    await put('gba/images/Not In Library-image.png', await png('x', '#16a34a'));
    await put('gba/images/Not In Library copy-image.png', await png('x', '#16a34a'));
  });

  await p.getByRole('button', { name: /^Инструменты/ }).first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-hub-group="library.base"]').first().click();
  await p.waitForTimeout(800);
  await p.locator('[data-hub-window]:not([hidden]) [data-tool="fullScan"]').first().click();
  await p.waitForTimeout(6000);
  await p.mouse.click(20, 980);
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: /^Инструменты\s*Esc/ }).first().click();
  await p.waitForTimeout(800);
  await p.locator('[data-hub-group="library.media"]').first().click();
  await p.waitForTimeout(800);
  const tab = p.locator('[data-hub-tab="mediaFolders"]:visible').first();
  if (await tab.count()) await tab.click();
  await p.waitForTimeout(500);
  await p.locator('[data-tool="tidyMedia"]:visible').first().click();
  await p.waitForSelector('[data-testid="media-dedup-plan"]');
  await p.click('[data-testid="media-dedup-plan"]');
  await p.waitForSelector('[data-testid="media-dedup-summary"], [data-testid="media-dedup"] p', { timeout: 20000 });
  await p.waitForTimeout(1500);
  const summary = await p.locator('[data-testid="media-dedup"]').innerText();
  console.log(summary);
  await p.locator('[data-testid="media-dedup"]').scrollIntoViewIfNeeded();
  if (OUT) await p.locator('[data-testid="media-tidy"]').screenshot({ path: `${OUT}/dedup-plan-ru.png` });
  await p.click('[data-testid="media-dedup-apply"]');
  await p.waitForSelector('[data-testid="media-dedup-result"]', { timeout: 20000 });
  console.log('RESULT', await p.locator('[data-testid="media-dedup-result"]').innerText());
  if (OUT) await p.locator('[data-testid="media-tidy"]').screenshot({ path: `${OUT}/dedup-done-ru.png` });
  const left = await p.evaluate(async () => {
    const out = [];
    const walk = async (d, pre) => { for await (const e of d.values()) { if (e.kind === 'directory') await walk(e, pre + e.name + '/'); else if (!/\.(sfc|gba|json|xml)$/.test(e.name)) out.push(pre + e.name); } };
    await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('LIB'), '');
    return out.sort();
  });
  console.log('LEFT', JSON.stringify(left, null, 1));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

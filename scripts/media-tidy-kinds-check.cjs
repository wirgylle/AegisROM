// RU: «Упорядочить медиа» на единой папке с полным набором папок Skraper: файлы не теряются,
//     фильтр «Медиа» (карты, фон…) остаётся. npx vite --port 5179, затем node scripts/media-tidy-kinds-check.cjs
// EN: Tidy media on a single folder with every Skraper folder: no file is lost, the Media filter keeps maps, fan art…
const { chromium } = require('playwright');
const MD5 = '0123456789abcdef0123456789abcdef';

const listMedia = () =>
  (async () => {
    const out = [];
    const walk = async (d, pre) => { for await (const e of d.values()) { if (e.kind === 'directory') await walk(e, pre + e.name + '/'); else out.push(pre + e.name); } };
    await walk(await (await (await navigator.storage.getDirectory()).getDirectoryHandle('AegisROM')).getDirectoryHandle('media'), '');
    return out.sort();
  })();
const filterOpts = () => [...document.querySelectorAll('[data-testid="library-media-filter"] option')].map((o) => o.textContent.trim());

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => {
    try { if (!localStorage.getItem('aegisrom_setup_v1')) { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', 'ru'); } } catch {}
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('AegisROM', { create: true });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await p.evaluate(async (MD5) => {
    const opfs = await navigator.storage.getDirectory();
    try { await opfs.removeEntry('AegisROM', { recursive: true }); } catch {}
    const root = await opfs.getDirectoryHandle('AegisROM', { create: true });
    const dirAt = async (rel) => { let d = root; for (const s of rel.split('/').filter(Boolean)) d = await d.getDirectoryHandle(s, { create: true }); return d; };
    const put = async (rel, bytes) => { const parts = rel.split('/'); const name = parts.pop(); const w = await (await (await dirAt(parts.join('/'))).getFileHandle(name, { create: true })).createWritable(); await w.write(bytes); await w.close(); };
    let n = 0;
    const png = async (label) => { const c = new OffscreenCanvas(100 + (n++ % 50), 120); const g = c.getContext('2d'); g.fillStyle = '#' + ((n * 2654435761) >>> 8).toString(16).padStart(6, '0').slice(0, 6); g.fillRect(0, 0, 200, 200); g.fillStyle = '#fff'; g.fillText(label, 4, 60); return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); };
    for (const d of ['roms', 'media', 'bios', 'emuls', 'base', 'data', 'export', 'themes']) await dirAt(d);
    await put('aegisrom-layout.json', new TextEncoder().encode(JSON.stringify({ app: 'AegisROM', layout: 1, catalogMode: 'r36s_gen_direct', createdAt: '2026-12-02T00:00:00Z' })));
    const games = ['Chrono Trigger (USA)', 'EarthBound (USA)'];
    let seed = 1;
    // Третья игра — как после старого «Упорядочить медиа» (до PR #149): всё слито в images/marquees/videos с суффиксами.
    // A third game as the old tidy left it (before PR #149): merged into images/marquees/videos with suffixes.
    {
      const g = 'Secret of Mana (USA)';
      const u = new Uint8Array(8192); for (let i = 0; i < u.length; i++) u[i] = (i * 17 + 3) & 255;
      await put(`roms/2_16bit/snes/${g}.sfc`, u);
      const m = 'media/2_16bit/snes';
      for (const sfx of ['image', 'thumb', 'mix', 'fanart', 'map', 'map2', 'cartridge', 'supporttexture', 'steamgrid']) await put(`${m}/images/${g}-${sfx}.png`, await png(sfx + g));
      for (const sfx of ['marquee', 'screenmarquee']) await put(`${m}/marquees/${g}-${sfx}.png`, await png(sfx + g));
      await put(`${m}/videos/${g}-video.mp4`, new TextEncoder().encode('vid ' + g));
      await put(`${m}/manuals/${g}.pdf`, new TextEncoder().encode('%PDF manual ' + g));
      await put(`${m}/manuals/${g}-tips.pdf`, new TextEncoder().encode('%PDF tips ' + g));
    }
    for (const g of games) {
      const u = new Uint8Array(8192); for (let i = 0; i < u.length; i++) u[i] = (i * 31 + seed++ * 7) & 255;
      await put(`roms/2_16bit/snes/${g}.sfc`, u);
      const m = 'media/2_16bit/snes';
      for (const k of ['boxes', 'fanart', 'images', 'screenmarquee', 'screenshot', 'steamgrid', 'support', 'supporttexture', 'wheels']) await put(`${m}/${k}/${g}.png`, await png(k + g));
      await put(`${m}/maps/${g}_map001 ${MD5}.png`, await png('map1' + g));
      await put(`${m}/maps/${g}_map002 ${MD5}.png`, await png('map2' + g));
      await put(`${m}/tipsandtricks/${g} ${MD5}.pdf`, new TextEncoder().encode('%PDF tips ' + g));
      await put(`${m}/manuals/${g}.pdf`, new TextEncoder().encode('%PDF manual ' + g));
      await put(`${m}/videos/${g}.mp4`, new TextEncoder().encode('vid ' + g));
    }
  }, MD5);
  const before = await p.evaluate(listMedia);
  await p.getByRole('button', { name: /^Инструменты/ }).first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-hub-group="library.base"]').first().click();
  await p.waitForTimeout(800);
  await p.locator('[data-tool="fullScan"]').first().click();
  await p.waitForTimeout(8000);
  await p.getByRole('button', { name: /^Инструменты\s*Esc/ }).first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-hub-group="library.media"]').first().click();
  await p.waitForTimeout(800);
  const tab = p.locator('[data-hub-tab="mediaFolders"]:visible').first();
  if (await tab.count()) await tab.click();
  await p.waitForTimeout(400);
  await p.locator('[data-tool="refreshFolderMedia"]:visible, button:has-text("Найти медиа в папках"):visible').first().click();
  await p.waitForTimeout(4000);
  await p.getByRole('button', { name: /^Библиотека/ }).first().click();
  await p.waitForTimeout(1500);
  console.log('FILTER before tidy:', JSON.stringify(await p.evaluate(filterOpts)));
  await p.getByRole('button', { name: /^Инструменты/ }).first().click();
  await p.waitForTimeout(800);
  if (!(await p.locator('[data-tool="tidyMedia"]:visible').count())) {
    await p.locator('[data-hub-group="library.media"]').first().click();
    await p.waitForTimeout(600);
    if (await tab.count()) await tab.click();
  }
  // «Порядок медиа в базе» открывает «Разбор и порядок файлов» в режиме «Порядок в базе» (PR #171).
  // "Library media order" opens "Sort and tidy files" in "Library order" mode.
  await p.locator('[data-tool="tidyMedia"]:visible').first().click();
  await p.waitForSelector('[data-testid="media-tidy"]', { timeout: 10000 });
  const shotDir = process.env.SHOTS || '/tmp';
  await p.screenshot({ path: `${shotDir}/tidy-library-mode.png` });
  await p.click('[data-testid="media-tidy-plan"]');
  await p.waitForSelector('[data-testid="media-tidy-summary"]', { timeout: 20000 });
  console.log('PLAN', await p.locator('[data-testid="media-tidy-summary"]').innerText());
  // Галочка «Удалить одинаковые копии», если есть: файлы на своём месте всё равно не удаляются.
  // Tick "Delete identical copies" if shown: files in place must still survive.
  const dup = p.locator('[data-testid="media-tidy"] input[type="checkbox"]').first();
  if (await dup.count()) await dup.check();
  await p.screenshot({ path: `${shotDir}/tidy-restore-plan.png` });
  await p.click('[data-testid="media-tidy-apply"]');
  await p.waitForSelector('[data-testid="media-tidy-result"]', { timeout: 20000 });
  console.log('RESULT', await p.locator('[data-testid="media-tidy-result"]').innerText());
  await p.screenshot({ path: `${shotDir}/tidy-restore-result.png` });
  await p.waitForTimeout(4000);
  await p.keyboard.press('Escape');
  await p.mouse.click(5, 500);
  await p.getByRole('button', { name: /^Библиотека/ }).first().click({ force: true });
  await p.waitForTimeout(1500);
  console.log('FILTER after tidy:', JSON.stringify(await p.evaluate(filterOpts)));
  const after = await p.evaluate(listMedia);
  console.log('BEFORE', before.length, 'AFTER', after.length);
  console.log(JSON.stringify(after, null, 1));
  const merged = after.filter((f) => /^(?:.*\/)?(images|marquees|videos)\/[^/]*-(image|thumb|mix|fanart|map\d*|cartridge|supporttexture|steamgrid|marquee|screenmarquee|video)\.[a-z0-9]+$/i.test(f));
  console.log('LEFT MERGED', JSON.stringify(merged));
  if (after.length !== before.length) { console.error('FILE COUNT CHANGED'); process.exitCode = 1; }
  if (merged.length) { console.error('MERGED FILES LEFT'); process.exitCode = 1; }
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

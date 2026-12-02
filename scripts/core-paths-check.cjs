// RU: Проверка ядра путей на единой папке (OPFS): выбор корня → roms/, библиотека в base/aegisrom_db.json,
//     в корне нет images/marquees/videos и лишней базы, «Медиа игры» видит media/<битность>/<консоль>,
//     после перезапуска библиотека грузится из файла папки.
//     npx vite --port 5179, затем node scripts/core-paths-check.cjs [скриншот.png]
// EN: Checks the path core on a single folder (OPFS): see above.
const { chromium } = require('playwright');
const SHOT = process.argv[2] || '';

const listRoot = () =>
  (async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('AegisROM');
    const out = [];
    for await (const e of root.values()) out.push(e.name + (e.kind === 'directory' ? '/' : ''));
    let base = null;
    try {
      const f = await (await (await root.getDirectoryHandle('base')).getFileHandle('aegisrom_db.json')).getFile();
      const j = JSON.parse(await f.text());
      base = { rows: Array.isArray(j.rows) ? j.rows.length : null, format: j.aegisDatabaseFormat };
    } catch {}
    return { root: out.sort(), base };
  })();

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    try {
      if (!localStorage.getItem('aegisrom_setup_v1')) {
        localStorage.setItem('aegisrom_setup_v1', '2026-11-20');
        localStorage.setItem('aegisrom_lang', 'ru');
      }
    } catch {}
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('AegisROM', { create: true });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(1500);

  await p.evaluate(async () => {
    const opfs = await navigator.storage.getDirectory();
    try { await opfs.removeEntry('AegisROM', { recursive: true }); } catch {}
    const root = await opfs.getDirectoryHandle('AegisROM', { create: true });
    const dirAt = async (base, rel) => { let d = base; for (const s of rel.split('/').filter(Boolean)) d = await d.getDirectoryHandle(s, { create: true }); return d; };
    const put = async (rel, bytes) => {
      const parts = rel.split('/'); const name = parts.pop();
      const d = await dirAt(root, parts.join('/'));
      const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(bytes); await w.close();
    };
    const png = async (label, w = 120, h = 160) => {
      const c = new OffscreenCanvas(w, h); const g = c.getContext('2d');
      g.fillStyle = '#2563eb'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.fillText(label.slice(0, 14), 6, h / 2);
      return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
    };
    const rom = (seed) => { const u = new Uint8Array(8192); for (let i = 0; i < u.length; i++) u[i] = (i * 31 + seed * 7) & 255; return u; };
    for (const d of ['roms', 'media', 'bios', 'emuls', 'base', 'data', 'export', 'themes']) await dirAt(root, d);
    await put('aegisrom-layout.json', new TextEncoder().encode(JSON.stringify({ app: 'AegisROM', layout: 1, catalogMode: 'r36s_gen_direct', createdAt: '2026-12-02T00:00:00Z' })));
    const games = ['Chrono Trigger (USA)', 'Super Metroid (Japan, USA)', 'EarthBound (USA)'];
    let seed = 1;
    for (const g of games) {
      await put(`roms/2_16bit/snes/${g}.sfc`, rom(seed++));
      await put(`media/2_16bit/snes/images/${g}-image.png`, await png(g));
      await put(`media/2_16bit/snes/images/${g}-thumb.png`, await png('ss ' + g, 160, 120));
      await put(`media/2_16bit/snes/images/${g}-fanart.png`, await png('fan ' + g, 200, 120));
    }
  });

  // Полный скан, выбран корень единой папки. / Full scan with the single-folder root picked.
  await p.getByRole('button', { name: /^Инструменты/ }).first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-hub-group="library.base"]').first().click();
  await p.waitForTimeout(800);
  await p.locator('[role="dialog"] [data-tool="fullScan"]').first().click();
  await p.waitForTimeout(9000);
  await p.mouse.click(20, 980);
  await p.waitForTimeout(400);

  const afterScan = await p.evaluate(listRoot);
  console.log('after scan:', JSON.stringify(afterScan));

  await p.getByRole('button', { name: /^Библиотека/ }).first().click();
  await p.waitForTimeout(2000);
  const tile = p.getByText('Chrono Trigger', { exact: false }).first();
  await tile.dblclick();
  await p.waitForTimeout(2500);
  const gallery = await p.evaluate(() => {
    const txt = document.body.innerText;
    const box = [...document.querySelectorAll('section')].find((el) => /^(Медиа|Media)\n/.test(el.innerText || ''));
    return {
      section: Boolean(box),
      none: /других медиа не нашлось|No extra media found/.test(txt),
      galleryText: box ? box.innerText.replace(/\s+/g, ' ').slice(0, 160) : '',
      thumbs: box ? box.querySelectorAll('img').length : 0,
    };
  });
  console.log('game media:', JSON.stringify(gallery));
  if (SHOT) await p.screenshot({ path: SHOT });

  // Перезапуск: библиотека из файла папки. / Restart: the library comes from the folder file.
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await p.mouse.click(700, 500);
  await p.waitForTimeout(3000);
  const logText = await p.evaluate(() => document.body.innerText);
  const opened = await p.evaluate(listRoot);
  console.log('after restart:', JSON.stringify(opened));
  await p.getByRole('button', { name: /^Инструменты/ }).first().click().catch(() => {});
  await p.waitForTimeout(300);
  const logs = await p.evaluate(() => {
    const all = [];
    for (const el of document.querySelectorAll('*')) if (el.childElementCount === 0 && /aegisrom_db\.json/.test(el.textContent || '')) all.push(el.textContent.trim().slice(0, 160));
    return all.slice(0, 5);
  });
  console.log('log lines:', JSON.stringify(logs), 'chrono visible:', /Chrono Trigger/.test(logText));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

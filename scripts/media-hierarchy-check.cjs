// RU: Проверка поиска медиа после «Полного сканирования» на разных иерархиях папок (OPFS).
//     npx vite --port 5179, затем node scripts/media-hierarchy-check.cjs <layout> [скриншот.png]
//     layout: flat | consoles | nested | skraper | oldskraper | esde | single | bits
// EN: Checks media lookup after a Full Scan on different folder layouts (OPFS).
const { chromium } = require('playwright');
const LAYOUT = process.argv[2] || 'consoles';
const SHOT = process.argv[3] || '';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', 'ru'); } catch {}
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('LIB', { create: true });
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(1500);

  const total = await p.evaluate(async (LAYOUT) => {
    const root = await navigator.storage.getDirectory();
    try { await root.removeEntry('LIB', { recursive: true }); } catch {}
    const lib = await root.getDirectoryHandle('LIB', { create: true });
    const colors = ['#e11d48', '#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#0891b2', '#db2777', '#65a30d'];
    let ci = 0;
    const png = async (label, w = 120, h = 160) => {
      const c = new OffscreenCanvas(w, h);
      const g = c.getContext('2d');
      g.fillStyle = colors[ci++ % colors.length]; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.fillText(label.slice(0, 14), 6, h / 2);
      return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
    };
    const dirAt = async (base, rel) => { let d = base; for (const s of rel.split('/').filter(Boolean)) d = await d.getDirectoryHandle(s, { create: true }); return d; };
    const put = async (base, rel, bytes) => {
      const parts = rel.split('/'); const name = parts.pop();
      const d = await dirAt(base, parts.join('/'));
      const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(bytes); await w.close();
    };
    const rom = (seed, nes) => { const u = new Uint8Array(4096); if (nes) u.set([0x4e, 0x45, 0x53, 0x1a, 2, 1]); for (let i = 16; i < u.length; i++) u[i] = (i * 31 + seed * 7) & 255; return u; };
    const games = {
      nes: ['Super Mario Bros. (World)', 'The Legend of Zelda (USA)', 'Metroid (USA)', 'Mega Man 2 (USA)'],
      snes: ['Chrono Trigger (USA)', 'Super Metroid (Japan, USA)', 'Final Fantasy III (USA) (Rev 1)', 'EarthBound (USA)'],
      gba: ['Golden Sun (USA, Europe)', 'Advance Wars (USA)', 'Metroid Fusion (USA)'],
    };
    const ext = { nes: '.nes', snes: '.sfc', gba: '.gba' };
    let seed = 1, n = 0;
    for (const [con, list] of Object.entries(games)) {
      for (const g of list) {
        const file = g + ext[con];
        const stem = g;
        n++;
        if (LAYOUT === 'flat') {
          // Всё в одной папке: ромы + images/. / Everything in one folder.
          await put(lib, file, rom(seed++, con === 'nes'));
          await put(lib, `images/${stem}-image.png`, await png(stem));
        } else if (LAYOUT === 'consoles') {
          await put(lib, `${con}/${file}`, rom(seed++, con === 'nes'));
          await put(lib, `${con}/images/${stem}-image.png`, await png(stem));
          await put(lib, `${con}/images/${stem}-thumb.png`, await png('snap ' + stem, 160, 120));
        } else if (LAYOUT === 'nested') {
          // Подпапки внутри консоли, картинки рядом с подпапкой. / Subfolders inside a console.
          const sub = `${con}/${g[0] <= 'M' ? 'A-M' : 'N-Z'}`;
          await put(lib, `${sub}/${file}`, rom(seed++, con === 'nes'));
          await put(lib, `${sub}/images/${stem}-image.png`, await png(stem));
        } else if (LAYOUT === 'skraper') {
          await put(lib, `${con}/${file}`, rom(seed++, con === 'nes'));
          await put(lib, `${con}/media/box2dfront/${stem}.png`, await png(stem));
          await put(lib, `${con}/media/screenshot/${stem}.png`, await png('ss ' + stem, 160, 120));
        } else if (LAYOUT === 'esde') {
          // ES-DE: downloaded_media/<консоль>/covers рядом с ROMs/. / ES-DE: downloaded_media next to ROMs.
          await put(lib, `ROMs/${con}/${file}`, rom(seed++, con === 'nes'));
          await put(lib, `downloaded_media/${con}/covers/${stem}.png`, await png(stem));
        } else if (LAYOUT === 'bits') {
          // Единая папка с битностью: roms/<битность>/<консоль>, media/<битность>/<консоль>/images.
          const bit = con === 'gba' ? '32bit' : con === 'snes' ? '16bit' : '8bit';
          await put(lib, `roms/${bit}/${con}/${file}`, rom(seed++, con === 'nes'));
          await put(lib, `media/${bit}/${con}/images/${stem}-image.png`, await png(stem));
        } else if (LAYOUT === 'oldskraper') {
          // Старая база: <консоль>/media/images и media/videos. / Old base: <console>/media/images.
          await put(lib, `${con}/${file}`, rom(seed++, con === 'nes'));
          await put(lib, `${con}/media/images/${stem}.png`, await png(stem));
        } else if (LAYOUT === 'single') {
          // Единая папка: roms/<консоль>, media/<консоль>/images. / Single folder.
          await put(lib, `roms/${con}/${file}`, rom(seed++, con === 'nes'));
          await put(lib, `media/${con}/images/${stem}-image.png`, await png(stem));
        }
      }
    }
    return n;
  }, LAYOUT);

  await p.getByRole('button', { name: /^Инструменты/ }).first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-hub-group="library.base"]').first().click();
  await p.waitForTimeout(800);
  await p.locator('[data-hub-window]:not([hidden]) [data-tool="fullScan"]').first().click();
  await p.waitForTimeout(6000);
  if (process.env.DEBUG_SHOT) await p.screenshot({ path: process.env.DEBUG_SHOT });
  await p.mouse.click(20, 980);
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: /^Библиотека/ }).first().click();
  await p.waitForTimeout(2500);
  const res = await p.evaluate(() => {
    const imgs = [...document.querySelectorAll('img')].filter((i) => i.naturalWidth > 0 && /blob:|vfs|fs\/media/.test(i.src));
    return { loaded: imgs.length, srcs: imgs.slice(0, 3).map((i) => i.src.slice(0, 60)) };
  });
  console.log(LAYOUT, 'games', total, 'images shown', res.loaded, JSON.stringify(res.srcs));
  if (SHOT) await p.screenshot({ path: SHOT });
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

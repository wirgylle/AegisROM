// RU: Сквозная проверка мастера первоначальной настройки в режиме «Единая папка» на OPFS.
//     Своя папка OWN: N ромов по консолям, многодисковые PSX (.cue/.bin), медиа рядом с ромами
//     (images/, Skraper media/), BIOS, темы, эмуляторы. Три запуска: 1) всё раскладывается по roms/,
//     media/, bios/, themes/, emuls/; 2) повтор — ничего не копируется заново; 3) один ром изменён —
//     мастер спрашивает «заменить / не трогать / копия», выбирается копия.
//     npx vite --port 5179, затем node scripts/setup-wizard-check.cjs [N] [папка скриншотов]
// EN: End-to-end check of the setup wizard in "Single folder" mode on OPFS: first run, re-run
//     (nothing copied again), and a run with one changed ROM (asks once, "make a copy" chosen).
const { chromium } = require('playwright');
const fs = require('fs');
const N = Number(process.argv[2] || 600);
const OUT = process.argv[3] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('aegisrom_lang', 'ru'); } catch {}
    window.__pick = 'ROOT';
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle(window.__pick, { create: true });
    };
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(1500);

  // Своя папка с ромами. / The own ROM folder.
  const t0 = Date.now();
  await p.evaluate(async (N) => {
    const root = await navigator.storage.getDirectory();
    for (const n of ['ROOT', 'OWN']) { try { await root.removeEntry(n, { recursive: true }); } catch {} }
    const own = await root.getDirectoryHandle('OWN', { create: true });
    const W = ['Alpha', 'Brave', 'Cosmic', 'Dark', 'Eternal', 'Final', 'Golden', 'Hyper', 'Iron', 'Jungle', 'Knight', 'Lunar', 'Mega', 'Night', 'Omega', 'Power', 'Quest', 'Royal', 'Super', 'Turbo'];
    const W2 = ['Racer', 'Fighter', 'Legend', 'Saga', 'Wars', 'Hunter', 'Story', 'Force', 'Strike', 'Kingdom'];
    const consoles = [['nes', '.nes'], ['snes', '.sfc'], ['gba', '.gba'], ['megadrive', '.md'], ['gb', '.gb']];
    const put = async (dir, name, size, seed, head) => {
      const fh = await dir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      const u = new Uint8Array(size);
      if (head) u.set(head);
      for (let i = 16; i < size; i++) u[i] = (i * 31 + seed * 7 + (i >> 5) * seed) & 255;
      u[20] = seed & 255; u[21] = (seed >> 8) & 255; u[22] = (seed >> 16) & 255;
      await w.write(u); await w.close();
    };
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    let seed = 1;
    for (let i = 0; i < N; i++) {
      const [code, ext] = consoles[i % consoles.length];
      const dir = await own.getDirectoryHandle(code, { create: true });
      const title = `${W[i % W.length]} ${W2[Math.floor(i / W.length) % W2.length]} ${Math.floor(i / (W.length * W2.length)) + 1}`;
      const name = `${title} (USA)${ext}`;
      await put(dir, name, 2048, seed++, code === 'nes' ? [0x4e, 0x45, 0x53, 0x1a, 2, 1] : null);
      // Медиа рядом: каждая третья игра — images/, каждая пятая — Skraper media/box2dfront.
      if (i % 3 === 0) {
        const im = await dir.getDirectoryHandle('images', { create: true });
        const fh = await im.getFileHandle(`${title} (USA)-image.png`, { create: true });
        const w = await fh.createWritable(); await w.write(png); await w.close();
      }
      if (i % 5 === 0) {
        const md = await (await dir.getDirectoryHandle('media', { create: true })).getDirectoryHandle('box2dfront', { create: true });
        const fh = await md.getFileHandle(`${title} (USA).png`, { create: true });
        const w = await fh.createWritable(); await w.write(png); await w.close();
      }
    }
    // Многодисковые PSX. / Multi-disc PSX.
    const psx = await own.getDirectoryHandle('psx', { create: true });
    for (const [title, discs] of [['Final Fantasy VIII (World)', 4], ['Metal Gear Solid (World)', 2], ['Tales of Destiny II (World)', 3]]) {
      for (let d = 1; d <= discs; d++) {
        const base = `${title.replace(' (World)', ' (USA)')} (Disc ${d})`;
        await put(psx, `${base}.bin`, 4096, seed++, null);
        const fh = await psx.getFileHandle(`${base}.cue`, { create: true });
        const w = await fh.createWritable();
        await w.write(`FILE "${base}.bin" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\n`);
        await w.close();
      }
    }
    // BIOS. / BIOS.
    const bios = await own.getDirectoryHandle('bios', { create: true });
    await put(bios, 'scph5501.bin', 4096, 999999, null);
    // Темы и эмуляторы. / Themes and emulators.
    const theme = await (await own.getDirectoryHandle('themes', { create: true })).getDirectoryHandle('es-theme-test', { create: true });
    await put(theme, 'theme.xml', 512, 4242, null);
    const emu = await (await own.getDirectoryHandle('Emulators', { create: true })).getDirectoryHandle('ppsspp', { create: true });
    await put(emu, 'ppsspp.exe', 2048, 4343, null);
  }, N);
  console.log('own folder written', Date.now() - t0, 'ms');

  const click = async (re) => { await p.getByRole('button', { name: re }).first().click(); await p.waitForTimeout(400); };

  const runWizard = async (label, answer) => {
    const start = Date.now();
    // Мастер: язык → режим → корень → свои ромы → переименование → итог.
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
    // Ждём конец: в журнале «Библиотека готова» или остановка. / Wait for the end.
    let last = '';
    let lastChange = Date.now();
    for (;;) {
      const txt = await p.evaluate(() => document.body.innerText);
      // Выбор «Что перенести» (PR о переносе из старой базы): берём набор по умолчанию. / Default carry choice.
      if (await p.getByRole('button', { name: /^Перенести: / }).count()) { await p.getByRole('button', { name: /^Перенести: / }).first().click(); await p.waitForTimeout(400); continue; }
      // Вопрос «уже есть в хранилище, но отличаются». / The "already in the storage but different" question.
      if (/Уже есть в хранилище, но отличаются/.test(txt)) {
        console.log(label, 'ASKED:', (txt.match(/Уже есть в хранилище, но отличаются: \d+/) || [''])[0]);
        if (OUT) await p.screenshot({ path: `${OUT}/${label}-ask.png` });
        await p.getByRole('button', { name: new RegExp('^' + (answer || 'Не трогать')) }).first().click();
        await p.waitForTimeout(500);
        continue;
      }
      const done = /Библиотека готова/.test(txt);
      const sig = txt.split('\n').filter((l) => /⏳|✔|%\)|разложено|найдено/.test(l)).slice(0, 4).join(' | ');
      if (sig !== last) { last = sig; lastChange = Date.now(); console.log(label, Math.round((Date.now() - start) / 1000) + 's', sig.slice(0, 300)); }
      if (done) break;
      if (Date.now() - lastChange > 180000) { console.log(label, 'STALLED 180s'); break; }
      await p.waitForTimeout(2000);
    }
    console.log(label, 'total', Math.round((Date.now() - start) / 1000), 's');
  };

  const tree = async () => p.evaluate(async () => {
    const out = {};
    const count = async (dir) => { let n = 0; for await (const e of dir.values()) n += e.kind === 'directory' ? await count(e) : 1; return n; };
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('ROOT');
    for await (const e of root.values()) out[e.name] = e.kind === 'directory' ? await count(e) : 'file';
    // gamelist.xml: сколько игр в каждом. / gamelist.xml: games in each.
    const roms = await root.getDirectoryHandle('roms');
    const gl = {};
    const walk = async (dir, pre) => { for await (const e of dir.values()) { if (e.kind === 'directory') await walk(e, pre + e.name + '/'); else if (e.name === 'gamelist.xml') gl[pre] = ((await (await e.getFile()).text()).match(/<game>/g) || []).length; } };
    await walk(roms, '');
    out.gamelists = gl;
    return out;
  });
  const journal = async () => {
    // Журнал операций. / The operation log.
    const btn = p.locator('button[title*="Журнал"], button[aria-label*="Журнал"]').first();
    if (await btn.count()) { await btn.click(); await p.waitForTimeout(500); }
    const txt = await p.evaluate(() => document.body.innerText);
    await p.evaluate(() => { for (const el of document.querySelectorAll('div')) if (el.scrollHeight > el.clientHeight + 20 && getComputedStyle(el).overflowY !== 'visible') el.scrollTop = el.scrollHeight; });
    await p.waitForTimeout(300);
    if (OUT) await p.screenshot({ path: `${OUT}/journal-${Date.now()}.png` });
    const close = p.getByRole('button', { name: /^Закрыть$/ }).last();
    if (await close.count()) await close.click();
    return txt.split('\n').filter((l) => /✔ (gamelist|Добав|Поиск)|⚠|🖼|↻|🧩|Разбор буфера завершён|^\\[[\\d:]+\\] =|отличаются|оставлен|рядом/.test(l)).slice(-25);
  };

  await runWizard('run1');
  if (OUT) await p.screenshot({ path: `${OUT}/run1.png` });
  console.log('ROOT after run1', JSON.stringify(await tree()));
  console.log((await journal()).join('\n'));

  // Повторный запуск на той же папке: ничего не копируется заново. / Re-run on the same folder: nothing copied again.
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await runWizard('run2');
  if (OUT) await p.screenshot({ path: `${OUT}/run2.png` });
  console.log('ROOT after run2', JSON.stringify(await tree()));
  console.log((await journal()).join('\n'));

  // Третий запуск: один ром в своей папке изменён (другой дамп) — мастер спрашивает, отвечаем «Сделать копию».
  // Third run: one own ROM changed (another dump): the wizard asks, we answer "Make a copy".
  const changed = await p.evaluate(async () => {
    const own = await (await navigator.storage.getDirectory()).getDirectoryHandle('OWN');
    const nes = await own.getDirectoryHandle('nes');
    // Ром, который реально лёг в roms/nes (не дубль 1G1R). / A ROM that really landed in roms/nes.
    const placed = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle('ROOT')).getDirectoryHandle('roms')).getDirectoryHandle('nes');
    let pick = '';
    for await (const e of placed.values()) if (!pick && e.name.endsWith('.nes')) pick = e.name;
    const fh = await nes.getFileHandle(pick);
    const u = new Uint8Array(await (await fh.getFile()).arrayBuffer());
    u[100] ^= 0xff;
    const w = await fh.createWritable(); await w.write(u); await w.close();
    return pick;
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await runWizard('run3', 'Сделать копию');
  console.log('ROOT after run3', JSON.stringify(await tree()));
  const nesFiles = await p.evaluate(async (changed) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('ROOT');
    const nes = await (await root.getDirectoryHandle('roms')).getDirectoryHandle('nes');
    const stem = changed.replace(/\.nes$/, '');
    const out = []; for await (const e of nes.values()) if (e.name.startsWith(stem)) out.push(e.name);
    return out;
  }, changed);
  console.log('changed ROM files in roms/nes:', nesFiles.join(', '));
  console.log((await journal()).join('\n'));
  await b.close();
})();

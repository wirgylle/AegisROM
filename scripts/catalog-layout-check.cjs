// RU: Сквозная проверка схемы папок в мастере («Единая папка», OPFS). Случаи:
//     A) первый запуск «Поколение → Консоль»: ромы и медиа в roms/<битность>/<консоль> и media/<битность>/<консоль>;
//     B) повтор с «По консолям»: мастер предлагает перенести, всё уезжает в roms/<консоль>, media/<консоль>;
//     C) состояние как у Valentin (ромы в roms/<консоль>, медиа в media/Organized/<битность>/<консоль>,
//        пустые roms/Organized/…) + «Поколение → Консоль»: переносится, Organized нет, дублей нет.
//     npx vite --port 5179, затем node scripts/catalog-layout-check.cjs [папка скриншотов]
// EN: End-to-end check of the wizard folder layout (single folder, OPFS): first run by generation,
//     re-run flat (asks to move, everything moves), and Valentin's broken state fixed by a re-run.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || '';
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

  const seedOwn = () => p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for (const n of ['ROOT', 'OWN']) { try { await root.removeEntry(n, { recursive: true }); } catch {} }
    const own = await root.getDirectoryHandle('OWN', { create: true });
    const put = async (dir, name, size, seed, head) => {
      const fh = await dir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      const u = new Uint8Array(size);
      if (head) u.set(head);
      for (let i = 16; i < size; i++) u[i] = (i * 31 + seed * 7) & 255;
      u[20] = seed & 255;
      await w.write(u); await w.close();
    };
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    let seed = 1;
    for (const [code, ext, titles] of [['nes', '.nes', ['Alpha Quest', 'Brave Saga', 'Cosmic Racer']], ['snes', '.sfc', ['Dark Legend', 'Eternal Wars']], ['genesis', '.md', ['Final Strike', 'Golden Axe Test']], ['gba', '.gba', ['Hyper Story']]]) {
      const dir = await own.getDirectoryHandle(code, { create: true });
      for (const title of titles) {
        await put(dir, `${title} (USA)${ext}`, 2048, seed++, code === 'nes' ? [0x4e, 0x45, 0x53, 0x1a, 2, 1] : null);
        const im = await dir.getDirectoryHandle('images', { create: true });
        const fh = await im.getFileHandle(`${title} (USA)-image.png`, { create: true });
        const w = await fh.createWritable(); await w.write(png); await w.close();
      }
    }
  });

  const click = async (re) => { await p.getByRole('button', { name: re }).first().click(); await p.waitForTimeout(400); };

  const runWizard = async (label, mode, relayoutAnswer) => {
    const start = Date.now();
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
    const sel = p.locator('select').filter({ has: p.locator('option[value="r36s_gen_direct"]') }).first();
    await sel.selectOption(mode);
    await p.waitForTimeout(300);
    if (OUT) await p.screenshot({ path: `${OUT}/${label}-root-step.png` });
    await click(/^Далее/);
    await p.evaluate(() => { window.__pick = 'OWN'; });
    await click(/^Выбрать папку/);
    await p.waitForTimeout(500);
    await click(/^Далее/);
    await click(/^Далее|^Пропустить/);
    await click(/Собрать библиотеку/);
    let asked = false;
    for (;;) {
      const txt = await p.evaluate(() => document.body.innerText);
      if (/Папок в другой схеме/.test(txt)) {
        asked = true;
        console.log(label, 'ASKED:', (txt.match(/Папок в другой схеме: \d+/) || [''])[0]);
        if (OUT) await p.screenshot({ path: `${OUT}/${label}-relayout-ask.png` });
        await click(relayoutAnswer === 'no' ? /^Оставить как есть/ : /^Перенести в выбранную схему/);
        continue;
      }
      if (/Уже есть в хранилище, но отличаются/.test(txt)) { await click(/^Не трогать/); continue; }
      if (/Библиотека готова/.test(txt)) break;
      if (Date.now() - start > 180000) { console.log(label, 'TIMEOUT'); break; }
      await p.waitForTimeout(1000);
    }
    if (OUT) await p.screenshot({ path: `${OUT}/${label}-done.png` });
    console.log(label, 'asked relayout:', asked, 'time', Math.round((Date.now() - start) / 1000), 's');
    return asked;
  };

  const tree = () => p.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('ROOT');
    const out = [];
    const walk = async (dir, pre, depth) => {
      for await (const e of dir.values()) {
        if (e.kind === 'directory') await walk(e, pre + e.name + '/', depth + 1);
        else out.push(pre + e.name);
      }
    };
    for (const top of ['roms', 'media']) {
      try { await walk(await root.getDirectoryHandle(top), top + '/', 0); } catch {}
    }
    return out.sort();
  });
  const summarize = (files) => {
    const dirs = {};
    for (const f of files) {
      const d = f.split('/').slice(0, -1).join('/');
      dirs[d] = (dirs[d] || 0) + 1;
    }
    return dirs;
  };
  const expect = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) process.exitCode = 1; };
  const romCount = (files) => files.filter((f) => /\.(nes|sfc|md|gba)$/.test(f)).length;

  // A) Первый запуск по битности. / First run by generation.
  await seedOwn();
  await p.evaluate(() => {
    // Старое значение настройки «по консолям» — как у Valentin до мастера. / Old flat setting.
    const k = Object.keys(localStorage).find((x) => /settings/i.test(x));
    console.log('settings key', k);
  });
  await runWizard('A-gen', 'r36s_gen_direct');
  let f = await tree();
  console.log('A', JSON.stringify(summarize(f), null, 1));
  expect(!f.some((x) => /organized/i.test(x)), 'A: нет Organized / no Organized');
  expect(f.filter((x) => /^roms\/[1-9]_\d+bit[^/]*\/nes\/[^/]+\.nes$/.test(x)).length === 3, 'A: roms/<битность>/nes');
  expect(f.filter((x) => /^media\/[1-9]_\d+bit[^/]*\/nes\/images\/.+-image\.png$/.test(x)).length === 3, 'A: media/<битность>/nes/images');
  expect(!f.some((x) => /^roms\/(nes|snes|genesis|gba)\//.test(x)), 'A: нет roms/<консоль> в корне');
  expect(romCount(f) === 8, 'A: 8 ромов');

  // B) Повтор «по консолям»: перенос. / Re-run flat: relayout.
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  const askedB = await runWizard('B-flat', 'r36s_flat_console', 'yes');
  f = await tree();
  console.log('B', JSON.stringify(summarize(f), null, 1));
  expect(askedB, 'B: мастер спросил про перенос');
  expect(!f.some((x) => /bit/.test(x)), 'B: нет папок битности');
  expect(f.filter((x) => /^roms\/nes\/[^/]+\.nes$/.test(x)).length === 3, 'B: roms/nes');
  expect(f.filter((x) => /^media\/nes\/images\/.+-image\.png$/.test(x)).length === 3, 'B: media/nes/images');
  expect(romCount(f) === 8, 'B: 8 ромов, без дублей');

  // C) Сломанное состояние как у Valentin. / Valentin's broken state.
  await p.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('ROOT');
    const media = await root.getDirectoryHandle('media');
    const roms = await root.getDirectoryHandle('roms');
    const G = { nes: '1_8bit (NES, Famicom, MasterSystem, Atari)', snes: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)', genesis: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)', gba: '3_portable (GB, GBC, GBA, GameGear, Lynx, NeoGeoPocket)' };
    const copyTree = async (src, dst) => {
      for await (const e of src.values()) {
        if (e.kind === 'directory') await copyTree(e, await dst.getDirectoryHandle(e.name, { create: true }));
        else { const w = await (await dst.getFileHandle(e.name, { create: true })).createWritable(); await w.write(await e.getFile()); await w.close(); }
      }
    };
    const org = await media.getDirectoryHandle('Organized', { create: true });
    const rorg = await roms.getDirectoryHandle('Organized', { create: true });
    for (const c of Object.keys(G)) {
      const g = await (await org.getDirectoryHandle(G[c], { create: true })).getDirectoryHandle(c, { create: true });
      await copyTree(await media.getDirectoryHandle(c), g);
      await media.removeEntry(c, { recursive: true });
      await (await rorg.getDirectoryHandle(G[c], { create: true })).getDirectoryHandle(c, { create: true });
    }
  });
  f = await tree();
  console.log('C before', JSON.stringify(summarize(f), null, 1));
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  const askedC = await runWizard('C-gen', 'r36s_gen_direct', 'yes');
  f = await tree();
  console.log('C after', JSON.stringify(summarize(f), null, 1));
  expect(askedC, 'C: мастер спросил про перенос');
  expect(!f.some((x) => /organized/i.test(x)), 'C: нет Organized');
  expect(f.filter((x) => /^roms\/[1-9]_\d+bit[^/]*\/nes\/[^/]+\.nes$/.test(x)).length === 3, 'C: roms/<битность>/nes');
  expect(f.filter((x) => /^media\/[1-9]_\d+bit[^/]*\/nes\/images\/.+-image\.png$/.test(x)).length === 3, 'C: media/<битность>/nes/images');
  expect(romCount(f) === 8, 'C: 8 ромов, без дублей');
  expect(f.filter((x) => /-image\.png$/.test(x)).length === 8, 'C: 8 картинок, без дублей');
  const emptyOrg = await p.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('ROOT');
    const names = [];
    for (const top of ['roms', 'media']) for await (const e of (await root.getDirectoryHandle(top)).values()) names.push(`${top}/${e.name}`);
    return names;
  });
  console.log('top folders:', emptyOrg.join(', '));
  expect(!emptyOrg.some((x) => /organized/i.test(x)), 'C: пустых Organized/ не осталось');
  await b.close();
})();

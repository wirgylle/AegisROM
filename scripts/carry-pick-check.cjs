// RU: Сквозная проверка выбора «Что перенести в новую базу» в мастере («Единая папка», OPFS).
//     Старая база bdrom/<консоль>/media/<вид>/ + hackroms/, patch/, cheats/, сейвы, bios/, themes/.
//     Наборы «+ карты и мануалы», «Только ромы», «Всё найденное», повтор без дублей.
//     npx vite --port 5179, затем node scripts/carry-pick-check.cjs [папка скриншотов]
// EN: End-to-end check of the wizard "What to carry" choice (single folder, OPFS) on an old base
//     with every kind of content: presets, hackroms/patch/cheats placement, re-run without duplicates.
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

  const click = async (re) => { await p.getByRole('button', { name: re }).first().click(); await p.waitForTimeout(400); };

  const runWizard = async (label, mode, relayoutAnswer, pickPreset) => {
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
    let picked = false;
    for (;;) {
      const txtP = await p.evaluate(() => document.body.innerText);
      if (!picked && /Что перенести в новую базу/.test(txtP) && await p.getByRole('button', { name: /^Перенести: / }).count()) {
        picked = true;
        if (OUT) await p.screenshot({ path: `${OUT}/${label}-pick.png` });
        if (pickPreset) await click(new RegExp('^' + pickPreset.replace(/[+]/g, '\\+') + '$'));
        if (OUT) {
          const box = p.locator('[role="dialog"][aria-label="Что перенести в новую базу"]');
          await box.screenshot({ path: `${OUT}/${label}-pick-box.png` });
        }
        console.log(label, 'PICK:', (await p.locator('[role="dialog"][aria-label="Что перенести в новую базу"]').innerText()).replace(/\n+/g, ' | '));
        await click(/^Перенести: /);
        continue;
      }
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
    const walk = async (dir, pre) => {
      for await (const e of dir.values()) {
        if (e.kind === 'directory') await walk(e, pre + e.name + '/');
        else out.push(pre + e.name);
      }
    };
    for (const top of ['roms', 'media', 'bios', 'themes', 'emuls']) {
      try { await walk(await root.getDirectoryHandle(top), top + '/'); } catch {}
    }
    return out.sort();
  });
  const expect = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) process.exitCode = 1; };
  const has = (f, re) => f.some((x) => re.test(x));

  // Старая база как у Valentin: bdrom/<консоль>/ромы + media/<вид>/, hackroms/, patch/, cheats/, сейвы,
  // bios/ и themes/ в корне. / Valentin's old base with every kind of content.
  const seed = () => p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for (const n of ['ROOT', 'OWN']) { try { await root.removeEntry(n, { recursive: true }); } catch {} }
    const own = await root.getDirectoryHandle('OWN', { create: true });
    const dirOf = async (path) => { let d = own; for (const s of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(s, { create: true }); return d; };
    const write = async (path, u) => {
      const parts = path.split('/'); const name = parts.pop();
      const w = await (await (await dirOf(parts.join('/'))).getFileHandle(name, { create: true })).createWritable(); await w.write(u); await w.close();
    };
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
    const pdf = new TextEncoder().encode('%PDF-1.4 manual');
    let seedN = 70;
    const rom = (head) => { const u = new Uint8Array(4096); if (head) u.set(head); for (let i = 16; i < u.length; i++) u[i] = (i * 17 + seedN * 3) & 255; u[20] = seedN++ & 255; return u; };
    for (const [code, ext, titles] of [['nes', '.nes', ['Alpha Quest', 'Brave Saga']], ['snes', '.sfc', ['Dark Legend', 'Eternal Wars']], ['genesis', '.md', ['Final Strike']]]) {
      for (const title of titles) {
        const n = `${title} (USA)`;
        await write(`${code}/${n}${ext}`, rom(code === 'nes' ? [0x4e, 0x45, 0x53, 0x1a, 2, 1] : null));
        await write(`${code}/media/images/${n}.png`, png);
        await write(`${code}/media/videos/${n}.mp4`, mp4);
        await write(`${code}/media/maps/${n}.png`, png);
        await write(`${code}/media/manuals/${n}.pdf`, pdf);
        await write(`${code}/media/fanart/${n}.jpg`, png);
        await write(`${code}/media/box3d/${n}.png`, png);
        await write(`${code}/media/steamgrid/${n}.png`, png);
      }
    }
    await write('snes/hackroms/Dark Legend (USA) [T-Rus].sfc', rom(null));
    await write('snes/patch/Dark Legend (USA).ips', new TextEncoder().encode('PATCH\0\0\0EOF'));
    await write('snes/cheats/Dark Legend (USA).cht', new TextEncoder().encode('cheats = 0'));
    await write('snes/Dark Legend (USA).srm', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
    await write('bios/scph1001.bin', new Uint8Array([5, 5, 5, 5]));
    await write('themes/carbon/theme.xml', new TextEncoder().encode('<theme/>'));
    await write('snes/readme.nfo', new TextEncoder().encode('nfo'));
  });

  // 1) «+ карты и мануалы»: обложки, видео, фоны, карты, мануалы есть; хаков, патчей, читов, сейвов, BIOS нет.
  await seed();
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await runWizard('1-docs', 'r36s_gen_direct', 'yes', '+ карты и мануалы');
  let f = await tree();
  console.log('1', f.join('\n'));
  const MD = /^media\/[1-9]_[^/]+\/(nes|snes|genesis)\//;
  expect(f.filter((x) => /\.(nes|sfc|md)$/.test(x) && x.startsWith('roms/')).length === 5, '1: 5 ромов');
  expect(f.filter((x) => MD.test(x) && /images\/.+-image\.png$/.test(x)).length === 5, '1: 5 обложек');
  expect(f.filter((x) => MD.test(x) && /videos\/.+-video\.mp4$/.test(x)).length === 5, '1: 5 видео');
  expect(f.filter((x) => MD.test(x) && /images\/.+-map\.png$/.test(x)).length === 5, '1: 5 карт');
  expect(f.filter((x) => MD.test(x) && /manuals\/[^/]+\.pdf$/.test(x)).length === 5, '1: 5 мануалов');
  expect(f.filter((x) => MD.test(x) && /images\/.+-fanart\.jpg$/.test(x)).length === 5, '1: 5 фонов');
  expect(f.filter((x) => MD.test(x) && /images\/.+-box3d\.png$/.test(x)).length === 5, '1: 5 3D-коробок');
  expect(f.filter((x) => MD.test(x) && /images\/.+-steamgrid\.png$/.test(x)).length === 5, '1: 5 steamgrid');
  expect(!has(f, /hackroms\//), '1: хаков нет');
  expect(!has(f, /\/patch\//), '1: патчей нет');
  expect(!has(f, /\/cheats\//), '1: читов нет');
  expect(!has(f, /\.srm$/), '1: сейвов нет');
  expect(!has(f, /^bios\/.+\.bin$/), '1: BIOS нет');
  expect(!has(f, /theme\.xml$/), '1: тем нет');

  // 2) «Только ромы»: медиа нет совсем.
  await seed();
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await runWizard('2-roms', 'r36s_gen_direct', 'yes', 'Только ромы');
  f = await tree();
  expect(f.filter((x) => /\.(nes|sfc|md)$/.test(x) && x.startsWith('roms/')).length === 5, '2: 5 ромов');
  expect(!has(f, /^media\/.+\.(png|jpg|mp4|pdf)$/), '2: медиа нет');

  // 3) «Всё найденное»: хак в hackroms/, патч в patch/, чит в cheats/, сейв рядом с ромом, BIOS, темы.
  await seed();
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await runWizard('3-all', 'r36s_gen_direct', 'yes', null);
  f = await tree();
  console.log('3', f.filter((x) => !/^media\//.test(x)).join('\n'));
  expect(has(f, /^roms\/[1-9]_[^/]+\/snes\/hackroms\/[^/]+\.sfc$/), '3: хак в roms/<битность>/snes/hackroms/');
  expect(has(f, /^roms\/[1-9]_[^/]+\/snes\/patch\/Dark Legend \(USA\)\.ips$/), '3: патч в roms/<битность>/snes/patch/');
  expect(has(f, /^roms\/[1-9]_[^/]+\/snes\/cheats\/Dark Legend \(USA\)\.cht$/), '3: чит в roms/<битность>/snes/cheats/');
  expect(has(f, /^roms\/[1-9]_[^/]+\/snes\/Dark Legend.*\.srm$/), '3: сейв рядом с ромом');
  expect(has(f, /^bios\/.*scph1001\.bin$/), '3: BIOS в bios/');
  expect(has(f, /^themes\/carbon\/theme\.xml$/), '3: тема в themes/');
  expect(!has(f, /readme\.nfo/), '3: прочее не переносится');
  const n3 = f.length;

  // 4) Повтор «Всё» на тот же корень: без дублей.
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await runWizard('4-rerun', 'r36s_gen_direct', 'yes', null);
  f = await tree();
  expect(f.length === n3, `4: повтор без дублей (${n3} → ${f.length})`);
  await b.close();
})();

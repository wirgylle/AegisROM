// RU: Сквозная проверка «Разбор доп. файлов» («Единая папка», OPFS). Мастер переносит только ромы,
//     потом инструмент разбирает старую папку: медиа всех видов, сейвы, патчи, читы, хаки, BIOS,
//     gamelist.xml с номерными картинками, неоднозначные и неизвестные файлы, повтор и перенос.
//     npx vite --port 5179, затем node scripts/extras-sort-check.cjs [папка скриншотов]
// EN: End-to-end check of the Extras sort tool (single folder, OPFS).
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('aegisrom_lang', localStorage.getItem('extras_check_en') ? 'en' : 'ru'); } catch {}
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
    for (const top of ['roms', 'media', 'bios']) {
      try { await walk(await root.getDirectoryHandle(top), top + '/'); } catch {}
    }
    return out.sort();
  });
  const oldTree = () => p.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('OLD');
    const out = [];
    const walk = async (dir, pre) => { for await (const e of dir.values()) { if (e.kind === 'directory') await walk(e, pre + e.name + '/'); else out.push(pre + e.name); } };
    await walk(root, '');
    return out.sort();
  });
  const expect = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) process.exitCode = 1; };
  const has = (f, re) => f.some((x) => re.test(x));

  const seed = (onlyOld) => p.evaluate(async (onlyOld) => {
    const root = await navigator.storage.getDirectory();
    for (const n of onlyOld ? ['OLD'] : ['ROOT', 'OWN', 'OLD']) { try { await root.removeEntry(n, { recursive: true }); } catch {} }
    const mk = async (top, path, u) => {
      let d = await root.getDirectoryHandle(top, { create: true });
      const parts = path.split('/'); const name = parts.pop();
      for (const s of parts) d = await d.getDirectoryHandle(s, { create: true });
      const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(u); await w.close();
    };
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const pdf = new TextEncoder().encode('%PDF-1.4 manual');
    const mp4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
    let seedN = 70;
    const rom = (head) => { const u = new Uint8Array(4096); if (head) u.set(head); for (let i = 16; i < u.length; i++) u[i] = (i * 17 + seedN * 3) & 255; u[20] = seedN++ & 255; return u; };
    for (const [code, ext, titles] of [['nes', '.nes', ['Alpha Quest', 'Brave Saga']], ['snes', '.sfc', ['Dark Legend', 'Aladdin']], ['genesis', '.md', ['Aladdin']]]) {
      for (const title of titles) {
        const n = `${title} (USA)`;
        if (!onlyOld) await mk('OWN', `${code}/${n}${ext}`, rom(code === 'nes' ? [0x4e, 0x45, 0x53, 0x1a, 2, 1] : null));
        // Старое место: медиа Skraper всех видов. / Old place: Skraper media of every kind.
        await mk('OLD', `${code}/media/images/${n}.png`, png);
        await mk('OLD', `${code}/media/maps/${n}.png`, png);
        await mk('OLD', `${code}/media/manuals/${n}.pdf`, pdf);
        await mk('OLD', `${code}/media/fanart/${n}.jpg`, png);
        await mk('OLD', `${code}/media/support/${n}.png`, png);
        await mk('OLD', `${code}/media/videos/${n}.mp4`, mp4);
      }
    }
    await mk('OLD', 'snes/hackroms/Dark Legend (USA) [T-Rus].sfc', rom(null));
    await mk('OLD', 'snes/patch/Dark Legend (USA) [T-Rus].ips', new TextEncoder().encode('PATCH\0\0\0EOF'));
    await mk('OLD', 'snes/cheats/Dark Legend (USA).cht', new TextEncoder().encode('cheats = 0'));
    await mk('OLD', 'snes/Dark Legend (USA).srm', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
    await mk('OLD', 'nes/media/screenshot/0001.png', png);
    await mk('OLD', 'nes/gamelist.xml', new TextEncoder().encode('<gameList><game><path>./Brave Saga (USA).nes</path><name>Brave Saga</name><thumbnail>./media/screenshot/0001.png</thumbnail></game></gameList>'));
    await mk('OLD', 'images/Aladdin (USA).png', png);
    await mk('OLD', 'bios/scph1001.bin', new Uint8Array([5, 5, 5, 5]));
    await mk('OLD', 'snes/readme.nfo', new TextEncoder().encode('nfo'));
    await mk('OLD', 'snes/Zelda Unknown (USA).sfc', rom(null));
  }, onlyOld);
  await seed(false);
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(1500);
  await runWizard('0-wizard', 'r36s_gen_direct', 'yes', 'Только ромы');
  let f = await tree();
  expect(f.filter((x) => /\.(nes|sfc|md)$/.test(x)).length === 5, 'мастер: 5 ромов, медиа нет');

  // Инструменты → Медиа → «Разбор доп. файлов». / Tools → Media → Extras sort.
  for (const re of [/^Закрыть$/, /^Открыть библиотеку$/, /^Скрыть$/, /^Закрыть тур$/]) { if (await p.getByRole('button', { name: re }).count()) await click(re); }
  const win = () => p.locator('[data-hub-window]:visible').first();
  await p.getByRole('button', { name: /^Инструменты$/ }).first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-group="media"], button:has-text("Медиа")').first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-hub-tab="extrasSort"]:visible').first().click();
  await p.waitForTimeout(600);
  await p.evaluate(() => { window.__pick = 'OLD'; });
  await click(/^Выбрать папку…$/);
  await p.getByTestId('extras-plan').click();
  await p.getByTestId('extras-table').waitFor({ timeout: 30000 });
  await p.waitForTimeout(500);
  const panel = p.getByTestId('extras-sort');
  console.log('TABLE:', (await p.getByTestId('extras-table').innerText()).replace(/\n+/g, ' | '));
  if (OUT) await win().screenshot({ path: `${OUT}/extras-plan-ru.png` });
  await p.getByRole('button', { name: /^Без пары/ }).click();
  await p.waitForTimeout(300);
  const miss = await p.getByTestId('extras-list').innerText();
  console.log('MISS:', miss.replace(/\n+/g, ' | '));
  expect(/images\/Aladdin \(USA\)\.png → .*нескольких консолях/.test(miss), 'Aladdin без папки консоли — неоднозначно');
  expect(/readme\.nfo → неизвестный/.test(miss), 'readme.nfo — неизвестный вид');
  expect(/Zelda Unknown \(USA\)\.sfc → это ром/.test(miss), 'ром — отправлен в «Разбор буфера»');
  if (OUT) await win().screenshot({ path: `${OUT}/extras-miss-ru.png` });
  await p.getByRole('button', { name: /^Куда ляжет/ }).click();
  await p.getByTestId('extras-apply').click();
  await p.getByTestId('extras-result').waitFor({ timeout: 30000 });
  console.log('RESULT:', await p.getByTestId('extras-result').innerText());
  f = await tree();
  console.log(f.join('\n'));
  const MD = /^media\/[1-9]_[^/]+\/(nes|snes|genesis)\//;
  expect(f.filter((x) => MD.test(x) && /images\/.+-mix\.png$/.test(x)).length === 5, '5 миксов (media/images)');
  expect(f.filter((x) => MD.test(x) && /images\/.+-map\.png$/.test(x)).length === 5, '5 карт');
  expect(f.filter((x) => MD.test(x) && /manuals\/[^/]+\.pdf$/.test(x)).length === 5, '5 мануалов');
  expect(f.filter((x) => MD.test(x) && /images\/.+-fanart\.jpg$/.test(x)).length === 5, '5 фонов');
  expect(f.filter((x) => MD.test(x) && /images\/.+-cartridge\.png$/.test(x)).length === 5, '5 картриджей');
  expect(f.filter((x) => MD.test(x) && /videos\/.+-video\.mp4$/.test(x)).length === 5, '5 видео');
  expect(has(f, /^media\/[^/]+\/nes\/images\/Brave Saga.*-thumb\.png$/), 'номерной скриншот по gamelist.xml → Brave Saga');
  expect(has(f, /^roms\/[^/]+\/snes\/hackroms\/Dark Legend \(USA\) \[T-Rus\]\.sfc$/), 'хак в hackroms/');
  expect(has(f, /^roms\/[^/]+\/snes\/patch\/Dark Legend \(USA\) \[T-Rus\]\.ips$/), 'патч в patch/');
  expect(has(f, /^roms\/[^/]+\/snes\/cheats\/Dark Legend \(USA\)\.cht$/), 'чит в cheats/');
  expect(has(f, /^roms\/[^/]+\/snes\/Dark Legend.*\.srm$/), 'сейв рядом с ромом');
  expect(has(f, /^bios\/scph1001\.bin$/), 'BIOS в bios/');
  if (OUT) await win().screenshot({ path: `${OUT}/extras-done-ru.png` });

  // Повтор с переносом: всё уже на месте, источник пустеет. / Re-run with move: all in place, the source empties.
  const n1 = f.length;
  await p.getByTestId('extras-plan').click();
  await p.waitForTimeout(1500);
  console.log('TABLE2:', (await p.getByTestId('extras-table').innerText()).replace(/\n+/g, ' | '));
  await p.getByText(/^Перенести \(удалить/).click();
  await p.getByTestId('extras-apply').click();
  await p.getByTestId('extras-result').waitFor({ timeout: 30000 });
  await p.waitForTimeout(500);
  console.log('RESULT2:', await p.getByTestId('extras-result').innerText());
  f = await tree();
  expect(f.length === n1, `повтор без дублей (${n1} → ${f.length})`);
  const left = await oldTree();
  console.log('OLD LEFT:', left.join(', '));
  expect(left.every((x) => /gamelist\.xml|Aladdin \(USA\)\.png$|readme\.nfo|Zelda Unknown/.test(x)), 'в источнике остались только файлы без пары');

  // EN после перезапуска: ромы берутся из базы без скана. / EN after a restart: ROMs come from the database.
  await seed(true);
  await p.evaluate(() => { try { localStorage.setItem('extras_check_en', '1'); } catch {} });
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(2000);
  for (const re of [/^Close$/, /^Hide$/, /^Close tour$/]) { if (await p.getByRole('button', { name: re }).count()) await click(re); }
  await p.getByRole('button', { name: /^Tools$/ }).first().click({ timeout: 5000 });
  await p.waitForTimeout(600);
  await p.locator('button:has-text("Media")').first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-hub-tab="extrasSort"]:visible').first().click();
  await p.evaluate(() => { window.__pick = 'OLD'; });
  await click(/^Choose folder…$/);
  await p.getByTestId('extras-plan').click();
  await p.getByTestId('extras-table').waitFor({ timeout: 30000 });
  await p.waitForTimeout(500);
  const tEn = await p.getByTestId('extras-table').innerText();
  console.log('EN TABLE:', tEn.replace(/\n+/g, ' | '));
  expect(/Maps\s+5 · 60 B\s+5\s+5/.test(tEn), 'EN: после перезапуска ромы из базы, всё уже на месте');
  if (OUT) await win().screenshot({ path: `${OUT}/extras-plan-en.png` });
  await b.close();
})();

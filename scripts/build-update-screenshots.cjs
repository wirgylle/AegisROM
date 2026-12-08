// RU: Сквозная проверка и скриншоты «Обновить из библиотеки». Библиотека и флешка — папки OPFS:
//     скан библиотеки → выгрузка сборки → библиотека меняется (новый ром, другая версия и имя,
//     новое описание и картинка, с флешки пропал файл) → план → применение → повторная проверка.
//     npm run dev:api и npx vite --port 5179, затем node scripts/build-update-screenshots.cjs [папка] [ru|en]
// EN: End-to-end check and screenshots of "Update from library". The library and the card are OPFS
//     folders: scan → export → the library changes → plan → apply → second check.
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'docs/screenshots';
const lang = process.argv[3] || 'ru';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((lang) => {
    try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', lang); } catch {}
    window.__pick = 'LIB';
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle(window.__pick, { create: true });
    };
  }, lang);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(2500);

  const writeFiles = async (files) => p.evaluate(async (files) => {
    const root = await navigator.storage.getDirectory();
    for (const [path, content] of Object.entries(files)) {
      const parts = path.split('/');
      let dir = root;
      for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
      const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
      const w = await fh.createWritable();
      if (typeof content === 'string') await w.write(content);
      else { const u = new Uint8Array(content.size); u.set([0x4e,0x45,0x53,0x1a,2,1]); for (let i=16;i<u.length;i++) u[i]=(i*content.seed)&255; await w.write(u); }
      await w.close();
    }
  }, files);
  const listTree = async (name) => p.evaluate(async (name) => {
    const out = [];
    const walk = async (dir, pre) => { for await (const e of dir.values()) { if (e.kind === 'directory') await walk(e, pre + e.name + '/'); else out.push(pre + e.name + ' ' + (await e.getFile()).size); } };
    const root = await navigator.storage.getDirectory();
    await walk(await root.getDirectoryHandle(name), '');
    return out.sort();
  }, name);
  const readText = async (path) => p.evaluate(async (path) => {
    const parts = path.split('/'); let dir = await navigator.storage.getDirectory();
    for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
    return (await (await dir.getFileHandle(parts[parts.length - 1])).getFile()).text();
  }, path);
  const png = (txt) => txt; // содержимое картинок не важно / image content does not matter

  await p.evaluate(async () => { const r = await navigator.storage.getDirectory(); for (const n of ['LIB','EASYROMS']) { try { await r.removeEntry(n, { recursive: true }); } catch {} } });
  await writeFiles({
    'LIB/nes/Contra (USA).nes': { size: 131088, seed: 3 },
    'LIB/nes/Jackal (USA).nes': { size: 131088, seed: 5 },
    'LIB/nes/Gradius (USA).nes': { size: 65552, seed: 7 },
    'LIB/nes/images/Contra (USA)-image.png': png('contra-image-v1'),
    'LIB/nes/gamelist.xml': '<?xml version="1.0"?>\n<gameList>\n<game><path>./Contra (USA).nes</path><name>Contra</name><desc>Old description</desc><developer>Konami</developer><image>./images/Contra (USA)-image.png</image></game>\n<game><path>./Jackal (USA).nes</path><name>Jackal</name><desc>Jeep game</desc></game>\n</gameList>\n',
  });

  const click = async (re) => { await p.getByRole('button', { name: re }).first().click(); await p.waitForTimeout(600); };
  const scan = async () => {
    await click(lang === 'ru' ? /^Инструменты/ : /^Tools/);
    await p.evaluate(() => { window.__pick = 'LIB'; });
    // Кнопка может быть в свёрнутой карточке инструментов. / The button may sit in a collapsed tool card.
    await p.locator('[data-tool="fullScan"]').first().evaluate((el) => el.click());
    await p.waitForTimeout(6000);
  };
  await scan();

  // Сборка: в очередь все игры NES, выгрузка в EASYROMS.
  await click(lang === 'ru' ? /^Сборки/ : /^Builds/);
  await click(lang === 'ru' ? /^2\. Собрать свою/ : /^2\./);
  // Кнопки «Очистить» в новых версиях может не быть (очередь пуста в новом профиле). / "Clear" may be absent (the queue is empty in a fresh profile).
  const clearBtn = p.getByRole('button', { name: lang === 'ru' ? /^Очистить$/ : /^Clear$/ }).first();
  if (await clearBtn.count()) await clearBtn.click();
  const addGame = async (title) => {
    const row = p.locator('div,tr,li').filter({ hasText: title }).filter({ has: p.getByRole('button', { name: /Добавить|Add/ }) }).last();
    await row.getByRole('button', { name: /Добавить|Add/ }).first().click();
    await p.waitForTimeout(300);
  };
  await addGame(/Contra(?!:)/);
  await addGame('Jackal');
  await addGame('Gradius');
  await click(lang === 'ru' ? /^3\. Конвертер/ : /^3\./);
  // профиль ArkOS по умолчанию? показать
  await click(lang === 'ru' ? /сконвертировать и выгрузить/ : /Convert & Export/i);
  await p.waitForTimeout(800);
  await p.evaluate(() => { window.__pick = 'EASYROMS'; });
  await click(lang === 'ru' ? /Выбрать папку и начать/ : /Choose folder and start/);
  await p.waitForTimeout(6000);

  // --- Библиотека изменилась после записи / The library changed after writing ---
  await p.evaluate(async () => {
    const r = await navigator.storage.getDirectory();
    // Папка EASYROMS — сам раздел флешки: консоли прямо в ней. / EASYROMS is the card partition: consoles sit right in it.
    const nes = await (await r.getDirectoryHandle('EASYROMS')).getDirectoryHandle('nes');
    await nes.removeEntry('Gradius.nes');
  });
  await writeFiles({
    'LIB/nes/Battletoads (USA).nes': { size: 262160, seed: 11 },
    'LIB/nes/Jackal (USA).nes': { size: 131088, seed: 13 },
    'LIB/nes/images/Contra (USA)-image.png': png('contra-image-version-2'),
    'LIB/nes/images/Gradius (USA)-image.png': png('gradius'),
    'LIB/nes/gamelist.xml': '<?xml version="1.0"?>\n<gameList>\n<game><path>./Contra (USA).nes</path><name>Contra</name><desc>New description from the scraper</desc><developer>Konami</developer><genre>Run and gun</genre><image>./images/Contra (USA)-image.png</image></game>\n<game><path>./Jackal (USA).nes</path><name>Jackal Rus Edition</name><desc>Jeep game</desc></game>\n<game><path>./Battletoads (USA).nes</path><name>Battletoads</name><desc>Toads</desc></game>\n</gameList>\n',
  });
  await scan();
  await click(lang === 'ru' ? /^Сборки/ : /^Builds/);
  await click(lang === 'ru' ? /^4\. Мои сборки/ : /^4\./);
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/build-update-card-${lang}.png` });
  await click(lang === 'ru' ? /Обновить из библиотеки/ : /Update from library/);
  await p.waitForSelector('[data-modal="build-update"]');
  await p.waitForTimeout(300);
  await p.locator('[data-modal="build-update"] > div').screenshot({ path: `${OUT}/build-update-pick-${lang}.png` });
  await p.evaluate(() => { window.__pick = 'EASYROMS'; });
  await click(lang === 'ru' ? /Выбрать папку сборки/ : /Pick the build folder/);
  await p.waitForSelector('[data-modal="build-update"] [data-group]', { timeout: 20000 });
  await p.waitForTimeout(500);
  const refreshGroup = p.locator('[data-modal="build-update"] [data-group="refresh"] button').first();
  if (await refreshGroup.count()) await refreshGroup.click();
  await p.waitForTimeout(300);
  await p.locator('[data-modal="build-update"] > div').screenshot({ path: `${OUT}/build-update-plan-${lang}.png` });
  await click(lang === 'ru' ? /^Применить$/ : /^Apply$/);
  await p.waitForTimeout(6000);
  const after = await listTree('EASYROMS');
  console.log('CARD after update:\n' + after.join('\n'));
  const gl = await readText('EASYROMS/nes/gamelist.xml');
  const check = (ok, what) => { console.log(ok ? 'OK  ' : 'FAIL', what); if (!ok) process.exitCode = 1; };
  const has = (name) => after.some((l) => l.startsWith(`nes/${name} `));
  check(!after.some((l) => l.startsWith('EASYROMS/')), 'нет вложенной EASYROMS / no nested EASYROMS');
  check(has('Battletoads.nes'), 'новый ром добавлен / new ROM added');
  check(has('Jackal Edition.nes') && !has('Jackal.nes'), 'другая версия записана, старая удалена / new edition written, old removed');
  check(has('Gradius.nes'), 'пропавший файл записан / missing file written');
  check(gl.includes('New description from the scraper') && gl.includes('Run and gun'), 'описание обновлено / description updated');
  check(!gl.includes('<path>./Jackal.nes</path>'), 'старая запись gamelist убрана / old gamelist entry dropped');
  check(after.some((l) => l === 'nes/images/Contra-image.png 22'), 'картинка обновлена / image updated');
  const man = JSON.parse(await readText('EASYROMS/aegisrom_build_manifest.json'));
  check(man.items.length === 4 && man.totalGames === 4, 'манифест: 4 игры / manifest: 4 games');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('aegisrom_v5_saved_builds') || '[]'));
  check(saved[0]?.items?.length === 4 && saved[0].items[0].targetPath.endsWith('Jackal Edition.nes'), 'сохранённая сборка обновлена на месте / saved build updated in place');
  // Повторная проверка: обновлять нечего. / Second check: nothing to update.
  await click(lang === 'ru' ? /Обновить из библиотеки/ : /Update from library/);
  await p.waitForSelector('[data-modal="build-update"]');
  await click(lang === 'ru' ? /Выбрать папку сборки/ : /Pick the build folder/);
  await p.waitForTimeout(2500);
  const recheck = await p.locator('[data-modal="build-update"]').innerText();
  check(/Обновлять нечего|Nothing to update/.test(recheck), 'повторная проверка: обновлять нечего / second check: nothing to update');
  await p.locator('[data-modal="build-update"] > div').screenshot({ path: `${OUT}/build-update-done-${lang}.png` });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });

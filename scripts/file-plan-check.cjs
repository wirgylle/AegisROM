// RU: Проверка окна «Что изменится» перед 1G1R и раскладкой по папкам на папках OPFS.
//     Пока не нажато подтверждение, файлы на диске не меняются; отмена ничего не трогает.
//     npx vite --port 5179, затем node scripts/file-plan-check.cjs [папка скриншотов] [ru|en]
// EN: Check of the "What will change" window before 1G1R and sorting on OPFS folders.
//     Files on disk do not change until confirmed; cancel touches nothing.
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'docs/screenshots/file-plan';
const lang = process.argv[3] || 'ru';
const fs = require('fs');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((lang) => {
    try { localStorage.setItem('aegisrom_setup_v1', '2026-11-20'); localStorage.setItem('aegisrom_lang', lang); } catch {}
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle('LIB', { create: true });
    };
  }, lang);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(2500);

  const check = (ok, what) => { console.log(ok ? 'OK  ' : 'FAIL', what); if (!ok) process.exitCode = 1; };
  const listTree = async () => p.evaluate(async () => {
    const out = [];
    const walk = async (dir, pre) => { for await (const e of dir.values()) { if (e.kind === 'directory') await walk(e, pre + e.name + '/'); else out.push(pre + e.name); } };
    const root = await navigator.storage.getDirectory();
    await walk(await root.getDirectoryHandle('LIB'), '');
    return out.sort();
  });

  await p.evaluate(async () => {
    const r = await navigator.storage.getDirectory();
    try { await r.removeEntry('LIB', { recursive: true }); } catch {}
    const files = {
      'nes/Alpha Quest (USA).nes': 1,
      'nes/Alpha Quest (Europe).nes': 1, // тот же CRC / same CRC
      'nes/Beta Racer (USA).nes': 2,
      'nes/Beta Racer (Japan).nes': 3, // то же название / same title
      'nes/Gamma Legend (USA).nes': 4,
      'Delta Quest (USA).nes': 5, // не в папке консоли / not in a console folder
      'Delta Quest (Europe).nes': 5, // её дубль / its duplicate
    };
    for (const [path, seed] of Object.entries(files)) {
      const parts = path.split('/');
      let dir = await r.getDirectoryHandle('LIB', { create: true });
      for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
      const w = await (await dir.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
      const u = new Uint8Array(40976); u.set([0x4e, 0x45, 0x53, 0x1a, 2, 1]); for (let i = 16; i < u.length; i++) u[i] = (i * seed + seed) & 255;
      await w.write(u); await w.close();
    }
  });
  const before = await listTree();

  await p.getByRole('button', { name: lang === 'ru' ? /^Инструменты/ : /^Tools/ }).first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-tool="fullScan"]').first().evaluate((el) => el.click());
  await p.waitForTimeout(5000);

  // 1G1R: найти, показать, отменить. / 1G1R: find, show, cancel.
  await p.locator('[data-hub-group$=".order"]').first().click();
  await p.waitForTimeout(400);
  await p.locator('[data-hub-tab="g1r"]').first().click().catch(() => {});
  await p.locator('[data-hub-window="g1r"] [data-tool="g1r"]').first().click();
  await p.waitForTimeout(600);
  // Окно области (если есть): запускаем на всё. / Scope window (if any): run on everything.
  const run = p.getByRole('button', { name: lang === 'ru' ? /Запустить/ : /^Run/ });
  if (await run.count()) { await run.last().click(); }
  await p.waitForSelector('[data-modal="file-plan"]', { timeout: 15000 });
  await p.waitForTimeout(300);
  const g1rText = await p.locator('[data-modal="file-plan"]').innerText();
  console.log('g1r plan:', g1rText.replace(/\n+/g, ' | ').slice(0, 600));
  check(/Alpha Quest/.test(g1rText) && /Beta Racer/.test(g1rText), 'в списке оба дубля / both duplicates listed');
  await p.locator('[data-modal="file-plan"] > div').screenshot({ path: `${OUT}/g1r-plan-${lang}.png` });
  await p.locator('[data-plan="keep-backup"]').uncheck();
  await p.waitForTimeout(200);
  await p.locator('[data-modal="file-plan"] > div').screenshot({ path: `${OUT}/g1r-plan-delete-${lang}.png` });
  await p.getByRole('button', { name: lang === 'ru' ? /^Отмена$/ : /^Cancel$/ }).last().click();
  await p.waitForTimeout(800);
  check(JSON.stringify(await listTree()) === JSON.stringify(before), 'отмена 1G1R: файлы не тронуты / 1G1R cancel: files untouched');

  // 1G1R с подтверждением: дубли уходят в _Duplicates_1G1R. / Confirmed: duplicates go to _Duplicates_1G1R.
  await p.locator('[data-hub-window="g1r"] [data-tool="g1r"]').first().click();
  await p.waitForTimeout(600);
  if (await run.count()) { await run.last().click(); }
  await p.waitForSelector('[data-modal="file-plan"]');
  await p.locator('[data-plan="confirm"]').click();
  await p.waitForTimeout(4000);
  const afterG1R = await listTree();
  console.log('after 1G1R:', afterG1R.join(', '));
  check(afterG1R.filter((f) => f.startsWith('_Duplicates_1G1R/')).length === 3, 'три дубля в резервной папке / three duplicates in the backup folder');

  // Раскладка: окно плана, отмена. / Sorting: plan window, cancel.
  // Окно 1G1R ещё открыто: переходим на соседнюю вкладку. / The 1G1R window is still open: switch tab.
  await p.locator('[data-hub-window="g1r"] [data-hub-tab="sortRules"]').first().click();
  await p.waitForTimeout(300);
  await p.locator('[data-hub-window="sortRules"]').screenshot({ path: `${OUT}/sort-window-${lang}.png` });
  const beforeSort = await listTree();
  await p.locator('[data-hub-window="sortRules"] [data-tool="applySort"]').click();
  await p.waitForSelector('[data-modal="file-plan"]', { timeout: 15000 });
  await p.waitForTimeout(300);
  console.log('sort plan:', (await p.locator('[data-modal="file-plan"]').innerText()).replace(/\n+/g, ' | ').slice(0, 600));
  await p.locator('[data-modal="file-plan"] details summary').click().catch(() => {});
  await p.waitForTimeout(200);
  await p.locator('[data-modal="file-plan"] > div').screenshot({ path: `${OUT}/sort-plan-${lang}.png` });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(800);
  check(JSON.stringify(await listTree()) === JSON.stringify(beforeSort), 'отмена раскладки: файлы не тронуты / sort cancel: files untouched');

  // Раскладка с подтверждением. / Sorting confirmed.
  await p.locator('[data-hub-window="sortRules"] [data-tool="applySort"]').click();
  await p.waitForSelector('[data-modal="file-plan"]', { timeout: 15000 });
  await p.locator('[data-plan="confirm"]').click();
  await p.waitForTimeout(6000);
  const afterSort = await listTree();
  console.log('after sort:', afterSort.join(', '));
  check(!afterSort.includes('Delta Quest (USA).nes') && afterSort.some((f) => /\/Delta Quest/.test(f)), 'файл из корня перенесён в папку консоли / root file moved into a console folder');
  await b.close();
})();

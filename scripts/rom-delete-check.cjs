// RU: Сквозная проверка удаления игр на папках OPFS. Библиотека из NES-игр с медиа, сохранениями,
//     копией и патчем; рядом «Contra (USA)», чьи файлы трогать нельзя. Правая панель → «Удалить
//     насовсем»: файлы игры удалены, чужие на месте, запись ушла из базы. Редактор → отметить все →
//     «Убрать только из базы»: файлы не тронуты. Делает скриншоты окна.
//     npx vite --port 5179, затем node scripts/rom-delete-check.cjs [папка скриншотов] [ru|en]
// EN: End-to-end check of deleting games on OPFS folders. A NES library with media, saves, a copy
//     and a patch; "Contra (USA)" next to it must stay untouched. Right panel → "Delete for good":
//     the game's files are gone, the others stay, the record leaves the database. Editor → check all →
//     "Remove from the library only": files untouched. Takes screenshots of the window.
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'docs/screenshots/rom-delete';
const lang = process.argv[3] || 'ru';
const fs = require('fs');
fs.mkdirSync(OUT, { recursive: true });
const RU = lang === 'ru';

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((lang) => {
    try {
      localStorage.setItem('aegisrom_setup_v1', '2026-11-20');
      localStorage.setItem('aegisrom_lang', lang);
    } catch {}
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('LIB', { create: true });
  }, lang);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  p.on('console', (m) => { if (/error|scan|Скан/i.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(2500);

  const writeFiles = async (files) =>
    p.evaluate(async (files) => {
      const root = await navigator.storage.getDirectory();
      for (const [path, size] of Object.entries(files)) {
        const parts = path.split('/');
        let dir = root;
        for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
        const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
        const w = await fh.createWritable();
        const u = new Uint8Array(size);
        u.set([0x4e, 0x45, 0x53, 0x1a, 2, 1]);
        for (let i = 16; i < u.length; i++) u[i] = (i * size + parts.length) & 255;
        await w.write(u);
        await w.close();
      }
    }, files);
  const listTree = async () =>
    p.evaluate(async () => {
      const out = [];
      const walk = async (dir, pre) => {
        for await (const e of dir.values()) {
          if (e.kind === 'directory') await walk(e, pre + e.name + '/');
          else out.push(pre + e.name);
        }
      };
      await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('LIB'), '');
      return out.sort();
    });

  await p.evaluate(async () => {
    const r = await navigator.storage.getDirectory();
    try {
      await r.removeEntry('LIB', { recursive: true });
    } catch {}
  });
  await writeFiles({
    'LIB/nes/Contra (Japan).nes': 262160,
    'LIB/nes/Contra (Japan).srm': 8192,
    'LIB/nes/Contra (Japan).state1': 40000,
    'LIB/nes/Contra (Japan).ips': 3000,
    'LIB/nes/.aegis-saves/Contra (Japan)/20261120-131830.srm': 8192,
    'LIB/nes/.aegis-copies/Contra (Japan).zip': 120000,
    'LIB/nes/images/Contra (Japan).png': 51200,
    'LIB/nes/images/Contra (Japan)-marquee.png': 20480,
    'LIB/nes/videos/Contra (Japan).mp4': 900000,
    'LIB/nes/manuals/Contra (Japan).pdf': 300000,
    'LIB/nes/Contra (USA).nes': 262160,
    'LIB/nes/Contra (USA).srm': 8192,
    'LIB/nes/images/Contra (USA).png': 51200,
    'LIB/nes/images/Contra.png': 40000,
    'LIB/nes/Mega Racer (USA).nes': 65552,
    'LIB/nes/Tango Legend (USA).nes': 65552,
    'LIB/nes/Zero Quest (USA).nes': 65552,
  });

  if (process.env.DEBUG_DEL) console.log('before scan:', (await listTree()).join(' | '));
  const click = async (re) => {
    await p.getByRole('button', { name: re }).first().click();
    await p.waitForTimeout(600);
  };
  await click(RU ? /^Инструменты/ : /^Tools/);
  await p.locator('[data-tool="fullScan"]').first().evaluate((el) => el.click());
  await p.waitForTimeout(12000);
  await click(RU ? /^Библиотека/ : /^Library/);
  await p.waitForTimeout(800);

  const check = (ok, what) => {
    console.log(ok ? 'OK  ' : 'FAIL', what);
    if (!ok) process.exitCode = 1;
  };

  if (process.env.DEBUG_DEL) {
    console.log(await p.locator('select').first().evaluate((el) => [...el.options].map((o) => o.text).join(' | ')).catch(() => ''));
    await p.getByRole('button', { name: /Журнал|Log/ }).last().click().catch(() => {});
    await p.waitForTimeout(500);
    await p.screenshot({ path: OUT + '/_debug.png' });
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: /^Закрыть$|^Close$/ }).last().click().catch(() => {});
    await p.waitForTimeout(300);
  }
  // Правая панель: выбрать «Contra (Japan)» и нажать «Удалить…». / Right panel: pick the game, press Delete.
  await click(RU ? /^Список$/ : /^List$/);
  // Карточка на каждый ром, а не на коллекцию. / One card per ROM, not per collection.
  await p.getByRole('button', { name: RU ? /Группы/ : /Groups/ }).first().click();
  await p.waitForTimeout(300);
  await p.getByText(RU ? 'каждый ром' : 'every ROM', { exact: true }).first().click();
  await p.waitForTimeout(300);
  await p.keyboard.press('Escape');
  await p.mouse.click(700, 120);
  await p.waitForTimeout(400);
  await p.locator('main').getByText('Japan', { exact: true }).first().click();
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/panel-delete-${lang}.png` });
  await p.waitForTimeout(600);
  await p.locator('[data-testid="panel-delete"]').first().click();
  await p.waitForSelector('[data-testid="rom-delete-modal"]');
  await p.waitForTimeout(300);
  const modal = p.locator('[data-testid="rom-delete-modal"] > div');
  await modal.screenshot({ path: `${OUT}/delete-choice-${lang}.png` });
  await p.getByText(RU ? 'Удалить насовсем' : 'Delete for good', { exact: true }).click();
  await p.waitForSelector('[data-testid="rom-delete-confirm"]', { timeout: 15000 });
  // Раскрыть списки файлов рома и медиа. / Expand the ROM and media lists.
  for (const re of RU ? [/^Файлы рома/, /^Медиа/] : [/^ROM files/, /^Media/]) {
    await p.locator('[data-testid="rom-delete-modal"] button').filter({ hasText: re }).first().click();
  }
  const keptSummary = p.locator('[data-testid="rom-delete-modal"] details summary');
  if (await keptSummary.count()) await keptSummary.first().click();
  await p.waitForTimeout(300);
  await modal.screenshot({ path: `${OUT}/delete-plan-${lang}.png` });
  const goDisabled = await p.locator('[data-testid="rom-delete-go"]').isDisabled();
  check(goDisabled, 'кнопка заблокирована без галочки / button locked until confirmed');
  await p.locator('[data-testid="rom-delete-confirm"]').check();
  await p.locator('[data-testid="rom-delete-go"]').click();
  await p.waitForTimeout(2500);
  await modal.screenshot({ path: `${OUT}/delete-done-${lang}.png` });
  await p.getByRole('button', { name: RU ? /^Закрыть$/ : /^Close$/ }).last().click();
  await p.waitForTimeout(500);

  const tree = await listTree();
  console.log('left:', tree.join(' | '));
  check(!tree.some((f) => f.includes('Contra (Japan)')), 'файлы Contra (Japan) удалены / Contra (Japan) files deleted');
  for (const f of ['nes/Contra (USA).nes', 'nes/Contra (USA).srm', 'nes/images/Contra (USA).png', 'nes/images/Contra.png']) {
    check(tree.includes(f), `остался ${f} / kept`);
  }
  const listText = await p.locator('main').innerText().catch(() => '');
  check(!listText.includes('Japan'), 'запись ушла из библиотеки / record left the library');

  // Редактор: отметить все → «Убрать только из базы». / Editor: check all → database only.
  await p.getByRole('button', { name: RU ? /^Редактор/ : /^Editor/ }).first().click().catch(() => {});
  await p.waitForTimeout(800);
  const selAll = p.getByRole('button', { name: RU ? /Отметить все видимые/ : /Check all shown/ }).first();
  if (await selAll.count()) {
    await selAll.click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/editor-delete-${lang}.png` });
    await p.locator('[data-testid="editor-delete"]').click();
    await p.waitForSelector('[data-testid="rom-delete-modal"]');
    await p.waitForTimeout(300);
    await modal.screenshot({ path: `${OUT}/editor-delete-modal-${lang}.png` });
    await p.locator('[data-testid="rom-delete-go"]').click();
    await p.waitForTimeout(800);
    const after = await listTree();
    check(after.length === tree.length, 'файлы не тронуты при «только из базы» / files untouched on database only');
  } else {
    check(false, 'нет кнопки «Отметить все» в Редакторе / no "check all" button');
  }
  await b.close();
})();

// RU: Сквозная проверка «Разбор буфера» (Комбайн) на папках OPFS: буфер на 98 ромов (A–Z),
//     три из них уже есть в библиотеке. Проверяет, что предпросмотр показывает все строки,
//     и что «оставить старый / заменить / оставить оба» работают на диске.
//     npx vite --port 5179, затем node scripts/buffer-sort-check.cjs [папка скриншотов] [ru|en]
// EN: End-to-end check of "Buffer sorting" (Combine) on OPFS folders: a 98-ROM buffer (A–Z), three
//     of them already in the library. Checks the preview lists every row and that
//     "keep old / replace / keep both" work on disk.
const { chromium } = require('playwright');
const OUT = process.argv[2] || 'docs/screenshots/buffer-sort';
const lang = process.argv[3] || 'ru';
const fs = require('fs');
fs.mkdirSync(OUT, { recursive: true });

const WORDS = ['Quest', 'Racer', 'Fighter', 'Legend'];
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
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
    for (const [path, spec] of Object.entries(files)) {
      const parts = path.split('/');
      let dir = root;
      for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
      const fh = await dir.getFileHandle(parts[parts.length - 1], { create: true });
      const w = await fh.createWritable();
      const u = new Uint8Array(spec.size); u.set([0x4e,0x45,0x53,0x1a,2,1]); for (let i=16;i<u.length;i++) u[i]=(i*spec.seed+spec.seed)&255;
      await w.write(u); await w.close();
    }
  }, files);
  const listTree = async (name) => p.evaluate(async (name) => {
    const out = [];
    const walk = async (dir, pre) => { for await (const e of dir.values()) { if (e.kind === 'directory') await walk(e, pre + e.name + '/'); else out.push(pre + e.name + ' ' + (await e.getFile()).size); } };
    const root = await navigator.storage.getDirectory();
    await walk(await root.getDirectoryHandle(name), '');
    return out.sort();
  }, name);

  await p.evaluate(async () => { const r = await navigator.storage.getDirectory(); for (const n of ['LIB','BUF']) { try { await r.removeEntry(n, { recursive: true }); } catch {} } });
  // Библиотека: 3 игры, которые придут и из буфера. / Library: 3 games that also come from the buffer.
  await writeFiles({
    'LIB/nes/Alpha Quest (USA).nes': { size: 65552, seed: 1 },
    'LIB/nes/Mega Racer (USA).nes': { size: 65552, seed: 2 },
    'LIB/nes/Tango Legend (USA).nes': { size: 65552, seed: 3 },
  });
  // Буфер: 98 разных игр A–Z. / Buffer: 98 different games A–Z.
  const buf = {};
  let n = 0;
  const names = [];
  for (let i = 0; n < 98; i++) {
    const L = LETTERS[i % 26];
    const w = WORDS[Math.floor(i / 26) % WORDS.length];
    const word = { A: 'Alpha', M: 'Mega', T: 'Tango' }[L] || `${L}ero${Math.floor(i / 26) || ''}`;
    const name = `${word} ${w} (USA).nes`;
    if (names.includes(name)) continue;
    names.push(name);
    buf[`BUF/${name}`] = { size: 32784 + (n % 7) * 16, seed: 100 + n };
    n++;
  }
  await writeFiles(buf);

  const click = async (re) => { await p.getByRole('button', { name: re }).first().click(); await p.waitForTimeout(600); };
  await click(lang === 'ru' ? /^Инструменты/ : /^Tools/);
  await p.evaluate(() => { window.__pick = 'LIB'; });
  await p.locator('[data-tool="fullScan"]').first().evaluate((el) => el.click());
  await p.waitForTimeout(5000);

  // С #105 разделы друг под другом, «Буфер» — карточка группы. / Since #105 sections are stacked; Buffer is a group card.
  await p.locator('[data-hub-group="combine.buffer"]').first().click();
  await p.waitForTimeout(400);
  await p.evaluate(() => { window.__pick = 'BUF'; });
  await p.locator('[data-tool="bufferPick"]').first().click();
  // С аудита UI 2026-12-02 разбор буфера — мастер: предпросмотр на шаге 3. / Since the UI audit the buffer is a wizard: preview is step 3.
  await p.waitForTimeout(1500);
  await p.locator('[data-buffer-step="2"]').first().click();
  await p.waitForSelector('[data-buf="totals"]', { timeout: 20000 });
  await p.waitForTimeout(800);

  const check = (ok, what) => { console.log(ok ? 'OK  ' : 'FAIL', what); if (!ok) process.exitCode = 1; };
  const rows = await p.locator('[data-buf="list"] > div').count();
  check(rows === 98, `в списке все 98 строк (сейчас ${rows}) / all 98 rows listed`);
  const listText = await p.locator('[data-buf="list"]').innerText();
  check(/Zero\d? /.test(listText) || listText.includes('Zero'), 'в списке есть игры на Z / games on Z are listed');
  const totals = await p.locator('[data-buf="totals"]').innerText();
  console.log('totals:', totals.replace(/\n/g, ' | '));

  await p.locator('[data-buf="list"]').evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await p.waitForTimeout(300);
  await p.locator('[data-buf="conflicts"]').click();
  await p.waitForTimeout(300);
  // Mega → заменить, Tango → оставить оба, Alpha → оставить старый (по умолчанию).
  const rowSel = (title) => p.locator('[data-buf="list"] > div').filter({ hasText: title }).locator('select');
  await rowSel('Mega Racer').selectOption('replace');
  await rowSel('Tango Legend').selectOption('keep_both');
  await p.waitForTimeout(300);
  const modal = p.locator('[data-hub-window="buffer"]');
  await modal.screenshot({ path: `${OUT}/buffer-conflicts-${lang}.png` });

  await p.locator('[data-tool="runBuffer"]').click();
  await p.waitForSelector('[data-buf="confirm"]');
  await p.locator('[data-buf="confirm"]').screenshot({ path: `${OUT}/buffer-confirm-${lang}.png` });
  await p.getByRole('button', { name: lang === 'ru' ? /Заменить и запустить/ : /Replace and start/ }).click();
  await p.waitForTimeout(8000);

  const lib = await listTree('LIB');
  const left = await listTree('BUF');
  const has = (re) => lib.some((l) => re.test(l));
  check(lib.filter((l) => /^nes\/Alpha Quest/.test(l)).length === 1 && lib.some((l) => l === 'nes/Alpha Quest (USA).nes 65552'), 'Alpha: оставлен старый / old one kept');
  check(left.some((l) => l.startsWith('Alpha Quest')), 'Alpha: новый остался в буфере / new one stays in the buffer');
  check(lib.filter((l) => /^nes\/Mega Racer/.test(l)).length === 1 && !lib.includes('nes/Mega Racer (USA).nes 65552'), 'Mega: старый заменён новым / old replaced');
  check(lib.filter((l) => /^nes\/Tango Legend/.test(l)).length === 2, 'Tango: оставлены оба / both kept');
  check(has(/^nes\/Zero/), 'игры на Z перенесены / games on Z moved');
  console.log('buffer left:', left.join(', '));
  await b.close();
})();

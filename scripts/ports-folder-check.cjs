// RU: Проверка папки портов на OPFS: библиотека с портами в psx/ports и 7_PortMaster/ports и заметками
//     «<имя> (World).md». Полный скан: заметки не попадают в игры. «Порядок в папке портов»: план,
//     перенос в ports/, ничего не удалено. Окно «Запуск на ПК» с ответом «только приставка».
//     npx vite --port 5179, затем node scripts/ports-folder-check.cjs [папка скриншотов] [ru|en]
// EN: Ports folder check on OPFS: scan skips port notes, "Tidy the ports folder" moves ports into
//     ports/ by a plan without deleting, the "Run on the PC" window answers "handheld only".
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || 'docs/screenshots/ports-folder';
const lang = process.argv[3] || 'ru';
const RU = lang === 'ru';
fs.mkdirSync(OUT, { recursive: true });
const G7 = '7_PortMaster (PC_Linux Ports)';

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
  const check = (ok, what) => {
    console.log(ok ? 'OK  ' : 'FAIL', what);
    if (!ok) process.exitCode = 1;
  };
  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(2500);
  await p.evaluate(async (G7) => {
    const root = await navigator.storage.getDirectory();
    try {
      await root.removeEntry('LIB', { recursive: true });
    } catch {}
    const files = {
      'LIB/nes/Contra (USA).nes': 'NES\x1a',
      'LIB/psx/ports/Celeste64.sh': '#!/bin/bash\nGAMEDIR="/$directory/ports/celeste64"\n',
      'LIB/psx/ports/celeste64/celeste64.pck': 'pck',
      [`LIB/${G7}/ports/Apotris.sh`]: 'GAMEDIR="/$directory/ports/apotris"\n',
      [`LIB/${G7}/ports/apotris/apotris.aarch64`]: 'elf',
      [`LIB/${G7}/ports/100liljumps (World).md`]: '## Notes',
      [`LIB/${G7}/ports/LICENSE (World).md`]: 'MIT',
      [`LIB/${G7}/ports/gamelist.xml`]: '<gameList/>',
    };
    for (const [path, text] of Object.entries(files)) {
      const parts = path.split('/');
      let dir = root;
      for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part, { create: true });
      const w = await (await dir.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
      await w.write(new TextEncoder().encode(text.padEnd(64, ' ')));
      await w.close();
    }
  }, G7);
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
  const click = async (re) => {
    await p.getByRole('button', { name: re }).first().click();
    await p.waitForTimeout(600);
  };
  await click(RU ? /^Инструменты/ : /^Tools/);
  await p.locator('[data-tool="fullScan"]').first().evaluate((el) => el.click());
  await p.waitForTimeout(9000);
  await click(RU ? /^Библиотека/ : /^Library/);
  const mainText = await p.locator('main').innerText();
  check(!/100liljumps|LICENSE \(World\)/.test(mainText), 'заметки портов не попали в игры / port notes are not games');

  await p.locator('[data-testid="nav-portmaster"]').first().click();
  await p.waitForTimeout(800);
  await p.locator('[data-testid="pm-tidy-ports"]').first().click();
  await p.waitForSelector('[data-testid="ports-tidy"]');
  await p.waitForTimeout(1200);
  const modal = p.locator('[data-testid="ports-tidy"] > div');
  await modal.screenshot({ path: `${OUT}/tidy-plan-${lang}.png` });
  const planText = await modal.innerText();
  check(/psx\/ports/.test(planText) && planText.includes(`${G7}/ports`), 'план показывает обе папки / the plan lists both folders');
  await p.getByRole('button', { name: RU ? /^Перенести$/ : /^Move$/ }).click();
  await p.waitForSelector('[data-testid="ports-tidy-done"]', { timeout: 15000 });
  await modal.screenshot({ path: `${OUT}/tidy-done-${lang}.png` });
  const tree = await listTree();
  check(tree.includes('ports/Celeste64.sh') && tree.includes('ports/celeste64/celeste64.pck'), 'psx/ports → ports/');
  check(tree.includes('ports/Apotris.sh') && tree.includes('ports/apotris/apotris.aarch64'), `${G7}/ports → ports/`);
  check(!tree.some((t) => t.startsWith('psx/')), 'пустая psx/ports убрана / empty psx/ports removed');
  check(tree.includes('nes/Contra (USA).nes'), 'ромы на месте / ROMs untouched');
  check(tree.includes(`${G7}/ports/100liljumps (World).md`), 'заметки без корзины остались на месте / notes stay without a Recycle Bin');
  await p.getByRole('button', { name: RU ? /^Закрыть$/ : /^Close$/ }).last().click();
  if (process.env.DEBUG_PORTS) console.log(tree.join('\n'));

  // Окно «Запуск на ПК» как в своём окне: ответ Go — «только приставка». / The PC launch window, native-like.
  await p.route('**/api/native/status', (r) => r.fulfill({ json: { nativeDesktop: true } }));
  await p.route('**/api/native/ports/launch', (r) =>
    r.fulfill({ json: { ok: false, code: 'linux-only', engine: '', scriptPath: 'H:\\AegisROM\\roms\\ports\\Apotris.sh' } })
  );
  await p.reload({ waitUntil: 'load' });
  await p.waitForTimeout(2500);
  await click(RU ? /^Библиотека/ : /^Library/);
  await p.locator('main').getByText('Apotris').first().dblclick();
  await p.waitForTimeout(800);
  await p.locator('[data-testid="port-run-on-pc"]').first().click();
  await p.waitForSelector('[data-testid="port-launch-linux"]', { timeout: 10000 });
  await p.waitForTimeout(300);
  await p.locator('[role="dialog"] > div').last().screenshot({ path: `${OUT}/launch-linux-${lang}.png` });
  check(true, 'окно «Запуск на ПК»: только приставка / PC launch window: handheld only');
  b.close();
})();

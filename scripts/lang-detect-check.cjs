// RU: Проверка языка при первом запуске: язык окна, язык ОС от Go (/api/native/system-langs),
//     язык из установщика Windows (aegisrom_setup_lang), неподдерживаемый язык -> английский.
//     npx vite --port 5179, затем node scripts/lang-detect-check.cjs [папка скриншотов]
// EN: First-launch language check: window language, OS language from Go, Windows installer
//     language (aegisrom_setup_lang), unsupported language -> English.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2] || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const APP_URL = process.env.AEGIS_URL || 'http://localhost:5179/';

// osLangs: null = нет бэкенда; setupLang: значение на диске от установщика.
const cases = [
  { name: 'browser-de', locale: 'de-DE', osLangs: null, setupLang: null, want: 'de' },
  { name: 'browser-pl', locale: 'pl-PL', osLangs: null, setupLang: null, want: 'en' },
  { name: 'native-os-ru', locale: 'en-US', osLangs: ['ru-RU', 'en-US'], setupLang: null, want: 'ru' },
  { name: 'native-os-uk', locale: 'en-US', osLangs: ['uk-UA'], setupLang: null, want: 'en' },
  { name: 'installer-fr', locale: 'ru-RU', osLangs: ['ru-RU'], setupLang: 'fr', want: 'fr' },
];

(async () => {
  const b = await chromium.launch();
  let failed = 0;
  for (const c of cases) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: OUT ? 2 : 1, locale: c.locale });
    const disk = {};
    if (c.setupLang) disk.aegisrom_setup_lang = c.setupLang;
    const deleted = [];
    if (c.osLangs) {
      await ctx.route('**/api/native/system-langs', (r) => r.fulfill({ json: { ok: true, langs: c.osLangs } }));
      await ctx.route('**/api/native/storage**', (r) => {
        const u = new URL(r.request().url());
        const key = u.searchParams.get('key');
        const m = r.request().method();
        if (!key) return r.fulfill({ json: { ok: true, keys: Object.fromEntries(Object.keys(disk).map((k) => [k, new Date().toISOString()])) } });
        if (m === 'GET') return key in disk ? r.fulfill({ body: disk[key] }) : r.fulfill({ status: 404, body: '' });
        if (m === 'DELETE') { deleted.push(key); delete disk[key]; return r.fulfill({ json: { ok: true } }); }
        disk[key] = r.request().postData() || '';
        return r.fulfill({ json: { ok: true } });
      });
    }
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('PAGEERR', e.message));
    await p.goto(APP_URL, { waitUntil: 'load' });
    await p.waitForTimeout(1800);
    const htmlLang = await p.evaluate(() => document.documentElement.lang);
    const got = htmlLang.split('-')[0];
    let ok = got === c.want;
    let extra = '';
    if (c.setupLang) {
      const stored = await p.evaluate(() => localStorage.getItem('aegisrom_lang'));
      ok = ok && stored === c.setupLang && disk.aegisrom_lang === c.setupLang && deleted.includes('aegisrom_setup_lang');
      extra = ` stored=${stored} disk=${disk.aegisrom_lang} setupDeleted=${deleted.includes('aegisrom_setup_lang')}`;
    }
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${c.name}: html lang=${htmlLang}, want ${c.want}${extra}`);
    if (!ok) failed++;
    if (OUT) await p.screenshot({ path: `${OUT}/${c.name}.png` });
    await ctx.close();
  }
  await b.close();
  process.exit(failed ? 1 : 0);
})();

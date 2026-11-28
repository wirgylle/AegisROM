// RU: Скриншоты раздела «Темы и тулзы» (Среда). Флешку изображает папка OPFS, скачивание
//     в кэш подменено (в песочнице GitHub-архивы закрыты): /api/extras/* отвечает «скачано»
//     и отдаёт небольшие zip. Каталог тем идёт через настоящий Go API.
//     npm run dev:api и npx vite --port 5179, затем node scripts/extras-screenshots.cjs [папка] [ru|en]
// EN: Screenshots of the "Themes & tools" section (Environment). The card is an OPFS folder and
//     downloads into the cache are faked (GitHub archives are closed in the sandbox): /api/extras/*
//     answers "downloaded" and serves small zips. The theme catalog goes through the real Go API.
const { chromium } = require('playwright');
const { deflateRawSync } = require('node:zlib');
const out = process.argv[2] || 'docs/screenshots';
const lang = process.argv[3] || 'ru';

function makeZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name);
    const raw = Buffer.from(e.data || '');
    const method = e.name.endsWith('/') ? 0 : 8;
    const body = method === 8 ? deflateRawSync(raw) : raw;
    const lh = Buffer.alloc(30 + name.length);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(name.length, 26);
    name.copy(lh, 30);
    const ch = Buffer.alloc(46 + name.length);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(body.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    name.copy(ch, 46);
    locals.push(lh, body);
    centrals.push(ch);
    offset += lh.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

const themeZip = makeZip([{ name: 'theme-HEAD/' }, { name: 'theme-HEAD/theme.xml', data: '<theme/>' }]);
const tmZip = makeZip([
  { name: 'ThemeMaster-main/ThemeMaster.sh', data: '#!/bin/bash' },
  { name: 'ThemeMaster-main/ThemeMaster/' },
  { name: 'ThemeMaster-main/ThemeMaster/lib.sh', data: 'x' },
]);

(async () => {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const b = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, ignoreHTTPSErrors: true });
  await ctx.addInitScript((lang) => {
    try {
      localStorage.setItem('aegisrom_setup_v1', '2026-11-20');
      localStorage.setItem('aegisrom_lang', lang);
      localStorage.removeItem('aegis.extrasKit.v1');
    } catch {}
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      try { await root.removeEntry('EASYROMS', { recursive: true }); } catch {}
      const card = await root.getDirectoryHandle('EASYROMS', { create: true });
      for (const d of ['bios', 'tools', 'nes', 'themes']) await card.getDirectoryHandle(d, { create: true });
      return card;
    };
  }, lang);
  await ctx.route('**/api/extras/**', async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/file')) {
      const key = u.searchParams.get('key') || '';
      const body = key === ctx.__tmKey ? tmZip : key === ctx.__bgmKey ? Buffer.from('#!/bin/bash\n') : themeZip;
      return route.fulfill({ status: 200, body, contentType: 'application/octet-stream' });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, state: 'done', done: 1843200, total: 1843200 }) });
  });
  const p = await ctx.newPage();
  // Ключи кэша считаются так же, как в extrasKit.ts. / Cache keys, as in extrasKit.ts.
  const keyFor = (url) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < url.length; i++) {
      h ^= url.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return `x-${h.toString(16).padStart(8, '0')}-${url.length}`;
  };
  ctx.__tmKey = keyFor('https://codeload.github.com/JohnIrvine1433/ThemeMaster/zip/HEAD');
  ctx.__bgmKey = keyFor('https://raw.githubusercontent.com/SjslTech/R36S-Background-Music-Player/HEAD/Background_Music_Player.sh');

  await p.goto(process.env.AEGIS_URL || 'http://localhost:5179/', { waitUntil: 'load' });
  await p.waitForTimeout(3000);
  await p.locator('button:visible', { hasText: lang === 'ru' ? /^\s*Среда\s*$/ : /^\s*Environment\s*$/ }).first().click();
  await p.waitForTimeout(600);
  await p.locator('[data-tool="env.extras"]').click();
  await p.waitForSelector('[data-panel="extras"]');
  await p.locator('[data-panel="extras"] select').first().selectOption(process.env.FW || 'r36s_arkos');
  await p.waitForTimeout(300);
  await p.locator('[data-extra-add="thememaster"]').click();
  await p.locator('[data-extra-add="r36s-bgm"]').click();
  await p.locator('[data-extra="thememaster"] button').last().click();
  await p.locator('[data-extra-themes]').click();
  await p.waitForSelector('[data-modal="themes"] img', { timeout: 30000 });
  await p.waitForTimeout(5000);
  const add = p.locator('[data-modal="themes"] [data-kit-theme="out"]');
  await add.nth(0).click();
  await p.waitForTimeout(150);
  await p.locator('[data-modal="themes"] [data-kit-theme="out"]').nth(1).click();
  await p.waitForTimeout(400);
  await p.locator('[data-modal="themes"] > div').screenshot({ path: `${out}/extras-themes-${lang}.png` });
  await p.locator('[data-modal="themes"] button[aria-label]').first().click();
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/extras-kit-${lang}.png` });
  await p.locator('[data-extras-upload]').click();
  await p.waitForSelector('[data-extras-result]');
  await p.waitForTimeout(1500);
  await p.locator('[data-extras-kit]').screenshot({ path: `${out}/extras-upload-${lang}.png` });
  console.log(await p.locator('[data-extras-result]').innerText());
  await b.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

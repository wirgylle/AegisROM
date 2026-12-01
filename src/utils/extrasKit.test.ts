import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { EXTRAS_CATALOG, extraDestFor, extrasForFirmware } from './extrasCatalog.ts';
import { installExtraBytes, installKitTheme, kitKeyFor, kitToolEntry, planExtraFiles } from './extrasKit.ts';
import { parseSpruceGallery } from './themeCatalog.ts';
import { SD_REPAIR_FIRMWARE_IDS } from './sdLayout.ts';

// Тот же минимальный zip и папка в памяти, что в portMasterInstall.test.ts.
// The same minimal zip and in-memory folder as in portMasterInstall.test.ts.
function makeZip(entries: Array<{ name: string; data?: string; method?: number }>): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const raw = enc.encode(e.data || '');
    const method = e.method ?? (e.name.endsWith('/') ? 0 : 8);
    const body = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, method, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, method, true);
    cv.setUint32(20, body.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    locals.push(lh, body);
    centrals.push(ch);
    offset += lh.length + body.length;
  }
  const cdSize = centrals.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const all = [...locals, ...centrals, eocd];
  const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let o = 0;
  for (const c of all) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

// Папка в памяти. / In-memory folder.
function memDir(name = 'root'): any {
  const files = new Map<string, Blob>();
  const dirs = new Map<string, any>();
  return {
    kind: 'directory',
    name,
    files,
    dirs,
    async getDirectoryHandle(n: string, o?: { create?: boolean }) {
      if (!dirs.has(n)) {
        if (!o?.create) throw new Error('NotFound');
        dirs.set(n, memDir(n));
      }
      return dirs.get(n);
    },
    async getFileHandle(n: string) {
      return {
        kind: 'file',
        name: n,
        async getFile() {
          return files.get(n);
        },
        async createWritable() {
          return {
            async write(d: any) {
              files.set(n, new Blob([d]));
            },
            async close() {},
          };
        },
      };
    },
    async *values() {
      for (const d of dirs.values()) yield d;
      for (const [n, b] of files) yield { kind: 'file', name: n, getFile: async () => b };
    },
  };
}

const item = (id: string) => EXTRAS_CATALOG.find((x) => x.id === id)!;
async function readText(dir: any, path: string): Promise<string | null> {
  const segs = path.split('/');
  let cur = dir;
  for (const s of segs.slice(0, -1)) {
    cur = cur.dirs.get(s);
    if (!cur) return null;
  }
  const b = cur.files.get(segs[segs.length - 1]);
  return b ? await b.text() : null;
}

test('catalog: unique ids, https sources, every firmware id is known', () => {
  const ids = new Set<string>();
  for (const x of EXTRAS_CATALOG) {
    assert.ok(!ids.has(x.id), `duplicate ${x.id}`);
    ids.add(x.id);
    assert.match(x.source, /^https:\/\//);
    assert.ok(x.steps.en.length > 0 && x.steps.ru.length === x.steps.en.length, `steps ${x.id}`);
    for (const fw of x.firmwares) assert.ok(SD_REPAIR_FIRMWARE_IDS.includes(fw), `${x.id}: ${fw}`);
  }
});

test('catalog: every download address passes the Go allowlist', () => {
  const go = readFileSync(new URL('../../aegisapi/extras.go', import.meta.url), 'utf8');
  const block = go.slice(go.indexOf('var extrasRepos'), go.indexOf('}', go.indexOf('var extrasRepos')));
  const repos = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(repos.length > 0);
  for (const x of EXTRAS_CATALOG) {
    if (!x.download) continue;
    const m = x.download.url.match(
      /^https:\/\/(?:codeload\.github\.com\/([^/]+\/[^/]+)\/zip\/HEAD|github\.com\/([^/]+\/[^/]+)\/releases\/latest\/download\/[A-Za-z0-9._-]+|raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/HEAD\/[A-Za-z0-9._/-]+)$/
    );
    assert.ok(m, `address shape ${x.id}: ${x.download.url}`);
    assert.ok(repos.includes(m[1] || m[2] || m[3]), `repo not in extras.go: ${x.id}`);
    for (const fw of x.firmwares) {
      const plat = x.platforms?.[0];
      assert.notEqual(extraDestFor(x, fw, plat), null, `${x.id} has no dest for ${fw}`);
    }
  }
});

test('catalog: firmware lists', () => {
  const ark = extrasForFirmware('r36s_arkos').map((x) => x.id);
  assert.ok(ark.includes('thememaster') && ark.includes('r36s-bgm') && ark.includes('portmaster'));
  assert.ok(extrasForFirmware('minui').some((x) => x.id === 'minui-terminal'));
  assert.equal(extraDestFor(item('minui-terminal'), 'minui', 'tg5040'), 'Tools/tg5040');
  assert.equal(extraDestFor(item('minui-terminal'), 'minui', 'miyoomini'), null);
  assert.equal(extraDestFor(item('minui-terminal'), 'minui'), null);
  assert.equal(kitToolEntry(item('portmaster'), 'r36s_arkos'), null);
  assert.equal(kitKeyFor('a'), kitKeyFor('a'));
  assert.notEqual(kitKeyFor('a'), kitKeyFor('b'));
  assert.match(kitKeyFor('https://x/y z?ü'), /^[A-Za-z0-9_.:@%-]+$/);
});

test('ThemeMaster: repo wrapper dropped, script and folder go to tools, existing is kept', async () => {
  const zip = makeZip([
    { name: 'ThemeMaster-main/' },
    { name: 'ThemeMaster-main/README.md', data: 'readme' },
    { name: 'ThemeMaster-main/ThemeMaster.sh', data: 'sh' },
    { name: 'ThemeMaster-main/ThemeMaster/' },
    { name: 'ThemeMaster-main/ThemeMaster/lib/a.txt', data: 'a' },
  ]);
  const root = memDir();
  const r = await installExtraBytes(root, item('thememaster'), 'r36s_darkos', undefined, zip);
  assert.deepEqual(r, { status: 'installed', where: 'tools', files: 2 });
  assert.equal(await readText(root, 'tools/ThemeMaster.sh'), 'sh');
  assert.equal(await readText(root, 'tools/ThemeMaster/lib/a.txt'), 'a');
  assert.equal(await readText(root, 'tools/README.md'), null);
  const again = await installExtraBytes(root, item('thememaster'), 'r36s_darkos', undefined, zip);
  assert.equal(again.status, 'exists');

  const rock = memDir();
  await installExtraBytes(rock, item('thememaster'), 'rocknix', undefined, zip);
  assert.equal(await readText(rock, 'roms/ports/ThemeMaster.sh'), 'sh');
});

test('single file tool and its extra folder; existing folder found case-insensitively', async () => {
  const root = memDir();
  await root.getDirectoryHandle('Tools', { create: true });
  const r = await installExtraBytes(root, item('r36s-bgm'), 'r36s_arkos', undefined, new TextEncoder().encode('#!/bin/sh'));
  assert.equal(r.status, 'installed');
  assert.equal(await readText(root, 'Tools/Background_Music_Player.sh'), '#!/bin/sh');
  assert.ok(root.dirs.has('music'));
  assert.ok(!root.dirs.has('tools'));
});

test('MinUI pak: unwraps a top Terminal.pak folder or wraps loose files', async () => {
  const wrapped = makeZip([{ name: 'Terminal.pak/launch.sh', data: 'L' }, { name: 'Terminal.pak/bin/x', data: 'X' }]);
  const loose = makeZip([{ name: 'launch.sh', data: 'L2' }, { name: 'bin/x', data: 'X2' }]);
  const a = memDir();
  await installExtraBytes(a, item('minui-terminal'), 'minui', 'tg5040', wrapped);
  assert.equal(await readText(a, 'Tools/tg5040/Terminal.pak/launch.sh'), 'L');
  const b = memDir();
  await installExtraBytes(b, item('minui-terminal'), 'minui', 'tg5040', loose);
  assert.equal(await readText(b, 'Tools/tg5040/Terminal.pak/launch.sh'), 'L2');
  assert.equal(await readText(b, 'Tools/tg5040/Terminal.pak/bin/x'), 'X2');
  const plan = planExtraFiles(item('minui-grout'), ['Grout.pak/', 'Grout.pak/launch.sh']);
  assert.deepEqual(plan.map('Grout.pak/launch.sh'), ['Grout.pak', 'launch.sh']);
});

test('Onion apps: only the app folder from the repository goes into App', async () => {
  const zip = makeZip([
    { name: 'time-quick-fix-main/README.md', data: 'r' },
    { name: 'time-quick-fix-main/App/TimeQuickFix/launch.sh', data: 'l' },
    { name: 'time-quick-fix-main/App/TimeQuickFix/config.json', data: '{}' },
  ]);
  const root = memDir();
  const r = await installExtraBytes(root, item('onion-timefix'), 'miyoo_onion', undefined, zip);
  assert.equal(r.files, 2);
  assert.equal(await readText(root, 'App/TimeQuickFix/config.json'), '{}');
  const bad = makeZip([{ name: 'x-main/other.txt', data: 'o' }, { name: 'x-main/b.txt', data: 'b' }]);
  await assert.rejects(installExtraBytes(memDir(), item('onion-timefix'), 'miyoo_onion', undefined, bad), /nothing to copy/);
});

const SPRUCE_MD = `<td align="center" valign="top" width="33.33%">
        <br/>
        <a href="https://github.com/spruceUI/PyUI-Themes/releases/download/1/2CleanMini_by_Sheezie.7z">
        <img title="2CleanMini by Sheezie" width="200px" src="https://raw.githubusercontent.com/spruceUI/PyUI-Themes/main/Themes/2CleanMini%20by%20Sheezie/preview.png" /><br/>
        <b>2CleanMini by Sheezie</b></a><br/>
        <small><i>Sheezie</i></small><br/>
        <small>Too clean, knawmsayin?</small><br/>
        </td>
<td align="center" valign="top" width="33.33%">
        <br/>
        <a href="https://github.com/spruceUI/PyUI-Themes/releases/download/1/ALEKFULL_NX.7z">
        <img title="ALEKFULL_NX" width="200px" src="https://raw.githubusercontent.com/spruceUI/PyUI-Themes/main/Themes/ALEKFULL_NX/preview.png" /><br/>
        <b>ALEKFULL_NX</b></a><br/>
        <small><i>fagnerpc</i></small><br/>
        </td>`;

test('spruceOS gallery parses and a theme is copied into Themes as a .7z', async () => {
  const list = parseSpruceGallery(SPRUCE_MD);
  assert.equal(list.length, 2);
  assert.deepEqual([list[0].name, list[0].author, list[0].folderName], ['2CleanMini by Sheezie', 'Sheezie', '2CleanMini_by_Sheezie']);
  assert.equal(list[1].author, 'fagnerpc');
  const root = memDir();
  const r = await installKitTheme(root, 'miyoo_spruce', list[1], new TextEncoder().encode('7z'));
  assert.equal(r.status, 'installed');
  assert.equal(await readText(root, 'Themes/ALEKFULL_NX.7z'), '7z');
  assert.equal((await installKitTheme(root, 'miyoo_spruce', list[1], new Uint8Array(1))).status, 'exists');
});

// Этап 1 плана правок (хранение): компоновка в файле базы, запрет записи без корня, «папка рома = консоль»
// только для папок консолей, «Чистка лишнего» = только дубли. Обе компоновки.
// Stage 1 (storage): layout in the library file, no writes without the root, leftovers = duplicates only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  currentLibraryLayout,
  ensureStorageLayout,
  layoutWriteBlocked,
  mediaMirrorDirFor,
  mediaWriteDirFor,
  setActiveStorageLayout,
  setLayoutWriteGuard,
  setSeparateMediaResolvers,
} from './storage.ts';
import { buildLibraryFile, parseLibraryFile } from './libraryFile.ts';
import { MemDir, MemFile } from './memFs.ts';
import { applyStrayMedia, planStrayMedia, strayKey } from '../utils/strayMedia.ts';

async function dirAt(root: MemDir, path: string): Promise<MemDir> {
  let d = root;
  for (const seg of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(seg, { create: true });
  return d;
}
async function put(root: MemDir, path: string, body = path): Promise<MemFile> {
  const parts = path.split('/');
  const name = parts.pop()!;
  const d = await dirAt(root, parts.join('/'));
  const fh = await d.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(body);
  await w.close();
  return fh;
}
const has = (d: MemDir, path: string): boolean => {
  let cur: any = d;
  for (const seg of path.split('/')) {
    cur = cur?.entries?.get(seg);
    if (!cur) return false;
  }
  return true;
};
const ALIASES: Record<string, string> = { nes: 'nes', snes: 'snes', psx: 'psx' };
function reset() {
  setActiveStorageLayout(null);
  setSeparateMediaResolvers(null, null);
  setLayoutWriteGuard(null);
}

test('1.1: компоновка пишется в aegisrom_db.json и читается обратно', () => {
  const file = buildLibraryFile({ name: 'AegisROM/base', libraryPath: 'AegisROM/base', rows: [], layout: { mode: 'unified', root: 'AegisROM', catalogMode: 'gen_then_console' } });
  const back = parseLibraryFile(JSON.stringify(file));
  assert.deepEqual(back?.layout, { mode: 'unified', root: 'AegisROM', catalogMode: 'gen_then_console' });
  assert.equal(parseLibraryFile(JSON.stringify({ rows: [{ id: 1 }] }))?.layout, null);
  assert.equal(currentLibraryLayout('Roms').mode, 'separate');
});

test('1.1: корень «Папок рядом» недоступен — запись медиа запрещена, с корнем — разрешена', async () => {
  reset();
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'gen_then_console');
  const nes = await dirAt(layout.dirs.roms, '1_8bit/nes');
  setLayoutWriteGuard(() => 'AegisROM');
  assert.equal(layoutWriteBlocked(), 'AegisROM');
  assert.equal(await mediaWriteDirFor(nes), null);
  assert.equal(has(root, 'media/1_8bit/nes'), false);
  setActiveStorageLayout(layout);
  assert.equal(layoutWriteBlocked(), null);
  const home = await mediaWriteDirFor(nes);
  assert.ok(home);
  assert.equal(has(root, 'media/1_8bit/nes'), true);
  assert.equal(currentLibraryLayout('x').mode, 'unified');
  reset();
});

test('1.2: отдельные папки — папка не консоли без корня: места нет, media у рома не создаётся', async () => {
  reset();
  const lib = new MemDir('Roms');
  const stray = await dirAt(lib, 'Downloads/stuff');
  setSeparateMediaResolvers(() => null, (n) => ALIASES[n] || null);
  assert.equal(await mediaWriteDirFor(stray), null);
  assert.equal(has(lib, 'Downloads/stuff/media'), false);
  // Папка консоли без корня — <консоль>/media. / A console folder without a root: <console>/media.
  const nes = await dirAt(lib, 'nes');
  assert.ok(await mediaWriteDirFor(nes));
  assert.equal(has(lib, 'nes/media'), true);
  reset();
});

test('1.6: «Чистка лишнего», папки рядом — удаляет только дубли из roms/<консоль>/images, media/ не трогает', async () => {
  reset();
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'gen_then_console');
  setActiveStorageLayout(layout);
  await put(layout.dirs.roms, '1_8bit/nes/Contra (USA).nes');
  await put(root, 'media/1_8bit/nes/images/Contra (USA).png', 'PIC');
  await put(root, 'media/1_8bit/nes/wheels/Contra (USA).png', 'WHEEL');
  await put(layout.dirs.roms, '1_8bit/nes/images/Contra (USA)-image.png', 'PIC'); // дубль / duplicate
  await put(layout.dirs.roms, '1_8bit/nes/images/Mario (USA)-image.png', 'OTHER'); // без копии / no copy
  await dirAt(layout.dirs.roms, '1_8bit/nes/marquees'); // пустая / empty
  const plan = await planStrayMedia(layout.dirs.roms, { homeOf: (d) => mediaMirrorDirFor(d, false) });
  const byPath = new Map(plan.map((f) => [f.relPath, f]));
  assert.equal(byPath.get('1_8bit/nes/images')?.dups.length, 1);
  assert.equal(byPath.get('1_8bit/nes/images')?.uniqueCount, 1);
  assert.ok(byPath.has('1_8bit/nes/marquees'));
  const res = await applyStrayMedia(plan);
  assert.equal(res.removedFiles, 1);
  assert.equal(res.keptFiles, 1);
  assert.equal(has(layout.dirs.roms, '1_8bit/nes/images/Contra (USA)-image.png'), false);
  assert.equal(has(layout.dirs.roms, '1_8bit/nes/images/Mario (USA)-image.png'), true);
  assert.equal(has(layout.dirs.roms, '1_8bit/nes/marquees'), false);
  assert.equal(has(root, 'media/1_8bit/nes/images/Contra (USA).png'), true);
  assert.equal(has(root, 'media/1_8bit/nes/wheels/Contra (USA).png'), true);
  reset();
});

test('1.6: «Чистка лишнего», консоль: ромы + медиа — <консоль>/media не трогается, download_images-дубль уходит', async () => {
  reset();
  const lib = new MemDir('Roms');
  setSeparateMediaResolvers(() => lib, (n) => ALIASES[n] || null);
  await put(lib, 'psx/Game.chd');
  await put(lib, 'psx/media/boxes/Game.png', 'BOX');
  await put(lib, 'psx/media/fanart/Game.jpg', 'FAN');
  await put(lib, 'psx/download_images/Game.png', 'BOX');
  await put(lib, 'psx/download_images/Other.png', 'DIFF');
  const plan = await planStrayMedia(lib, { homeOf: (d) => mediaMirrorDirFor(d, false) });
  assert.deepEqual(plan.map((f) => f.relPath), ['psx/download_images']);
  await applyStrayMedia(plan);
  assert.equal(has(lib, 'psx/download_images/Game.png'), false);
  assert.equal(has(lib, 'psx/download_images/Other.png'), true);
  assert.equal(has(lib, 'psx/media/boxes/Game.png'), true);
  assert.equal(has(lib, 'psx/media/fanart/Game.jpg'), true);
  reset();
});

test('strayKey снимает суффикс вида и расширение', () => {
  assert.equal(strayKey('Contra (USA)-image.png'), 'contra (usa)');
  assert.equal(strayKey('Contra (USA).png'), 'contra (usa)');
});

test('3.1: «оставить оба» даёт свободное имя «Игра (2).ext»', async () => {
  const { freeName } = await import('../utils/filePlan.ts');
  const taken = new Set(['Game.nes', 'Game (2).nes']);
  assert.equal(await freeName('Game.nes', async (n) => taken.has(n)), 'Game (3).nes');
  assert.equal(await freeName('New.nes', async (n) => taken.has(n)), 'New.nes');
});

// Правило путей для всех инструментов: источник — где указал пользователь, цель — схема базы.
// Path rule for every tool: the source is where the user pointed, the target is the library layout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensureStorageLayout, setActiveStorageLayout, setSeparateMediaResolvers } from './storage.ts';
import { carriedMediaName, carryMediaWithRom } from './mediaCarry.ts';
import { consoleFromPathParts, mediaTargetForSource, setLibraryResolvers } from './mediaTarget.ts';
import { MemDir, MemFile } from './memFs.ts';

async function dirAt(root: MemDir, path: string): Promise<MemDir> {
  let d = root;
  for (const seg of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(seg, { create: true });
  return d;
}

async function put(root: MemDir, path: string): Promise<void> {
  const parts = path.split('/');
  const name = parts.pop()!;
  const d = await dirAt(root, parts.join('/'));
  const fh = await d.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(path);
  await w.close();
}

async function has(root: MemDir, path: string): Promise<boolean> {
  const parts = path.split('/');
  const name = parts.pop()!;
  let d: any = root;
  try {
    for (const seg of parts) d = await d.getDirectoryHandle(seg);
    return d.entries.get(name) instanceof MemFile;
  } catch {
    return false;
  }
}

const ALIASES: Record<string, string> = { psx: 'psx', playstation: 'psx', gba: 'gba', snes: 'snes' };
const GEN: Record<string, string> = { psx: '4_32_64bit', gba: '3_portable', snes: '2_16bit' };

function registerLibrary(romsRoot: MemDir, byGen: boolean) {
  setLibraryResolvers({
    romsRoot: () => romsRoot,
    consoleDir: async (code, create) => {
      let d: any = romsRoot;
      for (const seg of byGen ? [GEN[code], code] : [code]) d = await d.getDirectoryHandle(seg, create ? { create: true } : undefined);
      return d;
    },
    consoleOfDirName: (n) => ALIASES[n] || null,
  });
}

test('carriedMediaName: only media suffixes of this ROM', () => {
  assert.equal(carriedMediaName('Contra-image.png', 'Contra', 'Contra (USA)'), 'Contra (USA)-image.png');
  assert.equal(carriedMediaName('Contra.pdf', 'Contra', 'X'), 'X.pdf');
  assert.equal(carriedMediaName('Contra-map2.png', 'Contra', 'X'), 'X-map2.png');
  assert.equal(carriedMediaName('Contra-II.png', 'Contra', 'X'), null);
  assert.equal(carriedMediaName('Contra III-image.png', 'Contra', 'X'), null);
});

test('consoleFromPathParts: the deepest console folder wins', () => {
  assert.equal(consoleFromPathParts(['F:', 'BDRoms', 'psx', 'media'], (n) => ALIASES[n] || null), 'psx');
  assert.equal(consoleFromPathParts(['Skraper', 'media'], (n) => ALIASES[n] || null), null);
});

test('single folder: media from an old base goes to media/<generation>/<console>, never back', async () => {
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'r36s_gen_direct');
  setActiveStorageLayout(layout);
  registerLibrary(layout.dirs.roms, true);
  try {
    const old = new MemDir('BDRoms');
    const oldPsx = await dirAt(old, 'psx');
    const t = await mediaTargetForSource(oldPsx, ['F:', 'BDRoms', 'psx']);
    assert.ok('targetDir' in t);
    const want = await dirAt(root, 'media/4_32_64bit/psx');
    assert.equal((t as any).targetDir, want);
    assert.equal((t as any).romDir, await dirAt(root, 'roms/4_32_64bit/psx'));
    // Неизвестная консоль — пропуск, не на месте. / Unknown console: skipped, not in place.
    const misc = await dirAt(old, 'misc');
    assert.deepEqual(await mediaTargetForSource(misc, ['F:', 'BDRoms', 'misc']), { miss: 'no-console' });
    // Папка внутри базы — её зеркало. / A folder inside the library: its own mirror.
    const inLib = await dirAt(root, 'roms/2_16bit/snes');
    const t2 = await mediaTargetForSource(inLib, ['snes']);
    assert.equal((t2 as any).targetDir, await dirAt(root, 'media/2_16bit/snes'));
    // hackroms сохраняется. / hackroms is kept.
    const hacks = await dirAt(old, 'psx/hackroms');
    const t3 = await mediaTargetForSource(hacks, ['BDRoms', 'psx', 'hackroms']);
    assert.equal((t3 as any).targetDir, await dirAt(root, 'media/4_32_64bit/psx/hackroms'));
  } finally {
    setActiveStorageLayout(null);
    setLibraryResolvers(null);
  }
});

test('separate folders: media from outside goes to the library console folder', async () => {
  setActiveStorageLayout(null);
  const lib = new MemDir('Roms');
  registerLibrary(lib, false);
  try {
    const src = new MemDir('Skraper');
    const t = await mediaTargetForSource(null, ['Skraper', 'media', 'psx']);
    assert.equal((t as any).targetDir, await dirAt(lib, 'psx/media'));
    const inLib = await dirAt(lib, 'gba');
    assert.equal(((await mediaTargetForSource(inLib, ['gba'])) as any).targetDir, await dirAt(lib, 'gba/media'));
    void src;
  } finally {
    setLibraryResolvers(null);
  }
});

test('carryRomMedia: single folder renames mirror and old next-to-ROM media into the mirror', async () => {
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'r36s_flat_console');
  setActiveStorageLayout(layout);
  try {
    const psx = await dirAt(root, 'roms/psx');
    await put(root, 'media/psx/images/Old-image.png');
    await put(root, 'media/psx/manuals/Old.pdf');
    await put(root, 'roms/psx/media/box2dfront/Old.png'); // старое место Skraper / old Skraper place
    await put(root, 'roms/psx/images/Old-thumb.png');
    await put(root, 'media/psx/images/Other-image.png');
    const r = await carryMediaWithRom(psx, psx, 'Old', 'New');
    assert.equal(r.moved, 4);
    assert.ok(await has(root, 'media/psx/images/New-image.png'));
    assert.ok(await has(root, 'media/psx/manuals/New.pdf'));
    assert.ok(await has(root, 'media/psx/box2dfront/New.png'));
    assert.ok(await has(root, 'media/psx/images/New-thumb.png'));
    assert.ok(!(await has(root, 'roms/psx/images/Old-thumb.png')));
    assert.ok(await has(root, 'media/psx/images/Other-image.png'));
    // Перенос в hackroms: медиа в зеркало hackroms. / Move to hackroms: media into the hackroms mirror.
    const hack = await dirAt(root, 'roms/psx/hackroms');
    const r2 = await carryMediaWithRom(psx, hack, 'New', 'New');
    assert.equal(r2.moved, 4);
    assert.ok(await has(root, 'media/psx/hackroms/images/New-image.png'));
    // Назначение вне roms/ — медиа остаётся. / Destination outside roms/: media stays.
    const outside = new MemDir('elsewhere');
    const r3 = await carryMediaWithRom(hack, outside, 'New', 'New');
    assert.equal(r3.moved, 0);
    assert.equal(r3.left, 4);
    assert.equal(outside.entries.size, 0);
  } finally {
    setActiveStorageLayout(null);
  }
});

test('carryRomMedia: separate folders move media into <console>/media, never overwrite', async () => {
  setActiveStorageLayout(null);
  const lib = new MemDir('Roms');
  setSeparateMediaResolvers(() => lib, (n) => ALIASES[n] || null);
  try {
    const psx = await dirAt(lib, 'psx');
    await put(lib, 'psx/images/Old-image.png'); // старое место ArkOS / old ArkOS place
    await put(lib, 'psx/media/box2dfront/Old.png'); // Skraper
    await put(lib, 'psx/media/images/New-image.png'); // уже есть — не затираем / exists: never overwritten
    const r = await carryMediaWithRom(psx, psx, 'Old', 'New');
    assert.equal(r.moved, 1);
    assert.equal(r.left, 1);
    assert.ok(await has(lib, 'psx/media/box2dfront/New.png'));
    assert.ok(await has(lib, 'psx/images/Old-image.png'));
    // hackroms: медиа в <консоль>/media/hackroms. / hackroms: media in <console>/media/hackroms.
    const hack = await dirAt(lib, 'psx/hackroms');
    const r2 = await carryMediaWithRom(psx, hack, 'New', 'New');
    assert.ok(r2.moved >= 2);
    assert.ok(await has(lib, 'psx/media/hackroms/images/New-image.png'));
    assert.ok(await has(lib, 'psx/media/hackroms/box2dfront/New.png'));
  } finally {
    setSeparateMediaResolvers(null, null);
  }
});

test('tidy media: a source outside the library is planned into the library layout, unknown consoles are skipped', async () => {
  const { findConsoleDirsWithMedia } = await import('../utils/mediaNormalize.ts');
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'r36s_gen_direct');
  setActiveStorageLayout(layout);
  registerLibrary(layout.dirs.roms, true);
  try {
    const src = new MemDir('BDRoms');
    await put(src, 'psx/Game.cue');
    await put(src, 'psx/media/box2dfront/Game.png');
    await put(src, 'misc/Thing.bin');
    await put(src, 'misc/media/box2dfront/Thing.png');
    const skipped: string[] = [];
    const found = await findConsoleDirsWithMedia(src as any, 4, {
      resolve: async (d, path) => {
        const r = await mediaTargetForSource(d, ['BDRoms', ...path.split('/').filter(Boolean)]);
        return 'targetDir' in r ? (r as any) : null;
      },
      onSkip: (p) => skipped.push(p),
    });
    assert.equal(found.length, 1);
    assert.equal(found[0].path, 'psx/media');
    assert.equal(found[0].targetDir, await dirAt(root, 'media/4_32_64bit/psx'));
    assert.equal(found[0].romDir, await dirAt(root, 'roms/4_32_64bit/psx'));
    assert.deepEqual(skipped, ['misc']);
  } finally {
    setActiveStorageLayout(null);
    setLibraryResolvers(null);
  }
});

test('tidy media, separate folders: Skraper folders stay as they are, a merged images/<rom>-thumb goes back to screenshot/', async () => {
  const { findConsoleDirsWithMedia, planConsoleMedia } = await import('../utils/mediaNormalize.ts');
  setActiveStorageLayout(null);
  const lib = new MemDir('Roms');
  registerLibrary(lib, false);
  setSeparateMediaResolvers(() => lib, (n) => ALIASES[n] || null);
  try {
    await put(lib, 'psx/Game.cue');
    await put(lib, 'psx/media/box2dfront/Game.png');
    await put(lib, 'psx/media/images/Game-thumb.png');
    const found = await findConsoleDirsWithMedia(lib as any, 4, {
      resolve: async (d, path) => {
        const r = await mediaTargetForSource(d, ['Roms', ...path.split('/').filter(Boolean)]);
        return 'targetDir' in r ? (r as any) : null;
      },
    });
    assert.equal(found.length, 1);
    const media = await dirAt(lib, 'psx/media');
    assert.equal(found[0].targetDir, media);
    const plan = await planConsoleMedia(found[0].dir as any, found[0].path, {
      romDir: found[0].romDir as any,
      targetDir: found[0].targetDir as any,
      direct: found[0].direct,
    });
    const moves = plan.actions.filter((a: any) => a.type === 'move').map((a: any) => `${a.from} -> ${a.to}`);
    // Папки Skraper не трогаются, слитый файл возвращается в папку вида. / Skraper folders stay, the merged file goes back.
    assert.deepEqual(moves, ['images/Game-thumb.png -> screenshot/Game.png']);
  } finally {
    setLibraryResolvers(null);
    setSeparateMediaResolvers(null, null);
  }
});

test('tidy media, separate folders: old images/ next to the ROMs moves into <console>/media', async () => {
  const { findConsoleDirsWithMedia, planConsoleMedia } = await import('../utils/mediaNormalize.ts');
  setActiveStorageLayout(null);
  const lib = new MemDir('Roms');
  registerLibrary(lib, false);
  setSeparateMediaResolvers(() => lib, (n) => ALIASES[n] || null);
  try {
    await put(lib, 'psx/Game.cue');
    await put(lib, 'psx/images/Game-image.png');
    await put(lib, 'psx/videos/Game-video.mp4');
    const found = await findConsoleDirsWithMedia(lib as any, 4, {
      resolve: async (d, path) => {
        const r = await mediaTargetForSource(d, ['Roms', ...path.split('/').filter(Boolean)]);
        return 'targetDir' in r ? (r as any) : null;
      },
    });
    assert.equal(found.length, 1);
    const plan = await planConsoleMedia(found[0].dir as any, found[0].path, {
      romDir: found[0].romDir as any,
      targetDir: found[0].targetDir as any,
      direct: found[0].direct,
    });
    const moves = plan.actions.filter((a: any) => a.type === 'move').map((a: any) => `${a.from} -> ${a.to}`).sort();
    assert.deepEqual(moves, ['images/Game-image.png -> boxes/Game.png', 'videos/Game-video.mp4 -> videos/Game.mp4']);
    assert.equal(plan.targetDir, await dirAt(lib, 'psx/media'));
  } finally {
    setLibraryResolvers(null);
    setSeparateMediaResolvers(null, null);
  }
});

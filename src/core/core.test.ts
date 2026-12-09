// Ядро путей и файл библиотеки: сценарии из жалоб (медиа в старое место, мусор в корне,
// две базы, база из кеша). / Path core and library file: the reported scenarios.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureStorageLayout,
  isInsideActiveLayout,
  libraryDbDirFor,
  mediaSearchDirsFor,
  mediaWriteDirFor,
  resolvePickedFolder,
  romsRootFor,
  setActiveStorageLayout,
  LAYOUT_DIR_IDS,
} from './storage.ts';
import {
  buildLibraryFile,
  parseLibraryFile,
  readLibraryFile,
  tidyLayoutRoot,
  toStoredRow,
  writeLibraryFile,
} from './libraryFile.ts';
import { MemDir, MemFile } from './memFs.ts';

async function dirAt(root: MemDir, path: string): Promise<MemDir> {
  let d = root;
  for (const seg of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(seg, { create: true });
  return d;
}

async function fileText(dir: MemDir, name: string): Promise<string | null> {
  const e = dir.entries.get(name);
  return e instanceof MemFile ? new TextDecoder().decode(e.data) : null;
}

async function newLayout(name = 'AegisROM') {
  const root = new MemDir(name);
  const { layout } = await ensureStorageLayout(root, 'r36s_gen_direct');
  return { root, layout };
}

test('resolvePickedFolder: the single-folder root goes to roms/, a plain folder stays', async () => {
  setActiveStorageLayout(null);
  const { root, layout } = await newLayout();
  const picked = await resolvePickedFolder(root);
  assert.equal(picked.dir, layout.dirs.roms);
  assert.ok(picked.layout);
  const plain = new MemDir('bdrom');
  const p2 = await resolvePickedFolder(plain);
  assert.equal(p2.dir, plain);
  assert.equal(p2.layout, null);
  // Ничего лишнего в простой папке. / Nothing created in a plain folder.
  assert.equal(plain.entries.size, 0);
});

test('mediaWriteDirFor: media goes to media/<path under roms/>, never to an old location', async () => {
  const { root, layout } = await newLayout();
  setActiveStorageLayout(layout);
  try {
    const romDir = await dirAt(root, 'roms/2_16bit/snes');
    const out = await mediaWriteDirFor(romDir);
    assert.equal(out, await dirAt(root, 'media/2_16bit/snes'));

    // Ром из старой базы (папка-источник мастера): писать туда нельзя. / A ROM in the old library: no write.
    const old = new MemDir('bdrom');
    const oldSnes = await dirAt(old, 'snes');
    assert.equal(await mediaWriteDirFor(oldSnes), null);
    assert.equal(oldSnes.entries.size, 0);

    // В корне единой папки ничего, кроме раскладки. / Nothing but the layout in the root.
    const names = [...root.entries.keys()].sort();
    assert.deepEqual(names, [...LAYOUT_DIR_IDS, 'aegisrom-layout.json'].sort());
  } finally {
    setActiveStorageLayout(null);
  }
});

test('mediaWriteDirFor without a single folder writes to <console>/media (separate folders)', async () => {
  setActiveStorageLayout(null);
  const d = new MemDir('snes');
  assert.equal(await mediaWriteDirFor(d), d.entries.get('media'));
  assert.equal(await mediaWriteDirFor(null), null);
});

test('mediaSearchDirsFor: the media/ mirror first, then next to the ROM', async () => {
  const { root, layout } = await newLayout();
  setActiveStorageLayout(layout);
  try {
    const romDir = await dirAt(root, 'roms/2_16bit/snes');
    assert.deepEqual(await mediaSearchDirsFor(romDir), [romDir]);
    const mirror = await dirAt(root, 'media/2_16bit/snes');
    assert.deepEqual(await mediaSearchDirsFor(romDir), [mirror, romDir]);
  } finally {
    setActiveStorageLayout(null);
  }
});

test('romsRootFor and isInsideActiveLayout', async () => {
  const { root, layout } = await newLayout();
  const old = new MemDir('bdrom');
  setActiveStorageLayout(null);
  assert.equal(romsRootFor(old), old);
  assert.equal(await isInsideActiveLayout(old), false);
  setActiveStorageLayout(layout);
  try {
    assert.equal(romsRootFor(old), layout.dirs.roms);
    assert.equal(await isInsideActiveLayout(await dirAt(root, 'roms/1_8bit/nes')), true);
    assert.equal(await isInsideActiveLayout(old), false);
    assert.equal(libraryDbDirFor(layout.dirs.roms), layout.dirs.base);
  } finally {
    setActiveStorageLayout(null);
  }
});

test('library file: session fields are dropped, games round-trip through base/', async () => {
  const { layout } = await newLayout();
  const row = {
    id: 'r1',
    title: 'Chrono Trigger',
    fileObj: { big: true },
    parentHandle: {},
    boxArtUrl: 'blob:http://x/1',
    videoUrl: 'https://example.com/v.mp4',
    media: { image: 'blob:x', marquee: 'https://m/1.png' },
    discs: [{ id: 'd1', fileObj: {}, parentHandle: {} }],
  };
  const stored = toStoredRow(row) as any;
  assert.equal(stored.fileObj, undefined);
  assert.equal(stored.parentHandle, undefined);
  assert.equal(stored.boxArtUrl, undefined);
  assert.equal(stored.videoUrl, 'https://example.com/v.mp4');
  assert.deepEqual(stored.media, { marquee: 'https://m/1.png' });
  assert.equal(stored.discs[0].fileObj, undefined);

  const payload = buildLibraryFile({ name: 'AegisROM/base', libraryPath: 'AegisROM/base', rows: [row], state: { records: [] } });
  await writeLibraryFile(layout.dirs.base, payload);
  const back = await readLibraryFile(layout.dirs.base);
  assert.equal(back?.rows?.length, 1);
  assert.equal(back?.rows?.[0].title, 'Chrono Trigger');
  assert.deepEqual(back?.state, { records: [] });
  // Файл в base/, а не в корне. / The file is in base/, not in the root.
  assert.equal(layout.root.entries.has('aegisrom_db.json'), false);
});

test('parseLibraryFile reads old files: state only, a bare row list, junk', () => {
  const old = parseLibraryFile(JSON.stringify({ version: '0.7.2', records: [{ id: 'a' }], exportedAt: 'x', manualEdits: {} }));
  assert.equal(old?.rows, null);
  assert.deepEqual(old?.state, { version: '0.7.2', records: [{ id: 'a' }] });
  const arr = parseLibraryFile('[{"id":"1"}]');
  assert.equal(arr?.rows?.length, 1);
  const exp = parseLibraryFile(JSON.stringify({ aegisDatabaseFormat: '0.5', rows: [{ id: '1' }, { id: '2' }] }));
  assert.equal(exp?.rows?.length, 2);
  assert.equal(parseLibraryFile('nope'), null);
  assert.equal(parseLibraryFile('{"a":1}'), null);
});

test('tidyLayoutRoot: stray root db goes to base/, empty junk folders go, non-empty stay', async () => {
  const { root, layout } = await newLayout();
  // Как раньше делал выбор папки без включённой раскладки. / What the folder picker used to leave.
  const stray = await root.getFileHandle('aegisrom_db.json', { create: true });
  let w = await stray.createWritable();
  await w.write('{"records":[]}');
  await w.close();
  await root.getDirectoryHandle('images', { create: true });
  await root.getDirectoryHandle('marquees', { create: true });
  const videos = await root.getDirectoryHandle('videos', { create: true });
  await videos.getFileHandle('Game-video.mp4', { create: true });
  await layout.dirs.roms.getDirectoryHandle('roms', { create: true });

  const res = await tidyLayoutRoot(layout);
  assert.equal(res.movedDb, 'aegisrom_db.json');
  assert.equal(root.entries.has('aegisrom_db.json'), false);
  assert.equal(await fileText(layout.dirs.base, 'aegisrom_db.json'), '{"records":[]}');
  assert.deepEqual(res.removedDirs.sort(), ['images', 'marquees', 'roms/roms']);
  assert.deepEqual(res.keptDirs, ['videos']);
  assert.ok(root.entries.has('videos'));

  // Второй лишний файл при готовом base/ не затирает его. / A second stray file keeps base/ intact.
  const stray2 = await root.getFileHandle('aegisrom_db.json', { create: true });
  w = await stray2.createWritable();
  await w.write('{"records":[1]}');
  await w.close();
  const res2 = await tidyLayoutRoot(layout);
  assert.equal(res2.movedDb, 'aegisrom_db.from-root.json');
  assert.equal(await fileText(layout.dirs.base, 'aegisrom_db.json'), '{"records":[]}');
  assert.equal(await fileText(layout.dirs.base, 'aegisrom_db.from-root.json'), '{"records":[1]}');
});

import { normalizeDataMode, pickStartDb } from './dataLocation.ts';

test('dataLocation: режим данных / data mode', () => {
  assert.equal(normalizeDataMode('portable', true), 'portable');
  assert.equal(normalizeDataMode('custom', true), 'custom');
  assert.equal(normalizeDataMode(undefined, true), 'installed');
  assert.equal(normalizeDataMode('portable', false), 'browser');
});

test('pickStartDb: своя база важнее демо / own database wins over demo', () => {
  const demo = [{ id: 'db_master_full', rows: [1, 2] }, { id: 'db_portable_retro', rows: [1] }];
  assert.equal(pickStartDb(demo, null), 'db_master_full');
  const withOwn = [...demo, { id: 'db_x', rows: [1] }, { id: 'db_scanned_live', rows: [1, 2, 3] }];
  assert.equal(pickStartDb(withOwn, null), 'db_scanned_live');
  assert.equal(pickStartDb(withOwn, 'db_x'), 'db_x');
  // Последней была демо, но своя есть: открываем свою. / Last was demo but an own one exists.
  assert.equal(pickStartDb(withOwn, 'db_master_full'), 'db_scanned_live');
  assert.equal(pickStartDb(withOwn, 'gone'), 'db_scanned_live');
});

import { serviceDirWithLegacy } from './storage.ts';

test('serviceDirWithLegacy: .aegis-saves из roms/ уезжает в base/saves-history / legacy folder moves to base/', async () => {
  const { root, layout } = await newLayout();
  setActiveStorageLayout(layout);
  try {
    const snes = await dirAt(root, 'roms/snes');
    const old = await dirAt(snes, '.aegis-saves/Game');
    await old.getFileHandle('20261120-131830.srm', { create: true });
    const hist = await serviceDirWithLegacy(snes, 'saves-history', '.aegis-saves', false);
    assert.ok(hist);
    assert.equal(hist, await dirAt(root, 'base/saves-history/snes'));
    assert.ok((await dirAt(hist, 'Game')).entries.has('20261120-131830.srm'));
    assert.equal(snes.entries.has('.aegis-saves'), false);
    // Без старой папки и без create ничего не создаётся. / Nothing created without legacy and create.
    const nes = await dirAt(root, 'roms/nes');
    assert.equal(await serviceDirWithLegacy(nes, 'saves-history', '.aegis-saves', false), null);
  } finally {
    setActiveStorageLayout(null);
  }
  // Вне единой папки — старое место. / Outside the single folder, the old place.
  const plain = new MemDir('games');
  const h = await serviceDirWithLegacy(plain, 'media-versions', '.aegis-media', true);
  assert.equal(h, plain.entries.get('.aegis-media'));
});

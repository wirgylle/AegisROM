// Тесты удаления ромов: `npm test`. / ROM deletion tests: `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  collectGameFiles,
  filesToRemove,
  indexRemainingRows,
  protectFolderSiblings,
  removeIfEmpty,
  runDelete,
  splitShared,
  summarizePlan,
  type DeleteCategory,
  type DeleteGameInput,
  type DeletePlan,
} from './romDelete.ts';

// Папка в памяти, как FileSystemDirectoryHandle. / An in-memory folder like FileSystemDirectoryHandle.
type Tree = { [name: string]: string | Tree };
function dir(name: string, tree: Tree): any {
  return {
    kind: 'directory',
    name,
    tree,
    async *values() {
      for (const [k, v] of Object.entries(tree)) yield typeof v === 'string' ? file(tree, k) : dir(k, v);
    },
    async getDirectoryHandle(n: string) {
      const v = tree[n];
      if (!v || typeof v === 'string') throw Object.assign(new Error('nf'), { name: 'NotFoundError' });
      return dir(n, v);
    },
    async getFileHandle(n: string) {
      if (typeof tree[n] !== 'string') throw Object.assign(new Error('nf'), { name: 'NotFoundError' });
      return file(tree, n);
    },
    async removeEntry(n: string) {
      if (tree[n] === undefined) throw Object.assign(new Error('nf'), { name: 'NotFoundError' });
      delete tree[n];
    },
  };
}
function file(tree: Tree, name: string): any {
  return {
    kind: 'file',
    name,
    async getFile() {
      return new File([tree[name] as string], name);
    },
  };
}

const ALL: Set<DeleteCategory> = new Set(['media', 'manual', 'saves', 'copies', 'patches']);
const romExt = (n: string) => /\.(nes|sfc|smc|zip|7z|chd|cue|bin|iso|md|gba)$/i.test(n);

function single(root: Tree, consoleName: string, fileName: string, extra: Partial<DeleteGameInput> = {}): DeleteGameInput {
  const d = dir(consoleName, root[consoleName] as Tree);
  const stem = fileName.replace(/\.[^.]+$/, '');
  return {
    rowId: fileName,
    title: stem,
    units: [{ fileName, dirKey: consoleName, dir: d }],
    multi: false,
    mediaStems: [stem],
    mediaBases: [{ dir: d, label: consoleName }],
    ...extra,
  };
}

test('collects the ROM, saves, save history, copies, patches, media and manuals of a game', async () => {
  const root: Tree = {
    SNES: {
      'Chrono Trigger (USA).sfc': 'rom',
      'Chrono Trigger (USA).srm': 'save',
      'Chrono Trigger (USA).state1': 'st',
      'Chrono Trigger (USA).ips': 'p1',
      'Other.sfc': 'other',
      'Other.srm': 'other-save',
      '.aegis-saves': { 'Chrono Trigger (USA)': { '20261120-131830.srm': 'old' } },
      '.aegis-copies': { 'Chrono Trigger (USA).smc': 'copy' },
      patch: { 'Chrono Trigger (USA).bps': 'p2', 'Other.bps': 'p3' },
      images: { 'Chrono Trigger (USA).png': 'img', 'Other.png': 'img2' },
      manuals: { 'Chrono Trigger (USA).pdf': 'pdf' },
      videos: { 'Chrono Trigger (USA).mp4': 'vid' },
    },
  };
  const files = await collectGameFiles(single(root, 'SNES', 'Chrono Trigger (USA).sfc'));
  const got = files.map((f) => `${f.kind}:${f.display}`).sort();
  assert.deepEqual(got, [
    'copy:SNES/.aegis-copies/Chrono Trigger (USA).smc',
    'manual:SNES/manuals/Chrono Trigger (USA).pdf',
    'media:SNES/images/Chrono Trigger (USA).png',
    'media:SNES/videos/Chrono Trigger (USA).mp4',
    'patch:SNES/Chrono Trigger (USA).ips',
    'patch:SNES/patch/Chrono Trigger (USA).bps',
    'rom:SNES/Chrono Trigger (USA).sfc',
    'save:SNES/Chrono Trigger (USA).srm',
    'save:SNES/Chrono Trigger (USA).state1',
    'saveHistory:SNES/.aegis-saves/Chrono Trigger (USA)/20261120-131830.srm',
  ]);
  assert.equal(files.find((f) => f.kind === 'rom')?.size, 3);
});

test('a .cue game takes all its tracks', async () => {
  const root: Tree = {
    PSX: {
      'Game (USA).cue': 'FILE "Game (USA) (Track 1).bin" BINARY\n  TRACK 01 MODE2/2352\nFILE "Game (USA) (Track 2).bin" BINARY\n  TRACK 02 AUDIO\n',
      'Game (USA) (Track 1).bin': 'a',
      'Game (USA) (Track 2).bin': 'b',
      'Unrelated.bin': 'x',
    },
  };
  const files = await collectGameFiles(single(root, 'PSX', 'Game (USA).cue'));
  assert.deepEqual(
    files.map((f) => `${f.kind}:${f.name}`).sort(),
    ['rom:Game (USA).cue', 'track:Game (USA) (Track 1).bin', 'track:Game (USA) (Track 2).bin']
  );
});

test('a multi-disc game goes whole: every disc, the .m3u in both places, saves by the .m3u name', async () => {
  const root: Tree = {
    PSX: {
      'Final Fantasy VIII.m3u': 'Final Fantasy VIII/FF8 (Disc 1).chd\n',
      'Final Fantasy VIII.srm': 'save',
      'Final Fantasy VIII': {
        'FF8 (Disc 1).chd': '1',
        'FF8 (Disc 2).chd': '22',
        'FF8 (Disc 3).chd': '333',
        'FF8 (Disc 4).chd': '4444',
        'Final Fantasy VIII.m3u': 'x',
      },
      images: { 'Final Fantasy VIII.png': 'img' },
    },
  };
  const consoleDir = dir('PSX', root.PSX as Tree);
  const discDir = dir('Final Fantasy VIII', (root.PSX as Tree)['Final Fantasy VIII'] as Tree);
  const files = await collectGameFiles({
    rowId: 'ff8',
    title: 'Final Fantasy VIII',
    multi: true,
    units: [1, 2, 3, 4].map((n) => ({ fileName: `FF8 (Disc ${n}).chd`, dirKey: 'PSX/Final Fantasy VIII', dir: discDir })),
    consoleDir,
    consoleDirKey: 'PSX',
    m3uFileName: 'Final Fantasy VIII.m3u',
    mediaStems: ['Final Fantasy VIII'],
    mediaBases: [{ dir: consoleDir, label: 'PSX' }],
  });
  const got = files.map((f) => `${f.kind}:${f.display}`).sort();
  assert.deepEqual(got, [
    'media:PSX/images/Final Fantasy VIII.png',
    'playlist:PSX/Final Fantasy VIII.m3u',
    'playlist:PSX/Final Fantasy VIII/Final Fantasy VIII.m3u',
    'rom:PSX/Final Fantasy VIII/FF8 (Disc 1).chd',
    'rom:PSX/Final Fantasy VIII/FF8 (Disc 2).chd',
    'rom:PSX/Final Fantasy VIII/FF8 (Disc 3).chd',
    'rom:PSX/Final Fantasy VIII/FF8 (Disc 4).chd',
    'save:PSX/Final Fantasy VIII.srm',
  ]);
  const plan: DeletePlan = { games: [{ rowId: 'ff8', title: 'FF8', files, missing: false }], kept: [], trash: false };
  const sum = summarizePlan(plan, ALL);
  assert.equal(sum.byCategory.rom.count, 6);
  assert.equal(sum.byCategory.rom.size, 1 + 2 + 3 + 4 + 'Final Fantasy VIII/FF8 (Disc 1).chd\n'.length + 1);
  assert.equal(sum.count, 8);
});

test('files another ROM needs stay: same file in another record, a track of another .cue, same-name media', async () => {
  const root: Tree = {
    PSX: {
      'Game (USA).cue': 'FILE "Shared.bin" BINARY\n',
      'Game (USA) Fixed.cue': 'FILE "Shared.bin" BINARY\n',
      'Shared.bin': 'bin',
      images: { 'Game (USA).png': 'img' },
    },
  };
  const g = single(root, 'PSX', 'Game (USA).cue');
  const files = await collectGameFiles(g);
  const idx = indexRemainingRows(
    [
      { id: 'Game (USA).cue', relativePath: 'PSX/Game (USA).cue' },
      { id: 'dupe', title: 'Dupe record', relativePath: 'PSX/Game (USA).cue' },
    ],
    new Set(['Game (USA).cue'])
  );
  await protectFolderSiblings(idx, dir('PSX', root.PSX as Tree), 'PSX', new Set(files.map((f) => `psx/${f.name.toLowerCase()}`)), romExt);
  const { remove, kept } = splitShared(files, idx);
  // Та же запись в базе дважды: файл рома и его медиа остаются. / The same record twice: ROM file and media stay.
  assert.deepEqual(remove.map((f) => f.name), []);
  assert.deepEqual(
    kept.map((k) => `${k.file.name}:${k.reason}`).sort(),
    ['Game (USA).cue:used', 'Game (USA).png:sharedName', 'Shared.bin:used']
  );
});

test('loose media match: "Contra (Japan)" removes its own picture but not the one of "Contra (USA)"', async () => {
  const root: Tree = {
    NES: {
      'Contra (Japan).nes': 'j',
      'Contra (USA).nes': 'u',
      images: { 'Contra (Japan).png': 'jp', 'Contra (USA).png': 'us', 'Contra.png': 'generic' },
    },
  };
  const g = single(root, 'NES', 'Contra (Japan).nes');
  const files = await collectGameFiles(g);
  const idx = indexRemainingRows(
    [
      { id: 'Contra (Japan).nes', relativePath: 'NES/Contra (Japan).nes' },
      { id: 'usa', title: 'Contra (USA)', relativePath: 'NES/Contra (USA).nes' },
    ],
    new Set(['Contra (Japan).nes'])
  );
  const { remove, kept } = splitShared(files, idx);
  assert.deepEqual(remove.map((f) => f.name).sort(), ['Contra (Japan).nes', 'Contra (Japan).png']);
  assert.deepEqual(kept.map((k) => `${k.file.name}>${k.by}`).sort(), ['Contra (USA).png>Contra (USA).nes', 'Contra.png>Contra (USA).nes']);
});

test('a ROM file on disk that is not in the database protects saves with its name', async () => {
  const root: Tree = { MD: { 'Sonic.md': 'a', 'Sonic.zip': 'b', 'Sonic.srm': 's' } };
  const g = single(root, 'MD', 'Sonic.md');
  const files = await collectGameFiles(g);
  const idx = indexRemainingRows([], new Set(['Sonic.md']));
  await protectFolderSiblings(idx, dir('MD', root.MD as Tree), 'MD', new Set(['md/sonic.md']), romExt);
  const { remove, kept } = splitShared(files, idx);
  assert.deepEqual(remove.map((f) => f.name), ['Sonic.md']);
  assert.deepEqual(kept.map((k) => `${k.file.name}>${k.by}`), ['Sonic.srm>Sonic.zip']);
});

test('disabled groups are not deleted, ROM files always are', async () => {
  const root: Tree = { GBA: { 'Game.gba': 'r', 'Game.sav': 's', images: { 'Game.png': 'i' } } };
  const files = await collectGameFiles(single(root, 'GBA', 'Game.gba'));
  const plan: DeletePlan = { games: [{ rowId: 'x', title: 'Game', files, missing: false }], kept: [], trash: false };
  assert.deepEqual(filesToRemove(plan, new Set(['media'])).map((f) => f.name).sort(), ['Game.gba', 'Game.png']);
  assert.deepEqual(filesToRemove(plan, new Set()).map((f) => f.name), ['Game.gba']);
  assert.equal(summarizePlan(plan, new Set()).count, 1);
});

test('runDelete through the folder removes files; a failed ROM file keeps its record', async () => {
  const tree: Tree = { 'A.nes': '1', 'A.srm': '2', 'B.nes': '3' };
  const d = dir('NES', tree);
  const mk = (rowId: string, name: string, kind: any) => ({ rowId, kind, dir: d, name, display: name, size: 1, ownerDir: 'nes', stem: name, exact: true, key: name });
  const locked = { ...mk('b', 'B.nes', 'rom'), dir: { removeEntry: async () => { throw Object.assign(new Error('locked'), { name: 'NoModificationAllowedError' }); } } };
  const res = await runDelete([mk('a', 'A.nes', 'rom'), mk('a', 'A.srm', 'save'), locked], ['a', 'b']);
  assert.equal(res.mode, 'permanent');
  assert.deepEqual(Object.keys(tree), ['B.nes']);
  assert.deepEqual(res.removableRowIds, ['a']);
  assert.equal(res.failed.length, 1);
});

test('runDelete with the Recycle Bin never falls back to deleting for good', async () => {
  const tree: Tree = { 'A.nes': '1' };
  const d = dir('NES', tree);
  const f = { rowId: 'a', kind: 'rom' as const, dir: d, name: 'A.nes', display: 'A.nes', size: 1, ownerDir: 'nes', stem: 'A', exact: true, key: 'a' };
  const failed = await runDelete([f], ['a'], { trash: async () => ({ ok: false, error: 'bin full' }), pathOf: () => 'C:/r/NES/A.nes' });
  assert.equal(failed.mode, 'trash');
  assert.deepEqual(Object.keys(tree), ['A.nes']);
  assert.deepEqual(failed.removableRowIds, []);
  const sent: string[][] = [];
  const ok = await runDelete([f], ['a'], { trash: async (p) => (sent.push(p), { ok: true }), pathOf: () => 'C:/r/NES/A.nes' });
  assert.deepEqual(sent, [['C:/r/NES/A.nes']]);
  assert.deepEqual(ok.removableRowIds, ['a']);
  // Без пути у файла корзина не используется для него, запись остаётся. / No path: the record stays.
  const noPath = await runDelete([f], ['a'], { trash: async () => ({ ok: true }), pathOf: () => null });
  assert.deepEqual(noPath.removableRowIds, []);
});

test('removeIfEmpty removes only an empty folder', async () => {
  const tree: Tree = { empty: {}, full: { 'x.txt': '1' } };
  const d = dir('root', tree);
  assert.equal(await removeIfEmpty(d, 'empty'), true);
  assert.equal(await removeIfEmpty(d, 'full'), false);
  assert.deepEqual(Object.keys(tree), ['full']);
});

test('a .gdi game takes its tracks', async () => {
  const root: Tree = {
    DC: {
      'Shenmue.gdi': '3\n1 0 4 2352 "track01.bin" 0\n2 756 0 2352 track02.raw 0\n3 45000 4 2352 "track03.bin" 0\n',
      'track01.bin': 'a',
      'track02.raw': 'b',
      'track03.bin': 'c',
      'track04.bin': 'other',
    },
  };
  const files = await collectGameFiles(single(root, 'DC', 'Shenmue.gdi'));
  assert.deepEqual(files.map((f) => f.name).sort(), ['Shenmue.gdi', 'track01.bin', 'track02.raw', 'track03.bin']);
});

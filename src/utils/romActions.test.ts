// Тесты действий над ромом: `npm test`. / ROM action tests: `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COPIES_DIR,
  companionNewName,
  findPreparedCopy,
  listPreparedCopies,
  mediaTargetFor,
  planRomRename,
  removeRelFile,
  renamePreparedCopies,
  renameRomInDir,
  sanitizeFileStem,
  sourceExtFor,
} from './romActions.ts';
import { classifyGameMediaFile } from './gameMediaKinds.ts';

// Папка в памяти с записью, как FileSystemDirectoryHandle (без move: проверяем запасной путь).
// An in-memory writable folder like FileSystemDirectoryHandle (no move: the fallback path is tested).
type Tree = { [name: string]: string | Tree };
function dir(name: string, tree: Tree): any {
  return {
    kind: 'directory',
    name,
    tree,
    async *values() {
      for (const [k, v] of Object.entries(tree)) yield typeof v === 'string' ? file(tree, k) : dir(k, v);
    },
    async getDirectoryHandle(n: string, o?: { create?: boolean }) {
      if (tree[n] === undefined && o?.create) tree[n] = {};
      const v = tree[n];
      if (!v || typeof v === 'string') throw Object.assign(new Error('nf'), { name: 'NotFoundError' });
      return dir(n, v);
    },
    async getFileHandle(n: string, o?: { create?: boolean }) {
      if (tree[n] === undefined && o?.create) tree[n] = '';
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
    async createWritable() {
      // Настоящий WritableStream (для pipeTo) с write/close, как у FileSystemWritableFileStream.
      // A real WritableStream (for pipeTo) with write/close, like FileSystemWritableFileStream.
      let buf = '';
      const ws: any = new WritableStream({
        write(chunk: any) {
          buf += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString();
        },
        close() {
          tree[name] = buf;
        },
      });
      ws.write = async (d: any) => {
        buf += typeof d === 'string' ? d : await new Blob([d]).text();
      };
      ws.close = async () => {
        tree[name] = buf;
      };
      return ws;
    },
  };
}

test('sanitizeFileStem drops forbidden characters and trailing dots', () => {
  assert.equal(sanitizeFileStem('  Final Fantasy: VII?  '), 'Final Fantasy VII');
  assert.equal(sanitizeFileStem('Game...'), 'Game');
  assert.equal(sanitizeFileStem('a/b\\c'), 'a b c');
  assert.equal(sanitizeFileStem('   '), '');
});

test('sourceExtFor: .cue counts as a track bundle', () => {
  assert.equal(sourceExtFor('Game.cue'), '.bin+.cue');
  assert.equal(sourceExtFor('Game.cue', ['Game.img']), '.img+.cue');
  assert.equal(sourceExtFor('Game.ISO'), '.iso');
});

test('companion names follow the ROM name only when they start with it', () => {
  assert.equal(companionNewName('Crash (Track 2).bin', 'Crash', 'Crash Bandicoot'), 'Crash Bandicoot (Track 2).bin');
  assert.equal(companionNewName('other.bin', 'Crash', 'Crash Bandicoot'), 'other.bin');
  const plan = planRomRename('Crash.cue', ['Crash (Track 1).bin', 'x.bin'], 'Crash Bandicoot (Europe)');
  assert.deepEqual(plan.main, { from: 'Crash.cue', to: 'Crash Bandicoot (Europe).cue' });
  assert.deepEqual(plan.companions, [{ from: 'Crash (Track 1).bin', to: 'Crash Bandicoot (Europe) (Track 1).bin' }]);
});

test('renameRomInDir renames a .cue with its tracks and rewrites the .cue', async () => {
  const tree: Tree = {
    'Crash.cue': 'FILE "Crash (Track 1).bin" BINARY\n  TRACK 01 MODE2/2352\nFILE "Crash (Track 2).bin" BINARY\n  TRACK 02 AUDIO',
    'Crash (Track 1).bin': 'D1',
    'Crash (Track 2).bin': 'D2',
  };
  const d = dir('psx', tree);
  const res = await renameRomInDir(d, 'Crash.cue', ['Crash (Track 1).bin', 'Crash (Track 2).bin'], 'Crash Bandicoot');
  assert.equal(res.ok, true);
  assert.equal(res.newName, 'Crash Bandicoot.cue');
  assert.deepEqual(Object.keys(tree).sort(), ['Crash Bandicoot (Track 1).bin', 'Crash Bandicoot (Track 2).bin', 'Crash Bandicoot.cue']);
  assert.match(tree['Crash Bandicoot.cue'] as string, /FILE "Crash Bandicoot \(Track 1\)\.bin" BINARY/);
  assert.match(tree['Crash Bandicoot.cue'] as string, /FILE "Crash Bandicoot \(Track 2\)\.bin" BINARY/);
  assert.equal(tree['Crash Bandicoot (Track 2).bin'], 'D2');
});

test('renameRomInDir refuses to overwrite and keeps the same name', async () => {
  const tree: Tree = { 'A.sfc': '1', 'B.sfc': '2' };
  const d = dir('snes', tree);
  assert.deepEqual(await renameRomInDir(d, 'A.sfc', [], 'B'), { ok: false, code: 'renameExists', params: { name: 'B.sfc' } });
  assert.equal((await renameRomInDir(d, 'A.sfc', [], 'A')).code, 'renameSame');
  assert.deepEqual(Object.keys(tree).sort(), ['A.sfc', 'B.sfc']);
  const ok = await renameRomInDir(d, 'A.sfc', [], 'Super A');
  assert.equal(ok.ok, true);
  assert.deepEqual(Object.keys(tree).sort(), ['B.sfc', 'Super A.sfc']);
});

test('prepared copies: found, listed, renamed', async () => {
  const tree: Tree = { 'Game.iso': 'ISO', [COPIES_DIR]: { 'Game.chd': 'CHD', 'Other.chd': 'O', 'Empty.chd': '' } };
  const d = dir('psx', tree);
  assert.equal(await (await findPreparedCopy(d, 'Game.iso', '.chd'))!.text(), 'CHD');
  assert.equal(await findPreparedCopy(d, 'Game.iso', '.cso'), null);
  assert.equal(await findPreparedCopy(d, 'Empty.iso', '.chd'), null, 'an empty copy is not used');
  assert.equal(await findPreparedCopy(dir('x', {}), 'Game.iso', '.chd'), null);
  assert.deepEqual((await listPreparedCopies(d, ['game'])).map((c) => c.name), ['Game.chd']);
  assert.equal(await renamePreparedCopies(d, 'Game', 'Game (USA)'), 1);
  assert.deepEqual(Object.keys(tree[COPIES_DIR] as Tree).sort(), ['Empty.chd', 'Game (USA).chd', 'Other.chd']);
});

test('mediaTargetFor gives names the media scanner classifies back', () => {
  const cases: Array<[Parameters<typeof mediaTargetFor>[0], string]> = [
    ['boxart', 'cover.jpg'],
    ['snap', 'shot.png'],
    ['title', 't.png'],
    ['marquee', 'logo.png'],
    ['video', 'clip.mp4'],
    ['fanart', 'f.jpg'],
    ['support', 'c.png'],
    ['map', 'm.png'],
    ['manual', 'man.pdf'],
  ];
  for (const [kind, picked] of cases) {
    const tgt = mediaTargetFor(kind, 'Sonic (USA)', picked);
    const c = classifyGameMediaFile(tgt.name, tgt.dir);
    assert.deepEqual(c, { kind, stem: 'Sonic (USA)' }, `${kind}: ${tgt.dir}/${tgt.name}`);
  }
  assert.equal(mediaTargetFor('boxart', 'X', 'a.jpg').field, 'image');
  assert.equal(mediaTargetFor('snap', 'X', 'a.png').field, 'thumbnail');
  assert.equal(mediaTargetFor('fanart', 'X', 'a.png').field, undefined);
});

test('removeRelFile removes by path and rejects ..', async () => {
  const tree: Tree = { media: { box2dfront: { 'A.png': '1' } } };
  const d = dir('nes', tree);
  assert.equal(await removeRelFile(d, '../x.png'), false);
  assert.equal(await removeRelFile(d, 'media/box2dfront/A.png'), true);
  assert.deepEqual((tree.media as Tree).box2dfront, {});
  assert.equal(await removeRelFile(d, 'media/box2dfront/A.png'), false);
});

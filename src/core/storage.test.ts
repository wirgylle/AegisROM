// Единая папка: создание структуры, метка, зеркало media/, кеш тем. / Single folder: structure, marker, media mirror, theme cache.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureStorageLayout,
  isLayoutServiceDirName,
  LAYOUT_DIR_IDS,
  LAYOUT_MARKER_FILE,
  libraryDbDirFor,
  mediaHomeFor,
  openStorageLayout,
  parseLayoutMarker,
  pickerStartIn,
  readThemeCache,
  scanRootFor,
  setActiveStorageLayout,
  themeCacheFileName,
  writeThemeCache,
} from './storage.ts';

// Папка в памяти с API как у FileSystemDirectoryHandle. / In-memory directory handle.
class MemFile {
  kind = 'file' as const;
  data = new Uint8Array();
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  async getFile() {
    return new File([this.data as BlobPart], this.name);
  }
  async createWritable() {
    const chunks: Uint8Array[] = [];
    return {
      write: async (d: ArrayBuffer | Uint8Array | Blob | string) => {
        if (typeof d === 'string') chunks.push(new TextEncoder().encode(d));
        else if (d instanceof Blob) chunks.push(new Uint8Array(await d.arrayBuffer()));
        else chunks.push(d instanceof Uint8Array ? d : new Uint8Array(d));
      },
      close: async () => {
        const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
        let o = 0;
        for (const c of chunks) {
          out.set(c, o);
          o += c.length;
        }
        this.data = out;
      },
    };
  }
}

class MemDir {
  kind = 'directory' as const;
  entries = new Map<string, MemDir | MemFile>();
  parent: MemDir | null = null;
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  async getDirectoryHandle(name: string, opts?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e) {
      if (!opts?.create) throw new Error('NotFoundError');
      const d = new MemDir(name);
      d.parent = this;
      this.entries.set(name, (e = d));
    }
    if (!(e instanceof MemDir)) throw new Error('TypeMismatchError');
    return e;
  }
  async getFileHandle(name: string, opts?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e) {
      if (!opts?.create) throw new Error('NotFoundError');
      this.entries.set(name, (e = new MemFile(name)));
    }
    if (!(e instanceof MemFile)) throw new Error('TypeMismatchError');
    return e;
  }
  async *values() {
    yield* this.entries.values();
  }
  async isSameEntry(other: unknown) {
    return other === this;
  }
  async resolve(other: MemDir): Promise<string[] | null> {
    const path: string[] = [];
    for (let cur: MemDir | null = other; cur; cur = cur.parent) {
      if (cur === this) return path.reverse();
      path.push(cur.name);
    }
    return null;
  }
}

test('ensureStorageLayout creates all folders and the marker, keeps existing ones', async () => {
  const root = new MemDir('Games');
  const roms = await root.getDirectoryHandle('roms', { create: true });
  const { layout, created } = await ensureStorageLayout(root, 'r36s_gen_direct');
  assert.deepEqual(created, LAYOUT_DIR_IDS.filter((d) => d !== 'roms'));
  assert.equal(layout.dirs.roms, roms);
  for (const id of LAYOUT_DIR_IDS) assert.ok(root.entries.get(id) instanceof MemDir, id);
  const marker = parseLayoutMarker(await (await (await root.getFileHandle(LAYOUT_MARKER_FILE)).getFile()).text());
  assert.equal(marker?.catalogMode, 'r36s_gen_direct');

  const again = await ensureStorageLayout(root, 'r36s_gen_direct');
  assert.deepEqual(again.created, []);
});

test('openStorageLayout needs the marker', async () => {
  const plain = new MemDir('Plain');
  await plain.getDirectoryHandle('roms', { create: true });
  assert.equal(await openStorageLayout(plain), null);
  const root = new MemDir('Games');
  await ensureStorageLayout(root, 'r36s_flat_console');
  const opened = await openStorageLayout(root);
  assert.ok(opened);
  assert.equal(opened!.dirs.media, root.entries.get('media'));
});

test('parseLayoutMarker rejects foreign or broken files', () => {
  assert.equal(parseLayoutMarker('nope'), null);
  assert.equal(parseLayoutMarker('{"app":"Other","layout":1}'), null);
  assert.equal(parseLayoutMarker('{"app":"AegisROM","layout":2}'), null);
});

test('service folder names', () => {
  assert.equal(isLayoutServiceDirName('BIOS'), true);
  assert.equal(isLayoutServiceDirName('media'), true);
  assert.equal(isLayoutServiceDirName('roms'), false);
  assert.equal(isLayoutServiceDirName('snes'), false);
});

test('without an active layout everything points back at the given folder', async () => {
  setActiveStorageLayout(null);
  const dir = new MemDir('snes');
  // Медиа «Отдельных папок» — <консоль>/media. / Separate-folder media: <console>/media.
  assert.equal(await mediaHomeFor(dir), dir);
  assert.equal(await mediaHomeFor(dir, { create: true }), dir.entries.get('media'));
  assert.equal(await scanRootFor(dir), dir);
  assert.equal(libraryDbDirFor(dir), dir);
  assert.deepEqual(pickerStartIn('export', { mode: 'readwrite' }), { mode: 'readwrite' });
  assert.equal(await readThemeCache('x-1'), null);
  assert.equal(await writeThemeCache('x-1', 'Theme', new Uint8Array([1])), false);
});

test('active layout: media mirrors the ROM folder path, scan root and base', async () => {
  const root = new MemDir('Games');
  const { layout } = await ensureStorageLayout(root, 'r36s_gen_direct');
  setActiveStorageLayout(layout);
  try {
    const gen = await layout.dirs.roms.getDirectoryHandle('16bit', { create: true });
    const snes = await gen.getDirectoryHandle('snes', { create: true });

    // Без create и без зеркала — старая папка рома. / No create and no mirror: the ROM folder.
    assert.equal(await mediaHomeFor(snes), snes);
    const media = await mediaHomeFor(snes, { create: true });
    assert.equal(media.name, 'snes');
    assert.equal(media, (await layout.dirs.media.getDirectoryHandle('16bit')).entries.get('snes'));
    assert.equal(await mediaHomeFor(snes), media);

    // Папка вне roms/: читать можно рядом с ромом, писать — некуда (null), не в папку рома.
    // A folder outside roms/: reading falls back to it, writing has no place (null), never the ROM folder.
    const outside = new MemDir('elsewhere');
    assert.equal(await mediaHomeFor(outside), outside);
    assert.equal(await mediaHomeFor(outside, { create: true }), null);

    assert.equal(await scanRootFor(root), layout.dirs.roms);
    assert.equal(await scanRootFor(snes), snes);
    assert.equal(libraryDbDirFor(snes), layout.dirs.base);
    assert.deepEqual(pickerStartIn('export', { mode: 'readwrite' }), { mode: 'readwrite', startIn: layout.dirs.export });
  } finally {
    setActiveStorageLayout(null);
  }
});

test('theme cache: write once, read back by key', async () => {
  const root = new MemDir('Games');
  const { layout } = await ensureStorageLayout(root, 'r36s_flat_console');
  setActiveStorageLayout(layout);
  try {
    assert.equal(await readThemeCache('x-abc-10'), null);
    assert.equal(await writeThemeCache('x-abc-10', 'Art Book: Next', new Uint8Array([1, 2, 3])), true);
    assert.equal(await writeThemeCache('x-abc-10', 'Art Book: Next', new Uint8Array([9])), false);
    assert.deepEqual(Array.from((await readThemeCache('x-abc-10')) || []), [1, 2, 3]);
    assert.ok(layout.dirs.themes.entries.has('Art Book Next.x-abc-10.zip'));
  } finally {
    setActiveStorageLayout(null);
  }
});

test('themeCacheFileName strips unsafe characters', () => {
  assert.equal(themeCacheFileName('k', 'a/b:c*'), 'a b c.k.zip');
  assert.equal(themeCacheFileName('k'), 'k.zip');
});

// Раскладка папок консолей и перенос в выбранную схему. / Console folder layout and relayout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRelayout,
  catalogSegments,
  countPlanFiles,
  effectiveCatalogMode,
  findConsoleDirs,
  isLayoutWrapperName,
  planRelayout,
  sameFileContent,
} from './catalogLayout.ts';

class MemFile {
  kind = 'file' as const;
  name: string;
  data: Uint8Array;
  constructor(name: string, data: Uint8Array = new Uint8Array()) {
    this.name = name;
    this.data = data;
  }
  async getFile() {
    return new File([this.data as BlobPart], this.name);
  }
  async createWritable() {
    const chunks: Uint8Array[] = [];
    return {
      write: async (d: Blob | Uint8Array) => {
        chunks.push(d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : d);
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
  name: string;
  constructor(name: string) {
    this.name = name;
  }
  async getDirectoryHandle(name: string, opts?: { create?: boolean }) {
    let e = this.entries.get(name);
    if (!e) {
      if (!opts?.create) throw new Error('NotFoundError');
      this.entries.set(name, (e = new MemDir(name)));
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
  async removeEntry(name: string) {
    if (!this.entries.delete(name)) throw new Error('NotFoundError');
  }
  async *values() {
    yield* [...this.entries.values()];
  }
}

const put = async (root: MemDir, path: string, bytes: number[] | string) => {
  const segs = path.split('/');
  let d = root;
  for (const s of segs.slice(0, -1)) d = await d.getDirectoryHandle(s, { create: true });
  const fh = await d.getFileHandle(segs[segs.length - 1], { create: true });
  fh.data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : new Uint8Array(bytes);
};

const list = async (root: MemDir): Promise<string[]> => {
  const out: string[] = [];
  const walk = async (d: MemDir, pre: string) => {
    for (const e of d.entries.values()) {
      if (e instanceof MemDir) {
        if (e.entries.size === 0) out.push(`${pre}${e.name}/`);
        await walk(e, `${pre}${e.name}/`);
      } else out.push(`${pre}${e.name}`);
    }
  };
  await walk(root, '');
  return out.sort();
};

const GEN: Record<string, string> = {
  nes: '1_8bit (NES, Famicom, MasterSystem, Atari)',
  genesis: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)',
  arcade: '2_16bit (SNES, MegaDrive, PCEngine, Arcade)',
};
const consoleOf = (n: string) => (GEN[n.toLowerCase()] ? n.toLowerCase() : null);
const G8 = GEN.nes;
const G16 = GEN.genesis;

test('catalogSegments: одна схема для всех режимов / one layout per mode', () => {
  assert.deepEqual(catalogSegments('r36s_flat_console', 'nes', G8, true), ['nes']);
  assert.deepEqual(catalogSegments('r36s_gen_direct', 'nes', G8, true), [G8, 'nes']);
  assert.deepEqual(catalogSegments('r36s_gen_direct', 'nes', G8, false), [G8, 'nes']);
  // В единой папке обёртки Organized нет. / No Organized wrapper in single-folder mode.
  assert.deepEqual(catalogSegments('gen_then_console', 'nes', G8, true), [G8, 'nes']);
  assert.deepEqual(catalogSegments('gen_then_console', 'nes', G8, false), ['Organized', G8, 'nes']);
  assert.equal(effectiveCatalogMode('gen_then_console', true), 'r36s_gen_direct');
  assert.equal(effectiveCatalogMode('gen_then_console', false), 'gen_then_console');
});

test('isLayoutWrapperName', () => {
  assert.ok(isLayoutWrapperName('organized'));
  assert.ok(isLayoutWrapperName('1_8bit (NES, Famicom, MasterSystem, Atari)'));
  assert.ok(isLayoutWrapperName('4_32_64bit'));
  assert.ok(!isLayoutWrapperName('nes'));
  assert.ok(!isLayoutWrapperName('_Duplicates_1G1R'));
});

// Случай Valentin: ромы в roms/<консоль>, медиа в media/Organized/<битность>/<консоль>.
// Valentin's case: ROMs in roms/<console>, media under media/Organized/<gen>/<console>.
test('relayout: битность → консоль чинит и ромы, и медиа / gen → console fixes ROMs and media', async () => {
  const roms = new MemDir('roms');
  const media = new MemDir('media');
  await put(roms, 'nes/Mario (USA).nes', [1, 2, 3]);
  await put(roms, 'genesis/Sonic (USA).md', [4, 5]);
  await put(roms, 'arcade/pacman.zip', [6]);
  await put(roms, `Organized/${G8}/nes/gamelist.xml`, '<gameList/>');
  await (await roms.getDirectoryHandle('Organized')).getDirectoryHandle(G16, { create: true });
  await put(media, `Organized/${G8}/nes/images/Mario (USA)-image.png`, [9, 9]);
  await put(media, `Organized/${G16}/genesis/images/Sonic (USA)-image.png`, [8]);

  const target = (c: string) => catalogSegments('gen_then_console', c, GEN[c], true);
  for (const root of [roms, media]) {
    const plan = planRelayout(await findConsoleDirs(root, consoleOf), target);
    assert.ok(plan.length > 0);
    assert.ok((await countPlanFiles(root, plan)) > 0);
    const res = await applyRelayout(root, plan);
    assert.equal(res.conflicts, 0);
    assert.equal(res.errors, 0);
  }
  assert.deepEqual(await list(roms), [
    `${G8}/nes/Mario (USA).nes`,
    `${G8}/nes/gamelist.xml`,
    `${G16}/arcade/pacman.zip`,
    `${G16}/genesis/Sonic (USA).md`,
  ]);
  const m = await list(media);
  assert.ok(m.includes(`${G8}/nes/images/Mario (USA)-image.png`));
  assert.ok(m.includes(`${G16}/genesis/images/Sonic (USA)-image.png`));
  assert.ok(!m.some((p) => p.startsWith('Organized')));
  // Повторный план пуст. / A second plan is empty.
  assert.equal(planRelayout(await findConsoleDirs(roms, consoleOf), target).length, 0);
});

test('relayout: обратно в плоскую схему / back to the flat layout', async () => {
  const roms = new MemDir('roms');
  await put(roms, `${G8}/nes/a.nes`, [1]);
  await put(roms, `${G16}/genesis/b.md`, [2]);
  await put(roms, '_Duplicates_1G1R/nes/x.nes', [3]);
  const plan = planRelayout(await findConsoleDirs(roms, consoleOf), (c) => catalogSegments('r36s_flat_console', c, GEN[c], true));
  await applyRelayout(roms, plan);
  assert.deepEqual(await list(roms), ['_Duplicates_1G1R/nes/x.nes', 'genesis/b.md', 'nes/a.nes']);
});

test('relayout: без дублей / no duplicates', async () => {
  const roms = new MemDir('roms');
  // Тот же ром уже на месте — исходный удаляется; другой с тем же именем — остаётся.
  // The same ROM already in place drops the source; a different one with the same name stays.
  await put(roms, 'nes/same.nes', [1, 2, 3]);
  await put(roms, `${G8}/nes/same.nes`, [1, 2, 3]);
  await put(roms, 'nes/diff.nes', [1, 2, 3]);
  await put(roms, `${G8}/nes/diff.nes`, [1, 2, 4]);
  await put(roms, 'nes/new.nes', [7]);
  const plan = planRelayout(await findConsoleDirs(roms, consoleOf), (c) => catalogSegments('r36s_gen_direct', c, GEN[c], true));
  const res = await applyRelayout(roms, plan);
  assert.equal(res.moved, 1);
  assert.equal(res.dupDropped, 1);
  assert.equal(res.conflicts, 1);
  assert.deepEqual(res.conflictExamples, ['nes/diff.nes']);
  assert.deepEqual(await list(roms), [`${G8}/nes/diff.nes`, `${G8}/nes/new.nes`, `${G8}/nes/same.nes`, 'nes/diff.nes']);
});

// Большие файлы одного размера с разным содержимым — не дубли (раньше >64 МБ сравнивались только по размеру).
// Large same-size files with different content are not duplicates (over 64 MB used to compare by size only).
test('sameFileContent compares large files byte for byte', async () => {
  const size = 70 * 1024 * 1024;
  const a = new Uint8Array(size);
  const b = new Uint8Array(size);
  b[size - 3] = 1;
  assert.equal(await sameFileContent(new File([a], 'a.iso'), new File([b], 'b.iso')), false);
  assert.equal(await sameFileContent(new File([a], 'a.iso'), new File([new Uint8Array(size)], 'c.iso')), true);
});

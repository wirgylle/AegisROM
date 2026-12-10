// Папка портов: roms/ports, что в ports/ игра, перенос по плану. / The ports folder, what is a game, tidy by plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogSegments } from './catalogLayout.ts';
import {
  applyPortsTidy,
  isPortNoteFile,
  isPortsNonGame,
  planPortsTidy,
  portLaunchCandidates,
  portsParentFor,
  remapPortRel,
} from './portsFolder.ts';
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

const G7 = '7_PortMaster (PC_Linux Ports)';

test('catalogSegments: ports всегда в корне ромов / ports always at the ROM root', () => {
  for (const mode of ['r36s_flat_console', 'r36s_gen_direct', 'gen_then_console']) {
    for (const unified of [true, false]) assert.deepEqual(catalogSegments(mode, 'ports', G7, unified), ['ports']);
  }
  assert.deepEqual(catalogSegments('gen_then_console', 'psx', '4_32', true), ['4_32', 'psx']);
});

test('isPortsNonGame: игра — только .sh в корне ports/ / only a .sh at the ports root is a game', () => {
  assert.equal(isPortsNonGame('ports/Celeste64.sh'), false);
  assert.equal(isPortsNonGame(`${G7}/ports/Celeste64.sh`), false);
  assert.equal(isPortsNonGame(`${G7}/ports/100liljumps (World).md`), true);
  assert.equal(isPortsNonGame('ports/celeste64/tools/run.sh'), true);
  assert.equal(isPortsNonGame('ports/gamelist.xml'), true);
  assert.equal(isPortsNonGame('genesis/Sonic (World).md'), false);
  assert.equal(isPortNoteFile('arcanum-ce-LICENSE (World).md'), true);
  assert.equal(isPortNoteFile('THIRD PARTY LICENSES (World).md'), true);
  assert.equal(isPortNoteFile('gamelist_factory_backup.xml'), true);
  assert.equal(isPortNoteFile('Celeste64.sh'), false);
  assert.equal(isPortNoteFile('resources (World).zip'), false);
});

test('portsParentFor: не psx и не base / never psx or base', async () => {
  const lib = new MemDir('Roms');
  const psx = await lib.getDirectoryHandle('psx', { create: true });
  const base = new MemDir('base');
  const parents = new Map<any, any>([[psx, lib]]);
  const deps = {
    isConsoleName: (n: string) => n === 'psx',
    parentOf: async (d: any) => parents.get(d) || null,
  };
  assert.equal(await portsParentFor(lib, deps), lib);
  assert.equal(await portsParentFor(psx, deps), lib);
  assert.equal(await portsParentFor(base, deps), null);
  const roms = new MemDir('roms');
  assert.equal(await portsParentFor(psx, { ...deps, layoutRoms: roms }), roms);
});

test('planPortsTidy + applyPortsTidy: всё в roms/ports, заметки отдельно, без потерь / all into roms/ports', async () => {
  const roms = new MemDir('roms');
  const base = new MemDir('base');
  await put(roms, `${G7}/ports/100liljumps (World).md`, 'notes');
  await put(roms, `${G7}/ports/Apotris.sh`, 'sh-a');
  await put(roms, `${G7}/ports/apotris/game.bin`, [1, 2, 3]);
  await put(roms, '4_32/psx/ports/Celeste64.sh', 'sh-c');
  await put(roms, '4_32/psx/Crash (USA).chd', [9]);
  await put(roms, 'ports/Apotris.sh', 'sh-a');
  await put(roms, 'ports/twill.sh', 'old');
  await put(base, 'ports/twill.sh', 'new');
  await put(base, 'aegisrom_db.json', '{}');

  const plan = await planPortsTidy([
    { label: 'roms', dir: roms, target: ['ports'] },
    { label: 'base', dir: base, target: ['ports'], destRoot: roms, destLabel: 'roms' },
  ]);
  assert.equal(plan.moves.length, 3);
  assert.deepEqual(plan.moves.map((m) => m.label), ['roms', 'roms', 'base']);
  assert.deepEqual(plan.notes.map((n) => n.rel), [`${G7}/ports/100liljumps (World).md`]);
  const before = await list(roms);
  assert.ok(before.length > 0);

  const res = await applyPortsTidy(plan, { onConflict: 'keepBoth' });
  assert.equal(res.errors, 0);
  assert.equal(res.dupDropped, 1);
  // base/ports/twill.sh другой — сохранён рядом как twill (2).sh. / A different twill.sh kept as twill (2).sh.
  assert.equal(res.keptBoth, 1);
  assert.ok((await list(base)).includes('aegisrom_db.json'));
  assert.ok(!(await list(base)).some((p) => p.startsWith('ports')));
  const after = await list(roms);
  assert.ok(after.includes('ports/Celeste64.sh'));
  assert.ok(after.includes('ports/twill (2).sh'));
  assert.ok(after.includes('ports/apotris/game.bin'));
  assert.ok(after.includes('4_32/psx/Crash (USA).chd'));
  // Заметка осталась на старом месте, ничего не удалено. / The note stayed, nothing deleted.
  assert.ok(after.includes(`${G7}/ports/100liljumps (World).md`));
  assert.ok(!after.some((p) => p.startsWith('4_32/psx/ports')));
  assert.equal(remapPortRel('4_32/psx/ports/Celeste64.sh', res.renamedRel), 'ports/Celeste64.sh');
});

test('applyPortsTidy: разный файл — «оставить оба» или на месте / different file: keep both or leave', async () => {
  const mk = async () => {
    const roms = new MemDir('roms');
    await put(roms, 'ports/twill.sh', 'old');
    await put(roms, 'psx/ports/twill.sh', 'new');
    return roms;
  };
  let roms = await mk();
  let plan = await planPortsTidy([{ label: 'roms', dir: roms, target: ['ports'] }]);
  let res = await applyPortsTidy(plan, { onConflict: 'keepBoth' });
  assert.equal(res.keptBoth, 1);
  assert.deepEqual((await list(roms)).filter((p) => p.startsWith('ports/')), ['ports/twill (2).sh', 'ports/twill.sh']);
  roms = await mk();
  plan = await planPortsTidy([{ label: 'roms', dir: roms, target: ['ports'] }]);
  res = await applyPortsTidy(plan, { onConflict: 'leave' });
  assert.equal(res.leftInPlace, 1);
  assert.ok((await list(roms)).includes('psx/ports/twill.sh'));
});

test('запуск порта: пути-кандидаты скрипта / port launch: script candidates', () => {
  // Только что установлен в единую папку: путь из установки первым, затем корни. / Saved path first, then roots.
  const c = portLaunchCandidates({
    scriptPath: 'H:\\AegisROM\\roms\\ports\\2048 Plus.sh',
    relativePath: 'ports/2048 Plus.sh',
    romFileName: '2048 Plus.sh',
    roots: ['H:\\AegisROM\\roms', 'AegisROM', '', null, 'H:\\AegisROM'],
  });
  assert.equal(c[0], 'H:\\AegisROM\\roms\\ports\\2048 Plus.sh');
  assert.ok(c.includes('H:\\AegisROM\\roms\\ports\\2048 Plus.sh'));
  assert.ok(!c.some((p) => p.startsWith('AegisROM')), 'имя папки без пути не берём / no bare folder names');
  assert.equal(new Set(c).size, c.length);
  // Строка скана с именем корня в пути: ищем от ports/. / A scan row with the root name in front.
  const s = portLaunchCandidates({ relativePath: 'roms/ports/Game.sh', roots: ['/mnt/lib/roms'] });
  assert.ok(s.includes('/mnt/lib/roms/ports/Game.sh'));
  // Без абсолютных корней и путей — пусто (Go ответит not-found со списком). / Nothing absolute → empty.
  assert.deepEqual(portLaunchCandidates({ relativePath: 'ports/x.sh', roots: ['Library'] }), []);
});

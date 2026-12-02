// «Разбор доп. файлов»: классификация, привязка к ромам, план и применение. / Extras sort tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyExtrasSort,
  buildRomIndex,
  consoleHintFor,
  markExistingState,
  matchRomByName,
  planExtrasSort,
  saveStemOf,
  type ExtrasDest,
  type ExtrasRom,
} from './extrasSort.ts';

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
      write: async (d: any) => {
        if (d instanceof Blob) chunks.push(new Uint8Array(await d.arrayBuffer()));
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
    yield* this.entries.values();
  }
  put(path: string, bytes: number[] | string) {
    const parts = path.split('/');
    let d: MemDir = this;
    for (const p of parts.slice(0, -1)) {
      let next = d.entries.get(p);
      if (!next) d.entries.set(p, (next = new MemDir(p)));
      d = next as MemDir;
    }
    const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : new Uint8Array(bytes);
    d.entries.set(parts[parts.length - 1], new MemFile(parts[parts.length - 1], data));
  }
  file(path: string): MemFile | undefined {
    let d: MemDir | MemFile | undefined = this;
    for (const p of path.split('/')) d = d instanceof MemDir ? d.entries.get(p) : undefined;
    return d instanceof MemFile ? d : undefined;
  }
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 1, 2, 3];
const isRom = (n: string) => /\.(sfc|nes|md|bin|cue|zip)$/i.test(n);

// Библиотека: ромы уже переименованы (Chrono Trigger [USA]), лежат в roms/16bit/snes.
const ROMS: ExtrasRom[] = [
  { id: 'ct', consoleCode: 'snes', stem: 'Chrono Trigger [USA]', title: 'Chrono Trigger', relativePath: '2_16bit/snes/Chrono Trigger [USA].sfc' },
  { id: 'al-snes', consoleCode: 'snes', stem: 'Aladdin [USA]', title: 'Aladdin', relativePath: '2_16bit/snes/Aladdin [USA].sfc' },
  { id: 'al-md', consoleCode: 'genesis', stem: 'Aladdin [USA]', title: 'Aladdin', relativePath: '2_16bit/genesis/Aladdin [USA].md' },
  { id: 'smb', consoleCode: 'nes', stem: 'Super Mario Bros. [World]', title: 'Super Mario Bros.', relativePath: '1_8bit/nes/Super Mario Bros. [World].nes' },
];

function library() {
  const roms = new MemDir('roms');
  const media = new MemDir('media');
  const bios = new MemDir('bios');
  for (const r of ROMS) roms.put(r.relativePath, [1]);
  const dest: ExtrasDest = {
    romDirFor: async (r) => {
      let d: any = roms;
      for (const s of r.relativePath.split('/').slice(0, -1)) d = await d.getDirectoryHandle(s);
      return d;
    },
    consoleDirFor: async (code, create) => {
      const r = ROMS.find((x) => x.consoleCode === code);
      if (!r) return null;
      let d: any = roms;
      try {
        for (const s of r.relativePath.split('/').slice(0, -1)) d = await d.getDirectoryHandle(s, create ? { create: true } : undefined);
      } catch {
        return null;
      }
      return d;
    },
    // Единая папка: media/ повторяет путь roms/. / Single folder: media mirrors roms.
    mediaHomeFor: async (romDir, create) => {
      const r = ROMS.find((x) => x.relativePath.split('/').slice(-2, -1)[0] === romDir.name)!;
      let d: any = media;
      try {
        for (const s of r.relativePath.split('/').slice(0, -1)) d = await d.getDirectoryHandle(s, create ? { create: true } : undefined);
      } catch {
        return null;
      }
      return d;
    },
    serviceDir: (k) => (k === 'bios' ? bios : null),
  };
  return { roms, media, bios, dest };
}

// Старая база Valentin: bdrom/<консоль>/media/<вид>/ под старыми именами.
function oldPlace() {
  const src = new MemDir('bdrom');
  src.put('snes/Chrono Trigger (USA).sfc', [1, 2]);
  src.put('snes/media/images/Chrono Trigger (USA).png', PNG);
  src.put('snes/media/maps/Chrono Trigger (USA).png', PNG);
  src.put('snes/media/manuals/Chrono Trigger (USA).pdf', [0x25, 0x50]);
  src.put('snes/media/fanart/Chrono Trigger (USA).jpg', PNG);
  src.put('snes/media/videos/Chrono Trigger (USA).mp4', [9]);
  src.put('snes/media/images/Aladdin (USA).png', PNG);
  src.put('snes/Chrono Trigger (USA).srm', [5, 5]);
  src.put('snes/patch/Chrono Trigger (USA) [T-Rus].ips', [0x50]);
  src.put('snes/cheats/Chrono Trigger (USA).cht', [1]);
  src.put('snes/hackroms/Chrono Trigger (Hack by X).sfc', [7]);
  src.put('nes/media/screenshot/smb.png', PNG);
  src.put('nes/gamelist.xml', '<gameList><game><path>./Super Mario Bros. (World).nes</path><name>Super Mario Bros.</name><thumbnail>./media/screenshot/smb.png</thumbnail></game></gameList>');
  src.put('images/Aladdin (USA).png', PNG);
  src.put('bios/scph1001.bin', [1, 2]);
  src.put('snes/readme.nfo', [1]);
  return src;
}

test('saveStemOf takes the longest save suffix', () => {
  assert.deepEqual(saveStemOf('Game (USA)_1.mcd'), { stem: 'Game (USA)', suffix: '_1.mcd' });
  assert.deepEqual(saveStemOf('Game.state.auto'), { stem: 'Game', suffix: '.state.auto' });
  assert.equal(saveStemOf('Game.png'), null);
});

test('consoleHintFor and matchRomByName use folders, names and titles', () => {
  const idx = buildRomIndex(ROMS);
  const codes = new Set(ROMS.map((r) => r.consoleCode));
  assert.equal(consoleHintFor('bdrom/snes/media/maps', idx, codes), 'snes');
  assert.equal(consoleHintFor('Sega/MegaDrive/media', idx, codes), 'genesis');
  assert.equal(consoleHintFor('random/stuff', idx, codes), null);
  assert.equal(matchRomByName(idx, 'Chrono Trigger (USA)', 'snes').rom?.id, 'ct');
  assert.equal(matchRomByName(idx, 'Aladdin (USA)', null).ambiguous, true);
  assert.equal(matchRomByName(idx, 'Aladdin (USA)', 'genesis').rom?.id, 'al-md');
  assert.equal(matchRomByName(idx, 'Chrono Trigger', 'genesis').rom, null);
});

test('planExtrasSort ties every kind to the renamed library ROMs', async () => {
  const { dest } = library();
  let plan = await planExtrasSort(oldPlace(), { roms: ROMS, isRomFile: isRom, hasService: (k) => k === 'bios' });
  plan = await markExistingState(plan, dest);
  const by = (rel: string) => plan.items.find((i) => i.rel === rel)!;
  assert.deepEqual(by('snes/media/maps/Chrono Trigger (USA).png').target, { base: 'media', segs: ['images'], name: 'Chrono Trigger [USA]-map.png' });
  assert.deepEqual(by('snes/media/manuals/Chrono Trigger (USA).pdf').target, { base: 'media', segs: ['manuals'], name: 'Chrono Trigger [USA].pdf' });
  // media/images у Skraper — микс (как в «Упорядочить медиа»). / Skraper media/images is the mix.
  assert.equal(by('snes/media/images/Chrono Trigger (USA).png').target?.name, 'Chrono Trigger [USA]-mix.png');
  assert.equal(by('snes/media/videos/Chrono Trigger (USA).mp4').target?.name, 'Chrono Trigger [USA]-video.mp4');
  assert.deepEqual(by('snes/Chrono Trigger (USA).srm').target, { base: 'romdir', segs: [], name: 'Chrono Trigger [USA].srm' });
  assert.deepEqual(by('snes/patch/Chrono Trigger (USA) [T-Rus].ips').target, { base: 'console', segs: ['patch'], name: 'Chrono Trigger (USA) [T-Rus].ips' });
  assert.deepEqual(by('snes/cheats/Chrono Trigger (USA).cht').target?.segs, ['cheats']);
  assert.equal(by('snes/hackroms/Chrono Trigger (Hack by X).sfc').category, 'hacks');
  assert.deepEqual(by('snes/hackroms/Chrono Trigger (Hack by X).sfc').target?.segs, ['hackroms']);
  // gamelist.xml связывает smb.png с ромом. / gamelist.xml ties smb.png to its ROM.
  const smb = by('nes/media/screenshot/smb.png');
  assert.equal(smb.matchBy, 'gamelist');
  assert.equal(smb.target?.name, 'Super Mario Bros. [World]-thumb.png');
  // Консоль из папки. Без папки — неоднозначно. / Console from the folder; without it, ambiguous.
  assert.equal(by('snes/media/images/Aladdin (USA).png').rom?.id, 'al-snes');
  assert.equal(by('images/Aladdin (USA).png').miss, 'ambiguous');
  assert.equal(by('snes/Chrono Trigger (USA).sfc').miss, 'rom-file');
  assert.equal(by('snes/readme.nfo').miss, 'unknown');
  assert.deepEqual(by('bios/scph1001.bin').target, { base: 'bios', segs: [], name: 'scph1001.bin' });
  assert.ok(plan.items.every((i) => i.target ? i.state === 'new' : true));
  const maps = plan.stats.find((s) => s.id === 'maps')!;
  assert.equal(maps.count, 1);
  assert.equal(maps.placeable, 1);
});

test('applyExtrasSort copies the ticked kinds, re-run finds them in place, move removes sources', async () => {
  const { media, roms, bios, dest } = library();
  const src = oldPlace();
  const plan = await planExtrasSort(src, { roms: ROMS, isRomFile: isRom, hasService: (k) => k === 'bios' });
  const r1 = await applyExtrasSort(plan, dest, {
    categories: new Set(['maps', 'manuals', 'fanart', 'saves', 'patches', 'cheats', 'hacks', 'bios']),
    policy: 'keep_old',
    move: false,
  });
  assert.equal(r1.copied, 8);
  assert.ok(media.file('2_16bit/snes/images/Chrono Trigger [USA]-map.png'));
  assert.ok(media.file('2_16bit/snes/images/Chrono Trigger [USA]-fanart.jpg'));
  assert.ok(media.file('2_16bit/snes/manuals/Chrono Trigger [USA].pdf'));
  assert.ok(roms.file('2_16bit/snes/Chrono Trigger [USA].srm'));
  assert.ok(roms.file('2_16bit/snes/patch/Chrono Trigger (USA) [T-Rus].ips'));
  assert.ok(roms.file('2_16bit/snes/cheats/Chrono Trigger (USA).cht'));
  assert.ok(roms.file('2_16bit/snes/hackroms/Chrono Trigger (Hack by X).sfc'));
  assert.ok(bios.file('scph1001.bin'));
  assert.equal(media.file('2_16bit/snes/images/Chrono Trigger [USA]-image.png'), undefined, 'covers were not ticked');

  // Повтор: всё уже на месте. / Re-run: everything is in place.
  const again = await markExistingState(await planExtrasSort(src, { roms: ROMS, isRomFile: isRom, hasService: (k) => k === 'bios' }), dest);
  assert.equal(again.stats.find((s) => s.id === 'maps')!.same, 1);
  const r2 = await applyExtrasSort(again, dest, { categories: new Set(['maps', 'manuals']), policy: 'keep_old', move: true });
  assert.equal(r2.same, 2);
  assert.equal(r2.removed, 2);
  assert.equal(src.file('snes/media/maps/Chrono Trigger (USA).png'), undefined);
});

test('a different file under the same name follows the policy and is not removed when kept', async () => {
  const { media, dest } = library();
  media.put('2_16bit/snes/images/Chrono Trigger [USA]-map.png', [1, 1, 1]);
  const src = oldPlace();
  const plan = await markExistingState(await planExtrasSort(src, { roms: ROMS, isRomFile: isRom }), dest);
  assert.equal(plan.items.find((i) => i.category === 'maps')!.state, 'differ');
  const r = await applyExtrasSort(plan, dest, { categories: new Set(['maps']), policy: 'keep_old', move: true });
  assert.equal(r.keptOld, 1);
  assert.equal(r.removed, 0);
  assert.ok(src.file('snes/media/maps/Chrono Trigger (USA).png'));
  const r3 = await applyExtrasSort(plan, dest, { categories: new Set(['maps']), policy: 'keep_both', move: false });
  assert.equal(r3.keptBoth, 1);
});

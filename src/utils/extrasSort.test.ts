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
  assert.deepEqual(by('snes/media/maps/Chrono Trigger (USA).png').target, { base: 'media', segs: ['maps'], name: 'Chrono Trigger [USA].png' });
  assert.deepEqual(by('snes/media/manuals/Chrono Trigger (USA).pdf').target, { base: 'media', segs: ['manuals'], name: 'Chrono Trigger [USA].pdf' });
  // Папка = вид, имя = имя рома (как у Skraper). / Folder = kind, name = ROM name (like Skraper).
  assert.deepEqual(by('snes/media/images/Chrono Trigger (USA).png').target, { base: 'media', segs: ['images'], name: 'Chrono Trigger [USA].png' });
  assert.deepEqual(by('snes/media/videos/Chrono Trigger (USA).mp4').target, { base: 'media', segs: ['videos'], name: 'Chrono Trigger [USA].mp4' });
  assert.deepEqual(by('snes/Chrono Trigger (USA).srm').target, { base: 'romdir', segs: [], name: 'Chrono Trigger [USA].srm' });
  assert.deepEqual(by('snes/patch/Chrono Trigger (USA) [T-Rus].ips').target, { base: 'console', segs: ['patch'], name: 'Chrono Trigger (USA) [T-Rus].ips' });
  assert.deepEqual(by('snes/cheats/Chrono Trigger (USA).cht').target?.segs, ['cheats']);
  assert.equal(by('snes/hackroms/Chrono Trigger (Hack by X).sfc').category, 'hacks');
  assert.deepEqual(by('snes/hackroms/Chrono Trigger (Hack by X).sfc').target?.segs, ['hackroms']);
  // gamelist.xml связывает smb.png с ромом. / gamelist.xml ties smb.png to its ROM.
  const smb = by('nes/media/screenshot/smb.png');
  assert.equal(smb.matchBy, 'gamelist');
  assert.deepEqual(smb.target, { base: 'media', segs: ['screenshot'], name: 'Super Mario Bros. [World].png' });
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
  assert.ok(media.file('2_16bit/snes/maps/Chrono Trigger [USA].png'));
  assert.ok(media.file('2_16bit/snes/fanart/Chrono Trigger [USA].jpg'));
  assert.ok(media.file('2_16bit/snes/manuals/Chrono Trigger [USA].pdf'));
  assert.ok(roms.file('2_16bit/snes/Chrono Trigger [USA].srm'));
  assert.ok(roms.file('2_16bit/snes/patch/Chrono Trigger (USA) [T-Rus].ips'));
  assert.ok(roms.file('2_16bit/snes/cheats/Chrono Trigger (USA).cht'));
  assert.ok(roms.file('2_16bit/snes/hackroms/Chrono Trigger (Hack by X).sfc'));
  assert.ok(bios.file('scph1001.bin'));
  assert.equal(media.file('2_16bit/snes/boxes/Chrono Trigger [USA].png'), undefined, 'covers were not ticked');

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
  media.put('2_16bit/snes/maps/Chrono Trigger [USA].png', [1, 1, 1]);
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

// Папка Skraper у Valentin (F:\BDRoms\gb): выбрана сама папка консоли, к именам дописан md5,
// карты «Игра_map001 <md5>», медиа хаков в media/<вид>/hackroms/.
// Valentin's Skraper folder: the console folder itself is picked, md5 appended to names.
test('a picked console folder with Skraper hash names ties manuals, maps and covers', async () => {
  const GB: ExtrasRom[] = [
    { id: 'ai-gb', consoleCode: 'gb', stem: 'Adventure Island (USA)', title: 'Adventure Island', relativePath: '3_Portable/gb/Adventure Island (USA).gb' },
    { id: 'ai-nes', consoleCode: 'nes', stem: 'Adventure Island (USA)', title: 'Adventure Island', relativePath: '1_8bit/nes/Adventure Island (USA).nes' },
    { id: 'wl', consoleCode: 'gb', stem: 'Wario Land (World)', title: 'Wario Land', relativePath: '3_Portable/gb/Wario Land (World).gb' },
    { id: 'aw', consoleCode: 'gb', stem: 'Alleyway (World)', title: 'Alleyway', relativePath: '3_Portable/gb/Alleyway (World).gb' },
  ];
  const src = new MemDir('gb');
  src.put('media/manuals/Adventure Island (USA) EA6ABF2970410B3259F06DF1BF53D203.pdf', [0x25]);
  src.put('media/maps/Wario Land (World)_map001 9FAE738F5548646A2EBA5A6072C11C90.png', PNG);
  src.put('media/maps/Wario Land (World)_map002 9FAE738F5548646A2EBA5A6072C11C91.png', PNG);
  src.put('media/boxes/Adventure Island (USA).png', PNG);
  src.put('media/boxes/hackroms/Alleyway (World).png', PNG);
  const isGb = (n: string) => /\.(gb|nes)$/i.test(n);
  const plan = await planExtrasSort(src, { roms: GB, isRomFile: isGb });
  const by = (rel: string) => plan.items.find((i) => i.rel === rel)!;
  const man = by('media/manuals/Adventure Island (USA) EA6ABF2970410B3259F06DF1BF53D203.pdf');
  assert.equal(man.rom?.id, 'ai-gb', 'console from the picked folder name, hash stripped');
  assert.deepEqual(man.target, { base: 'media', segs: ['manuals'], name: 'Adventure Island (USA).pdf' });
  assert.equal(by('media/maps/Wario Land (World)_map001 9FAE738F5548646A2EBA5A6072C11C90.png').target?.name, 'Wario Land (World).png');
  assert.equal(by('media/maps/Wario Land (World)_map002 9FAE738F5548646A2EBA5A6072C11C91.png').target?.name, 'Wario Land (World)-map2.png');
  assert.equal(by('media/boxes/Adventure Island (USA).png').rom?.id, 'ai-gb');
  // Хак не затирает обложку оригинала. / A hack does not overwrite the original's cover.
  assert.equal(by('media/boxes/hackroms/Alleyway (World).png').target, null);
});

test('neighbours settle the console when the path has none', async () => {
  const R: ExtrasRom[] = [
    { id: 'a', consoleCode: 'gb', stem: 'Alpha (USA)', title: '', relativePath: 'gb/Alpha (USA).gb' },
    { id: 'b', consoleCode: 'gb', stem: 'Beta (USA)', title: '', relativePath: 'gb/Beta (USA).gb' },
    { id: 'c', consoleCode: 'gb', stem: 'Gamma (USA)', title: '', relativePath: 'gb/Gamma (USA).gb' },
    { id: 'd-gb', consoleCode: 'gb', stem: 'Delta (USA)', title: '', relativePath: 'gb/Delta (USA).gb' },
    { id: 'd-gbc', consoleCode: 'gbc', stem: 'Delta (USA)', title: '', relativePath: 'gbc/Delta (USA).gbc' },
  ];
  const src = new MemDir('Skraper output');
  for (const n of ['Alpha', 'Beta', 'Gamma', 'Delta']) src.put(`media/boxes/${n} (USA).png`, PNG);
  const plan = await planExtrasSort(src, { roms: R, isRomFile: () => false });
  assert.equal(plan.items.find((i) => i.rel === 'media/boxes/Delta (USA).png')!.rom?.id, 'd-gb');
});

test('media is not written for a ROM outside the library, and the report names the folders', async () => {
  const { dest, media } = library();
  const plan = await planExtrasSort(oldPlace(), { roms: ROMS, isRomFile: isRom });
  const outside: ExtrasDest = { ...dest, isOutside: async (d: any) => d.name === 'nes' };
  const checked = await markExistingState(plan, outside);
  assert.equal(checked.items.find((i) => i.rel === 'nes/media/screenshot/smb.png')!.miss, 'outside');
  const r = await applyExtrasSort(checked, outside, { categories: new Set(['maps', 'manuals', 'screens']), policy: 'keep_old', move: false });
  assert.equal(r.copied, 2);
  assert.equal(r.dests.reduce((n, d) => n + d.files, 0), 2);
  assert.ok(r.bytes > 0);
  assert.ok(media.file('2_16bit/snes/manuals/Chrono Trigger [USA].pdf'));
});

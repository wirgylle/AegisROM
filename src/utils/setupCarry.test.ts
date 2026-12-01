// Мастер: перенос медиа и BIOS из своей папки, пропуск уже перенесённого. / Wizard: media and BIOS carry, re-run skip.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalConsoleIndex } from './localMediaIndex.ts';
import {
  applyServiceCarry,
  carryRomMedia,
  fileAlreadyPlaced,
  mediaTargetFor,
  planServiceCarry,
  serviceKindOfDir,
} from './setupCarry.ts';

class MemFile {
  kind = 'file' as const;
  data: Uint8Array;
  name: string;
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
  name: string;
  writes = 0;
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
      this.writes++;
    }
    if (!(e instanceof MemFile)) throw new Error('TypeMismatchError');
    return e;
  }
  async *values() {
    yield* this.entries.values();
  }
  put(path: string, bytes: number[] | Uint8Array) {
    const parts = path.split('/');
    let d: MemDir = this;
    for (const p of parts.slice(0, -1)) {
      let next = d.entries.get(p);
      if (!next) d.entries.set(p, (next = new MemDir(p)));
      d = next as MemDir;
    }
    d.entries.set(parts[parts.length - 1], new MemFile(parts[parts.length - 1], new Uint8Array(bytes)));
  }
  file(path: string): MemFile | undefined {
    const parts = path.split('/');
    let d: MemDir | MemFile | undefined = this;
    for (const p of parts) d = d instanceof MemDir ? d.entries.get(p) : undefined;
    return d instanceof MemFile ? d : undefined;
  }
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3];
const norm = (n: string) => n.replace(/\.[^.]+$/, '').replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

test('mediaTargetFor names files like the scraper', () => {
  assert.deepEqual(mediaTargetFor('image', 'Mario', 'x.jpg'), { folder: 'images', name: 'Mario-image.jpg' });
  assert.deepEqual(mediaTargetFor('thumb', 'Mario', 'x.png'), { folder: 'images', name: 'Mario-thumb.png' });
  assert.deepEqual(mediaTargetFor('marquee', 'Mario', 'x.png'), { folder: 'marquees', name: 'Mario-marquee.png' });
  assert.deepEqual(mediaTargetFor('video', 'Mario', 'x.mp4'), { folder: 'videos', name: 'Mario-video.mp4' });
});

test('carryRomMedia copies images/ and Skraper media/ under the new name, re-run skips', async () => {
  const src = new MemDir('snes');
  src.put('Super Mario World (USA).sfc', [1, 2, 3]);
  src.put('images/Super Mario World (USA)-image.png', PNG);
  src.put('media/screenshot/Super Mario World (USA).png', PNG);
  src.put('media/wheel/Super Mario World (USA).png', PNG);
  src.put('media/videos/Super Mario World (USA).mp4', [9, 9, 9]);
  const idx = await buildLocalConsoleIndex(src as any, norm);
  const dest = new MemDir('snes');

  const first = await carryRomMedia(idx, 'Super Mario World (USA)', 'Super Mario World', norm, dest, 'Super Mario World [USA]');
  assert.equal(first.copied, 4);
  assert.ok(dest.file('images/Super Mario World [USA]-image.png'));
  assert.ok(dest.file('images/Super Mario World [USA]-thumb.png'));
  assert.ok(dest.file('marquees/Super Mario World [USA]-marquee.png'));
  assert.ok(dest.file('videos/Super Mario World [USA]-video.mp4'));

  const again = await carryRomMedia(idx, 'Super Mario World (USA)', 'Super Mario World', norm, dest, 'Super Mario World [USA]');
  assert.deepEqual(again, { copied: 0, skipped: 4 });

  // Другая картинка с тем же именем: не трогаем, пока не выбрано «Заменить». / Different image: only on "replace".
  dest.file('images/Super Mario World [USA]-image.png')!.data = new Uint8Array([1]);
  assert.equal((await carryRomMedia(idx, 'Super Mario World (USA)', 'Super Mario World', norm, dest, 'Super Mario World [USA]')).copied, 0);
  assert.equal((await carryRomMedia(idx, 'Super Mario World (USA)', 'Super Mario World', norm, dest, 'Super Mario World [USA]', 'replace')).copied, 1);
  assert.equal(dest.file('images/Super Mario World [USA]-image.png')!.data.length, PNG.length);
});

test('carryRomMedia without media does nothing', async () => {
  const src = new MemDir('nes');
  src.put('Contra (USA).nes', [1]);
  const idx = await buildLocalConsoleIndex(src as any, norm);
  const dest = new MemDir('nes');
  assert.deepEqual(await carryRomMedia(idx, 'Contra (USA)', 'Contra', norm, dest, 'Contra'), { copied: 0, skipped: 0 });
  assert.equal(dest.entries.size, 0);
});

test('service folders: bios, themes, emulators; same skipped, different by the chosen rule', async () => {
  const own = new MemDir('OWN');
  own.put('bios/scph5501.bin', [1, 2, 3, 4]);
  own.put('bios/dc/dc_boot.bin', [5, 6]);
  own.put('PSX BIOS/scph1001.bin', [7]);
  own.put('themes/es-theme-art/theme.xml', [60, 62]);
  own.put('Emulators/ppsspp/ppsspp.exe', [1, 1]);
  own.put('psx/Crash (USA).bin', [8, 8, 8]);
  own.put('snes/images/x.png', PNG);
  const dests = { bios: new MemDir('bios'), themes: new MemDir('themes'), emuls: new MemDir('emuls') };

  const plan1 = await planServiceCarry(own, dests);
  assert.equal(plan1.length, 5);
  assert.ok(plan1.every((p) => p.state === 'new'));
  const r1 = await applyServiceCarry(plan1, dests, 'keep_old');
  assert.equal(r1.bios.copied, 3);
  assert.equal(r1.themes.copied, 1);
  assert.equal(r1.emuls.copied, 1);
  assert.ok(dests.bios.file('dc/dc_boot.bin'));
  assert.ok(dests.themes.file('es-theme-art/theme.xml'));
  assert.ok(dests.emuls.file('ppsspp/ppsspp.exe'));
  assert.equal(dests.bios.file('Crash (USA).bin'), undefined);

  // Повтор: всё такое же. / Re-run: everything the same.
  const plan2 = await planServiceCarry(own, dests);
  assert.ok(plan2.every((p) => p.state === 'same'));

  // Отличается: не трогать / копия / заменить. / Different: keep / copy / replace.
  own.put('bios/scph5501.bin', [9, 9, 9, 9]);
  const plan3 = await planServiceCarry(own, dests);
  assert.equal(plan3.filter((p) => p.state === 'differ').length, 1);
  assert.equal((await applyServiceCarry(plan3, dests, 'keep_old')).bios.keptOld, 1);
  assert.deepEqual([...dests.bios.file('scph5501.bin')!.data], [1, 2, 3, 4]);
  assert.equal((await applyServiceCarry(plan3, dests, 'keep_both')).bios.keptBoth, 1);
  assert.deepEqual([...dests.bios.file('scph5501 (2).bin')!.data], [9, 9, 9, 9]);
  assert.equal((await applyServiceCarry(plan3, dests, 'replace')).bios.replaced, 1);
  assert.deepEqual([...dests.bios.file('scph5501.bin')!.data], [9, 9, 9, 9]);
});

test('serviceKindOfDir', () => {
  assert.equal(serviceKindOfDir('BIOS'), 'bios');
  assert.equal(serviceKindOfDir('es-themes'), 'themes');
  assert.equal(serviceKindOfDir('Emulators'), 'emuls');
  assert.equal(serviceKindOfDir('snes'), null);
});

test('fileAlreadyPlaced compares name and size', async () => {
  const d = new MemDir('d');
  d.put('a.bin', [1, 2, 3]);
  assert.equal(await fileAlreadyPlaced(d, 'a.bin', 3), true);
  assert.equal(await fileAlreadyPlaced(d, 'a.bin', 4), false);
  assert.equal(await fileAlreadyPlaced(d, 'b.bin', 3), false);
});

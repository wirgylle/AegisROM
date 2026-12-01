import test from 'node:test';
import assert from 'node:assert/strict';
import { ScanMediaIndex, mediaScopeOf, scopeScore } from './scanMediaIndex.ts';

const add = (idx: ScanMediaIndex<string>, rel: string, keys?: string[]) => {
  const name = rel.split('/').pop()!;
  const dir = rel.split('/').slice(-2, -1)[0];
  const stem = name.replace(/\.[^.]+$/, '').replace(/-(image|thumb|marquee|video)$/, '').toLowerCase();
  idx.add(keys || [stem], name, dir, rel, rel, /\.(mp4|webm|mkv)$/i.test(name));
};
const cover = async (idx: ScanMediaIndex<string>, romRel: string, key: string) => {
  const m = await idx.lookup([key], romRel);
  return m.kinds.boxart || m.kinds.image || m.image;
};

test('область: служебные папки отбрасываются / scope drops service folders', () => {
  assert.deepEqual(mediaScopeOf('nes/images/Metroid-image.png'), ['nes']);
  assert.deepEqual(mediaScopeOf('nes/media/box2dfront/Metroid.png'), ['nes']);
  assert.deepEqual(mediaScopeOf('16bit/snes/images/x-image.png'), ['16bit', 'snes']);
  assert.deepEqual(mediaScopeOf('downloaded_media/snes/covers/x.png'), ['snes']);
  assert.deepEqual(mediaScopeOf('ROMs/snes/x.sfc'), ['snes']);
  assert.deepEqual(mediaScopeOf('images/x-image.png'), []);
});

test('балл: своя консоль выше, чужая не подходит / own console wins, another does not fit', () => {
  assert.equal(scopeScore(['nes'], ['nes']), 2);
  assert.equal(scopeScore(['nes'], ['gba']), null);
  assert.equal(scopeScore(['nes'], []), 0);
  assert.equal(scopeScore(['snes', 'a-m'], ['snes', 'a-m']), 4);
  assert.equal(scopeScore(['snes', 'a-m'], ['snes']), 2);
});

test('по консолям: одинаковые имена в разных консолях / consoles: same names in different consoles', async () => {
  const idx = new ScanMediaIndex<string>();
  add(idx, 'nes/images/Tetris (World)-image.png');
  add(idx, 'gb/images/Tetris (World)-image.png');
  assert.equal(await cover(idx, 'nes/Tetris (World).nes', 'tetris (world)'), 'nes/images/Tetris (World)-image.png');
  assert.equal(await cover(idx, 'gb/Tetris (World).gb', 'tetris (world)'), 'gb/images/Tetris (World)-image.png');
});

test('каждый ром получает свою картинку, а не первую / every ROM gets its own image, not the first one', async () => {
  const idx = new ScanMediaIndex<string>();
  const games = ['Metroid (USA)', 'Mega Man 2 (USA)', 'Contra (USA)', 'Kirby (USA)'];
  for (const g of games) add(idx, `nes/images/${g}-image.png`);
  for (const g of games) {
    assert.equal(await cover(idx, `nes/${g}.nes`, g.toLowerCase()), `nes/images/${g}-image.png`);
  }
});

test('плоская папка / flat folder', async () => {
  const idx = new ScanMediaIndex<string>();
  add(idx, 'images/Metroid (USA)-image.png');
  assert.equal(await cover(idx, 'Metroid (USA).nes', 'metroid (usa)'), 'images/Metroid (USA)-image.png');
  // Общая images/ в корне подходит и ромам в папках консолей. / A root images/ fits console ROMs too.
  assert.equal(await cover(idx, 'nes/Metroid (USA).nes', 'metroid (usa)'), 'images/Metroid (USA)-image.png');
});

test('вложенные подпапки: ближайшая папка важнее / nested: the closest folder wins', async () => {
  const idx = new ScanMediaIndex<string>();
  add(idx, 'snes/images/Chrono Trigger (USA)-image.png');
  add(idx, 'snes/A-M/images/Chrono Trigger (USA)-image.png');
  assert.equal(await cover(idx, 'snes/A-M/Chrono Trigger (USA).sfc', 'chrono trigger (usa)'), 'snes/A-M/images/Chrono Trigger (USA)-image.png');
});

test('Skraper media/<вид> и многодисковые в своей папке / Skraper media/<kind> and multi-disc folders', async () => {
  const idx = new ScanMediaIndex<string>();
  add(idx, 'psx/media/box2dfront/Final Fantasy VII (USA).png');
  add(idx, 'psx/media/screenshot/Final Fantasy VII (USA).png');
  const m = await idx.lookup(['final fantasy vii (usa)'], 'psx/Final Fantasy VII (USA)/Final Fantasy VII (USA) (Disc 1).cue');
  assert.equal(m.kinds.boxart, 'psx/media/box2dfront/Final Fantasy VII (USA).png');
  assert.equal(m.kinds.snap, 'psx/media/screenshot/Final Fantasy VII (USA).png');
});

test('единая папка: media/ повторяет roms/ / single folder: media/ mirrors roms/', async () => {
  const idx = new ScanMediaIndex<string>();
  add(idx, '16bit/snes/images/EarthBound (USA)-image.png');
  add(idx, '16bit/genesis/images/EarthBound (USA)-image.png');
  assert.equal(await cover(idx, '16bit/snes/EarthBound (USA).sfc', 'earthbound (usa)'), '16bit/snes/images/EarthBound (USA)-image.png');
  // Корень выбран без режима: roms/ и media/ в пути. / Root picked without the mode: roms/ and media/ in paths.
  const idx2 = new ScanMediaIndex<string>();
  add(idx2, 'media/snes/images/EarthBound (USA)-image.png');
  assert.equal(await cover(idx2, 'roms/snes/EarthBound (USA).sfc', 'earthbound (usa)'), 'media/snes/images/EarthBound (USA)-image.png');
});

test('ES-DE: downloaded_media рядом с ROMs / ES-DE: downloaded_media next to ROMs', async () => {
  const idx = new ScanMediaIndex<string>();
  add(idx, 'downloaded_media/snes/covers/Super Metroid (USA).png');
  add(idx, 'downloaded_media/snes/videos/Super Metroid (USA).mp4');
  const m = await idx.lookup(['super metroid (usa)'], 'ROMs/snes/Super Metroid (USA).sfc');
  assert.equal(m.kinds.boxart, 'downloaded_media/snes/covers/Super Metroid (USA).png');
  assert.equal(m.video, 'downloaded_media/snes/videos/Super Metroid (USA).mp4');
});

test('нет картинки — пусто / no image: empty', async () => {
  const idx = new ScanMediaIndex<string>();
  add(idx, 'gba/images/Golden Sun-image.png');
  const m = await idx.lookup(['metroid'], 'nes/Metroid.nes');
  assert.equal(m.image, undefined);
  assert.deepEqual(m.kinds, {});
});

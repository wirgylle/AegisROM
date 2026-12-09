import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemDir } from '../core/memFs.ts';
import { applyMediaDedup, dedupGamesFromRows, homeNameFor, planMediaDedup, selectDedupItems } from './mediaDedup.ts';

const consoleOf = (n: string) => (['psx', 'snes', 'gba'].includes(n) ? n : null);

async function put(root: MemDir, path: string, body: string) {
  const parts = path.split('/');
  const name = parts.pop()!;
  let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
  const f = await d.getFileHandle(name, { create: true });
  const w = await f.createWritable();
  await w.write(body);
  await w.close();
}
async function has(root: MemDir, path: string) {
  const parts = path.split('/');
  const name = parts.pop()!;
  try {
    let d = root;
    for (const p of parts) d = await d.getDirectoryHandle(p);
    await d.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}

// Единая папка: roms/<битность>/<консоль>, медиа в media/<битность>/<консоль>/<вид>.
// Single folder: roms/<bits>/<console>, media in media/<bits>/<console>/<kind>.
async function unified() {
  const root = new MemDir('AegisROM');
  await put(root, 'roms/32bit/psx/Tekken 3 (USA).chd', 'rom');
  await put(root, 'roms/32bit/psx/Tekken 3 (Europe).chd', 'rom');
  await put(root, 'roms/16bit/snes/Chrono Trigger (USA).sfc', 'rom');
  // На своём месте. / At its place.
  await put(root, 'media/32bit/psx/boxes/Tekken 3 (USA).png', 'BOX-T3');
  await put(root, 'media/16bit/snes/boxes/Chrono Trigger (USA).png', 'BOX-CT');
  // Та же картинка в старой плоской media/psx и рядом с ромами. / Same picture in an old flat media/psx and next to ROMs.
  await put(root, 'media/psx/images/Tekken 3 (USA)-image.png', 'BOX-T3');
  await put(root, 'roms/32bit/psx/boxes/Tekken 3 (USA).png', 'BOX-T3');
  // Skraper media/ рядом с ромами: копия и другая версия. / Skraper media/: a copy and another version.
  await put(root, 'roms/32bit/psx/media/box2dfront/Tekken 3 (USA).png', 'BOX-T3');
  await put(root, 'roms/32bit/psx/media/box2dfront/Tekken 3 (USA) 0123456789abcdef0123456789abcdef.jpg', 'BOX-T3-OTHER');
  // У Europe своего места нет, есть только копия картинки USA — её не трогаем. / Europe's only copy stays.
  await put(root, 'media/psx/images/Tekken 3 (Europe)-image.png', 'BOX-T3');
  // Файл не из базы — только по галочке. / Not in the library: only with the tick.
  await put(root, 'media/psx/images/Unknown Game-image.png', 'BOX-CT');
  // Карта 2 на своём месте — не версия карты 1. / Map 2 at its place is not a version of map 1.
  await put(root, 'media/16bit/snes/maps/Chrono Trigger (USA).png', 'MAP1');
  await put(root, 'media/16bit/snes/maps/Chrono Trigger (USA)-map2.png', 'MAP2');
  const rows = [
    { id: 't3u', relativePath: '32bit/psx/Tekken 3 (USA).chd', consoleShort: 'PSX' },
    { id: 't3e', relativePath: '32bit/psx/Tekken 3 (Europe).chd', consoleShort: 'PSX' },
    { id: 'ct', relativePath: '16bit/snes/Chrono Trigger (USA).sfc', consoleShort: 'SNES' },
  ];
  const games = dedupGamesFromRows(rows, consoleOf);
  const roms = await root.getDirectoryHandle('roms');
  const media = await root.getDirectoryHandle('media');
  const homeDirFor = async (g: { romDirRel: string }) => {
    let d: any = media;
    for (const p of g.romDirRel.split('/')) d = await d.getDirectoryHandle(p);
    return d;
  };
  return { root, roms, media, games, homeDirFor };
}

test('homeNameFor: вид → имя на месте, карта с номером', () => {
  assert.deepEqual(homeNameFor('boxart', 'Game', 'x.png'), { sub: 'boxes', name: 'Game.png' });
  assert.deepEqual(homeNameFor('map', 'Game', 'Game-map3.png'), { sub: 'maps', name: 'Game-map3.png' });
  assert.deepEqual(homeNameFor('map', 'Game', 'Game_map001 0123456789abcdef0123456789abcdef.png'), { sub: 'maps', name: 'Game.png' });
  assert.deepEqual(homeNameFor('video', 'Game', 'a.mp4'), { sub: 'videos', name: 'Game.mp4' });
});

test('planMediaDedup: оставляет копию на своём месте, остальное в план', async () => {
  const u = await unified();
  const plan = await planMediaDedup({
    roots: [
      { dir: u.roms as any, label: 'roms', pathParts: ['AegisROM', 'roms'] },
      { dir: u.media as any, label: 'media', pathParts: ['AegisROM', 'media'] },
    ],
    games: u.games,
    homeDirFor: u.homeDirFor as any,
    consoleOfDirName: consoleOf,
  });
  const by = new Map(plan.items.map((i) => [i.file.display, i]));
  // Одинаковые копии игры, у которой файл на месте. / Identical copies of a game whose file is in place.
  assert.equal(by.get('media/psx/images/Tekken 3 (USA)-image.png')?.reason, 'same');
  assert.equal(by.get('roms/32bit/psx/boxes/Tekken 3 (USA).png')?.reason, 'same');
  assert.equal(by.get('roms/32bit/psx/media/box2dfront/Tekken 3 (USA).png')?.reason, 'same');
  assert.equal(by.get('media/psx/images/Tekken 3 (USA)-image.png')?.keep.display, 'media/32bit/psx/boxes/Tekken 3 (USA).png');
  // Другая версия того же вида. / Another version of the same kind.
  const other = Array.from(by.values()).find((i) => i.file.name.endsWith('.jpg'));
  assert.equal(other?.reason, 'version');
  // Своё место и единственная копия Europe не трогаются. / The home file and Europe's only copy stay.
  assert.ok(!by.has('media/32bit/psx/boxes/Tekken 3 (USA).png'));
  assert.ok(!by.has('media/psx/images/Tekken 3 (Europe)-image.png'));
  assert.ok(!Array.from(by.keys()).some((k) => k.includes('/maps/')));
  // Чужой файл — known=false. / A non-library file is known=false.
  assert.equal(by.get('media/psx/images/Unknown Game-image.png')?.known, false);

  const sel = selectDedupItems(plan, { versions: false, unknown: false });
  assert.equal(sel.length, 3);
  const res = await applyMediaDedup(sel);
  assert.equal(res.removed, 3);
  assert.equal(res.mode, 'permanent');
  assert.ok(await has(u.root, 'media/32bit/psx/boxes/Tekken 3 (USA).png'));
  assert.ok(!(await has(u.root, 'media/psx/images/Tekken 3 (USA)-image.png')));
  assert.ok(await has(u.root, 'media/psx/images/Unknown Game-image.png'));
  assert.ok(await has(u.root, 'media/psx/images/Tekken 3 (Europe)-image.png'));
});

test('planMediaDedup: без своего места остаётся одна копия на слот', async () => {
  const root = new MemDir('Roms');
  await put(root, 'gba/Metroid Fusion (USA).gba', 'rom');
  await put(root, 'gba/boxes/Metroid Fusion (USA).png', 'BOX');
  await put(root, 'gba/media/box2dfront/Metroid Fusion (USA).png', 'BOX');
  const games = dedupGamesFromRows([{ id: 'mf', relativePath: 'gba/Metroid Fusion (USA).gba' }], consoleOf);
  const plan = await planMediaDedup({
    roots: [{ dir: root as any, label: 'Roms', pathParts: ['Roms'] }],
    games,
    homeDirFor: async () => null,
    consoleOfDirName: consoleOf,
  });
  assert.equal(plan.items.length, 1);
  assert.equal(plan.keptOutOfPlace, 1);
  assert.equal(plan.items[0].reason, 'same');
});

test('applyMediaDedup: корзина через пути, ошибка корзины не удаляет насовсем', async () => {
  const u = await unified();
  const plan = await planMediaDedup({
    roots: [{ dir: u.media as any, label: 'media', pathParts: ['AegisROM', 'media'] }],
    games: u.games,
    homeDirFor: u.homeDirFor as any,
    consoleOfDirName: consoleOf,
  });
  const sel = selectDedupItems(plan, { versions: true, unknown: true });
  const res = await applyMediaDedup(sel, { trash: async () => ({ ok: false }), pathOf: (f) => '/x/' + f.name });
  assert.equal(res.removed, 0);
  assert.equal(res.failed, sel.length);
  assert.ok(await has(u.root, 'media/psx/images/Tekken 3 (USA)-image.png'));
});

// Похожие видео: mario.mp4 и mario-video.mp4 с разными байтами и почти той же длительностью.
// Similar videos: mario.mp4 and mario-video.mp4 with other bytes and nearly the same duration.
import { fakeMp4 } from './videoDuration.fixture.ts';

async function putBytes(root: MemDir, path: string, body: Uint8Array) {
  const parts = path.split('/');
  const name = parts.pop()!;
  let d = root;
  for (const p of parts) d = await d.getDirectoryHandle(p, { create: true });
  const f = await d.getFileHandle(name, { create: true });
  const w = await f.createWritable();
  await w.write(body);
  await w.close();
}

test('planMediaDedup: похожие видео по длительности, на месте остаётся', async () => {
  const root = new MemDir('Roms');
  await put(root, 'snes/Super Mario World (USA).sfc', 'rom');
  await putBytes(root, 'snes/media/videos/Super Mario World (USA).mp4', fakeMp4(30, 100));
  await putBytes(root, 'snes/media/videos/Super Mario World (USA)-video.mp4', fakeMp4(31.5, 120));
  // Другое видео (трейлер на 2 минуты) — не похоже, остаётся «другой версией». / A 2-minute trailer is not similar.
  await putBytes(root, 'snes/videos/Super Mario World (USA)-video.mp4', fakeMp4(120, 50));
  const games = dedupGamesFromRows([{ id: 'smw', relativePath: 'snes/Super Mario World (USA).sfc' }], consoleOf);
  const media = async () => (await (await root.getDirectoryHandle('snes')).getDirectoryHandle('media')) as any;
  const run = (tol: number) =>
    planMediaDedup({
      roots: [{ dir: root as any, label: 'Roms', pathParts: ['Roms'] }],
      games,
      homeDirFor: media,
      consoleOfDirName: consoleOf,
      videoToleranceSec: tol,
    });
  const plan = await run(3);
  const by = new Map(plan.items.map((i) => [i.file.display, i]));
  const sim = by.get('Roms/snes/media/videos/Super Mario World (USA)-video.mp4');
  assert.equal(sim?.reason, 'video');
  assert.equal(sim?.keep.display, 'Roms/snes/media/videos/Super Mario World (USA).mp4');
  assert.equal(sim?.file.duration, 31.5);
  assert.equal(by.get('Roms/snes/videos/Super Mario World (USA)-video.mp4')?.reason, 'version');
  assert.ok(!by.has('Roms/snes/media/videos/Super Mario World (USA).mp4'));
  // Галочка «похожие видео» и снятие пункта. / The "similar videos" tick and unticking an item.
  assert.equal(selectDedupItems(plan, { versions: false, unknown: false }).length, 1);
  assert.equal(selectDedupItems(plan, { versions: false, unknown: false, videos: false }).length, 0);
  assert.equal(selectDedupItems(plan, { versions: false, unknown: false, skip: new Set([sim!]) }).length, 0);
  // Допуск 1 с — уже не похожи. / With 1 s tolerance they are not similar.
  const strict = await run(1);
  assert.ok(!strict.items.some((i) => i.reason === 'video'));
});

test('planMediaDedup: похожие видео без своего места — остаётся самое длинное', async () => {
  const root = new MemDir('Roms');
  await put(root, 'gba/Metroid Fusion (USA).gba', 'rom');
  await putBytes(root, 'gba/videos/Metroid Fusion (USA).mp4', fakeMp4(29, 10));
  await putBytes(root, 'gba/videos/Metroid Fusion (USA)-video.mp4', fakeMp4(30, 20));
  const games = dedupGamesFromRows([{ id: 'mf', relativePath: 'gba/Metroid Fusion (USA).gba' }], consoleOf);
  const plan = await planMediaDedup({
    roots: [{ dir: root as any, label: 'Roms', pathParts: ['Roms'] }],
    games,
    homeDirFor: async () => null,
    consoleOfDirName: consoleOf,
    videoToleranceSec: 3,
  });
  assert.equal(plan.items.length, 1);
  assert.equal(plan.items[0].reason, 'video');
  assert.equal(plan.items[0].file.name, 'Metroid Fusion (USA).mp4');
  assert.equal(plan.items[0].keep.name, 'Metroid Fusion (USA)-video.mp4');
});

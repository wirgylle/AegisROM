import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyConsolePlan,
  findConsoleDirsWithMedia,
  matchRomStem,
  normSlotOf,
  planConsoleMedia,
  rewriteGamelistPaths,
  sameBytes,
} from './mediaNormalize.ts';

type Node = { dirs: Map<string, Node>; files: Map<string, string> };
function mkTree(paths: Record<string, string>): Node {
  const root: Node = { dirs: new Map(), files: new Map() };
  for (const [p, body] of Object.entries(paths)) {
    const parts = p.split('/');
    const file = parts.pop()!;
    let n = root;
    for (const d of parts) {
      if (!n.dirs.has(d)) n.dirs.set(d, { dirs: new Map(), files: new Map() });
      n = n.dirs.get(d)!;
    }
    if (file) n.files.set(file, body);
  }
  return root;
}
function handle(name: string, n: Node): any {
  const fileHandle = (fname: string) => ({
    kind: 'file',
    name: fname,
    getFile: async () => new Blob([n.files.get(fname) ?? '']),
    createWritable: async () => {
      let buf = '';
      return {
        write: async (d: any) => {
          buf = typeof d === 'string' ? d : await d.text();
        },
        close: async () => {
          n.files.set(fname, buf);
        },
      };
    },
  });
  return {
    kind: 'directory',
    name,
    __node: n,
    isSameEntry: async (o: any) => Boolean(o && o.__node === n),
    async *values() {
      for (const [k, v] of [...n.dirs]) yield handle(k, v);
      for (const k of [...n.files.keys()]) yield fileHandle(k);
    },
    getDirectoryHandle: async (d: string, opts?: { create?: boolean }) => {
      if (!n.dirs.has(d)) {
        if (!opts?.create) throw new Error('NotFound');
        n.dirs.set(d, { dirs: new Map(), files: new Map() });
      }
      return handle(d, n.dirs.get(d)!);
    },
    getFileHandle: async (f: string, opts?: { create?: boolean }) => {
      if (!n.files.has(f)) {
        if (!opts?.create) throw new Error('NotFound');
        n.files.set(f, '');
      }
      return fileHandle(f);
    },
    removeEntry: async (f: string) => {
      if (n.files.has(f)) n.files.delete(f);
      else n.dirs.delete(f);
    },
  };
}
const ls = (n: Node, path: string) => {
  let x = n;
  for (const p of path.split('/')) x = x.dirs.get(p)!;
  return x ? [...x.files.keys()].sort() : [];
};

test('normSlotOf maps Skraper folders and suffixes', () => {
  assert.equal(normSlotOf('Game.png', 'box2dfront')?.slot, 'boxart');
  assert.equal(normSlotOf('Game.png', 'screenshot')?.slot, 'snap');
  assert.equal(normSlotOf('Game.png', 'wheel')?.slot, 'marquee');
  assert.equal(normSlotOf('Game.mp4', 'videos')?.slot, 'video');
  assert.equal(normSlotOf('Game.pdf', 'manuals')?.slot, 'manual');
  assert.equal(normSlotOf('Game-thumb.png', 'images')?.slot, 'snap');
  assert.equal(normSlotOf('Game.txt', 'videos'), null);
  assert.equal(normSlotOf('Game.png', 'unknownfolder'), null);
  // Папки Skraper у Valentin. / Valentin's Skraper folders.
  assert.equal(normSlotOf('Game.png', 'boxes')?.slot, 'boxart');
  assert.equal(normSlotOf('Game.png', 'wheels')?.slot, 'marquee');
  assert.equal(normSlotOf('Game.png', 'screenmarquee')?.slot, 'screenmarquee');
  assert.equal(normSlotOf('Game.png', 'screenmarquee')?.own, 'screenmarquee');
  assert.equal(normSlotOf('Game.png', 'fanart')?.slot, 'fanart');
  assert.equal(normSlotOf('Game.png', 'maps')?.slot, 'map');
  assert.equal(normSlotOf('Game.pdf', 'maps')?.slot, 'map');
  assert.equal(normSlotOf('Game.png', 'support')?.slot, 'support');
  assert.equal(normSlotOf('Game.png', 'supporttexture')?.slot, 'supporttexture');
  assert.equal(normSlotOf('Game.png', 'steamgrid')?.slot, 'steamgrid');
  assert.equal(normSlotOf('Game.pdf', 'tipsandtricks')?.slot, 'tips');
  assert.equal(normSlotOf('Game.txt', 'tipsandtricks')?.slot, 'tips');
  assert.equal(normSlotOf('Game.png', 'images')?.own, 'image');
});

test('matchRomStem: exact, then unique normalized', () => {
  const roms = ['Contra (USA)', 'Contra (Japan)', 'Final Fantasy VII (Disc 1)'];
  assert.equal(matchRomStem('contra (usa)', roms), 'Contra (USA)');
  assert.equal(matchRomStem('Contra', roms), null); // two candidates
  assert.equal(matchRomStem('Final Fantasy VII', roms), 'Final Fantasy VII (Disc 1)');
  assert.equal(matchRomStem('1942', ['1942 (Japan)']), null);
});

test('Skraper kind folders stay; merged files go back to kind folders under the ROM name', async () => {
  // Папка медиа консоли — сама цель («Отдельные папки»: <консоль>/media). / The console media folder is the target.
  const t = mkTree({
    'boxes/Game (USA).png': 'BOX',
    'images/Game (USA).png': 'MIX',
    'manuals/Game (USA).pdf': 'PDF',
    'fanart/Game (USA).png': 'FAN',
    'wheel/Other (Europe).png': 'W0',
    // Слитые раньше (до PR #149). / Merged earlier (before PR #149).
    'images/Game (USA)-image.png': 'BOX',
    'images/Game (USA)-thumb.png': 'SNAP',
    'images/Game (USA)-map.png': 'MAP1',
    'images/Game (USA)-map2.png': 'MAP2',
    'images/Game (USA)-fanart.png': 'FAN2',
    'marquees/Game (USA)-marquee.png': 'LOGO',
    'marquees/Game (USA)-screenmarquee.png': 'SM',
    'videos/Game (USA)-video.mp4': 'VID',
  });
  const dir = handle('media', t);
  const plan = await planConsoleMedia(dir, 'psx/media', { direct: true });
  const of = (type: string) =>
    plan.actions.filter((a) => a.type === type).map((a: any) => `${a.from} -> ${a.to}`).sort();
  assert.deepEqual(of('move'), [
    'images/Game (USA)-map.png -> maps/Game (USA).png',
    'images/Game (USA)-map2.png -> maps/Game (USA)-map2.png',
    'images/Game (USA)-thumb.png -> screenshot/Game (USA).png',
    'marquees/Game (USA)-marquee.png -> wheel/Game (USA).png', // папка вида, что уже есть / the existing kind folder
    'marquees/Game (USA)-screenmarquee.png -> screenmarquee/Game (USA).png',
    'videos/Game (USA)-video.mp4 -> videos/Game (USA).mp4',
  ]);
  assert.deepEqual(of('duplicate'), ['images/Game (USA)-image.png -> boxes/Game (USA).png']);
  assert.deepEqual(of('conflict'), ['images/Game (USA)-fanart.png -> fanart/Game (USA).png']);

  const r = await applyConsolePlan(plan, { deleteDuplicates: false });
  assert.deepEqual(r, { moved: 6, deleted: 0, failed: 0 });
  assert.deepEqual(ls(t, 'maps'), ['Game (USA)-map2.png', 'Game (USA).png']);
  assert.equal(t.dirs.get('maps')!.files.get('Game (USA)-map2.png'), 'MAP2');
  assert.deepEqual(ls(t, 'screenshot'), ['Game (USA).png']);
  assert.deepEqual(ls(t, 'wheel'), ['Game (USA).png', 'Other (Europe).png']);
  assert.deepEqual(ls(t, 'videos'), ['Game (USA).mp4']);
  // Ничего не удалено: дубль и другой fanart остались. / Nothing deleted: the duplicate and the other fan art stay.
  assert.deepEqual(ls(t, 'images'), ['Game (USA)-fanart.png', 'Game (USA)-image.png', 'Game (USA).png']);
  assert.equal(t.dirs.get('fanart')!.files.get('Game (USA).png'), 'FAN');
  assert.ok(!t.dirs.has('marquees'), 'emptied folder removed');

  // Повтор: только дубль и конфликт; с галочкой дубль уходит. / Re-run: only the duplicate and the conflict.
  const plan2 = await planConsoleMedia(dir, 'psx/media', { direct: true });
  assert.deepEqual(plan2.actions.filter((a) => a.type === 'move'), []);
  const r2 = await applyConsolePlan(plan2, { deleteDuplicates: true });
  assert.equal(r2.deleted, 1);
  assert.deepEqual(ls(t, 'images'), ['Game (USA)-fanart.png', 'Game (USA).png']);
});

test('apply never overwrites a target that appeared after planning', async () => {
  const t = mkTree({ 'images/A-thumb.png': 'S1' });
  const dir = handle('media', t);
  const plan = await planConsoleMedia(dir, 'nes/media', { direct: true });
  t.dirs.set('screenshot', { dirs: new Map(), files: new Map([['A.png', 'OTHER']]) });
  const r = await applyConsolePlan(plan, { deleteDuplicates: true });
  assert.deepEqual(r, { moved: 0, deleted: 0, failed: 1 });
  assert.equal(t.dirs.get('screenshot')!.files.get('A.png'), 'OTHER');
  assert.deepEqual(ls(t, 'images'), ['A-thumb.png']);
});

test('findConsoleDirsWithMedia finds consoles under roms/', async () => {
  const t = mkTree({ 'roms/psx/media/images/a.png': '', 'roms/nes/a.nes': '', 'snes/media/videos/b.mp4': '' });
  const found = (await findConsoleDirsWithMedia(handle('root', t))).map((f) => f.path).sort();
  assert.deepEqual(found, ['roms/psx', 'snes']);
});

test('rewriteGamelistPaths handles escaped ampersands', () => {
  const xml = '<image>./media/images/A &amp; B.png</image>';
  assert.equal(
    rewriteGamelistPaths(xml, [{ from: 'media/images/A & B.png', to: 'images/A & B-image.png' }]),
    '<image>./images/A &amp; B-image.png</image>'
  );
});

test('all Skraper folders inside the console media/ stay as they are', async () => {
  const t = mkTree({
    'Battletoads (USA).nes': 'ROM',
    'media/boxes/Battletoads (USA).png': 'BOX',
    'media/images/Battletoads (USA).png': 'MIX',
    'media/screenshot/Battletoads (USA).png': 'SNAP',
    'media/wheels/Battletoads (USA).png': 'WHEEL',
    'media/screenmarquee/Battletoads (USA).png': 'SM',
    'media/steamgrid/Battletoads (USA).png': 'GRID',
    'media/support/Battletoads (USA).png': 'CART',
    'media/supporttexture/Battletoads (USA).png': 'TEX',
    'media/maps/Battletoads (USA).png': 'MAP',
    'media/tipsandtricks/Battletoads (USA).pdf': 'TIPS',
    'media/fanart/Battletoads (USA).jpg': 'FAN',
    'media/videos/Battletoads (USA).mp4': 'VID',
    'media/manuals/Battletoads (USA).pdf': 'MAN',
  });
  let seen = 0;
  const plan = await planConsoleMedia(handle('nes', t), 'nes', { onFile: () => seen++ });
  assert.equal(seen, 13);
  assert.deepEqual(plan.actions, []);
});

test('plan and apply stop on abort', async () => {
  const t = mkTree({ 'images/A-image.png': 'B', 'images/A-fanart.png': 'F' });
  const ac = new AbortController();
  ac.abort();
  await assert.rejects(planConsoleMedia(handle('media', t), 'nes/media', { signal: ac.signal, direct: true }), /aborted/);
  const plan = await planConsoleMedia(handle('media', t), 'nes/media', { direct: true });
  assert.equal(plan.actions.length, 2);
  const r = await applyConsolePlan(plan, { deleteDuplicates: false, signal: ac.signal });
  assert.equal(r.moved, 0);
  assert.equal(r.aborted, true);
});

test('sameBytes compares big files in chunks', async () => {
  const big = new Uint8Array(3 * 1024 * 1024 + 5);
  big[big.length - 1] = 7;
  const other = big.slice();
  assert.equal(await sameBytes(new Blob([big]), new Blob([other])), true);
  other[other.length - 1] = 8;
  assert.equal(await sameBytes(new Blob([big]), new Blob([other])), false);
});

// Иерархия папок: битность, единая папка (media/ рядом с roms/), ES-DE downloaded_media.
// Folder hierarchy: bitness folders, single folder (media/ next to roms/), ES-DE downloaded_media.
test('findConsoleDirsWithMedia: deep Skraper folders under roms/<bitness>/<console>', async () => {
  const t = mkTree({ 'roms/16bit/snes/a.sfc': '', 'roms/16bit/snes/media/box2dfront/a.png': 'A' });
  const found = (await findConsoleDirsWithMedia(handle('root', t))).map((f) => f.path);
  assert.deepEqual(found, ['roms/16bit/snes']);
});

test('ES-DE: downloaded_media/<console>/covers goes next to the ROMs', async () => {
  const t = mkTree({
    'ROMs/snes/Super Metroid (USA).sfc': '',
    'downloaded_media/snes/covers/Super Metroid (USA).png': 'C',
    'downloaded_media/snes/screenshots/Super Metroid (USA).png': 'S',
  });
  const root = handle('root', t);
  const found = await findConsoleDirsWithMedia(root);
  assert.equal(found.length, 1);
  assert.equal(found[0].path, 'downloaded_media/snes');
  assert.equal(found[0].direct, true);
  const plan = await planConsoleMedia(found[0].dir, found[0].path, { romDir: found[0].romDir, targetDir: found[0].targetDir, direct: true });
  const moves = plan.actions.filter((a) => a.type === 'move').map((a: any) => a.to).sort();
  // Папки и имена ES-DE не меняются. / ES-DE folders and names stay.
  assert.deepEqual(moves, ['covers/Super Metroid (USA).png', 'screenshots/Super Metroid (USA).png']);
  await applyConsolePlan(plan, { deleteDuplicates: false });
  assert.deepEqual(ls(t, 'ROMs/snes/covers'), ['Super Metroid (USA).png']);
  assert.equal(t.dirs.get('downloaded_media')!.dirs.get('snes')!.dirs.size, 0);
});

test('single folder: Skraper media in roms/<console>/media goes to the media/ mirror', async () => {
  const t = mkTree({
    'roms/8bit/nes/Metroid (USA).nes': '',
    'roms/8bit/nes/media/box2dfront/Metroid (USA).png': 'B',
    'media/8bit/nes/images/Mega Man 2 (USA)-image.png': 'M',
  });
  const root = handle('root', t);
  // Зеркало: roms/<путь> → media/<путь>. / Mirror: roms/<path> → media/<path>.
  const targetFor = async (d: any) => {
    let m = await root.getDirectoryHandle('media', { create: true });
    for (const seg of ['8bit', d.name]) m = await m.getDirectoryHandle(seg, { create: true });
    return m;
  };
  const found = await findConsoleDirsWithMedia(root, 4, targetFor);
  // Зеркало тоже смотрится: слитые раньше файлы вернутся в папки видов. / The mirror is read too: merged files go back.
  assert.deepEqual(found.map((f) => f.path), ['roms/8bit/nes', 'media/8bit/nes']);
  const f = found[0];
  const plan = await planConsoleMedia(f.dir, f.path, { targetDir: f.targetDir });
  await applyConsolePlan(plan, { deleteDuplicates: false });
  assert.deepEqual(ls(t, 'media/8bit/nes/box2dfront'), ['Metroid (USA).png']);
  assert.deepEqual(ls(t, 'media/8bit/nes/images'), ['Mega Man 2 (USA)-image.png']);
  assert.equal(t.dirs.get('roms')!.dirs.get('8bit')!.dirs.get('nes')!.dirs.has('images'), false);
});

test('single folder: a merged file in the mirror goes back to its kind folder, a different one there is a conflict', async () => {
  const t = mkTree({
    'roms/8bit/nes/Metroid (USA).nes': '',
    'media/8bit/nes/images/Metroid (USA)-image.png': 'M',
    'media/8bit/nes/box2dfront/Metroid (USA).png': 'B',
  });
  const root = handle('root', t);
  const targetFor = async (d: any) => (await (await root.getDirectoryHandle('media')).getDirectoryHandle('8bit')).getDirectoryHandle(d.name);
  const found = await findConsoleDirsWithMedia(root, 4, targetFor);
  assert.deepEqual(found.map((f) => [f.path, f.direct]), [['media/8bit/nes', true]]);
  const plan = await planConsoleMedia(found[0].dir, found[0].path, { romDir: found[0].romDir, targetDir: found[0].targetDir, direct: true });
  // box2dfront на месте; images/<ром>-image упирается в другую обложку в box2dfront — конфликт, ничего не трогаем.
  // box2dfront is in place; images/<rom>-image hits a different cover in box2dfront: a conflict, left alone.
  assert.deepEqual(plan.actions.map((a: any) => [a.type, a.from, a.to]), [['conflict', 'images/Metroid (USA)-image.png', 'box2dfront/Metroid (USA).png']]);
});

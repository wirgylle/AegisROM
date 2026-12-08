// Страж правила хранения (00-storage-order, Valentin 2026-12-08): медиа базы лежит только в
// <консоль>/media/<вид> («консоль: ромы + медиа») или media/<битность>/<консоль>/<вид> («папки рядом»).
// Ни файлов, ни пустых папок медиа рядом с ромами. Тест гоняет все пути записи ядра и инструменты,
// которые через него пишут, и падает, если хоть что-то легло вне media.
// Guard for the storage rule: library media lives only in <console>/media/<kind> or
// media/<bits>/<console>/<kind>. Nothing next to ROMs, not even empty folders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  ensureStorageLayout,
  layoutRootOfDir,
  mediaHomeFor,
  mediaMirrorDirFor,
  mediaWriteDirFor,
  setActiveStorageLayout,
  setSeparateMediaResolvers,
} from './storage.ts';
import { carryMediaWithRom } from './mediaCarry.ts';
import { mediaTargetForSource, setLibraryResolvers } from './mediaTarget.ts';
import { MemDir, MemFile } from './memFs.ts';
import { GAME_MEDIA_DIR_KIND, KIND_DIR, LAYOUT_MEDIA_DIRS } from '../utils/gameMediaKinds.ts';
import { applyExtrasSort, type ExtrasPlan } from '../utils/extrasSort.ts';
import { applyMediaDedup, planMediaDedup } from '../utils/mediaDedup.ts';

const MEDIA_DIR_NAMES = new Set<string>([
  ...LAYOUT_MEDIA_DIRS,
  ...Object.keys(GAME_MEDIA_DIR_KIND),
  ...Object.values(KIND_DIR),
  'media',
]);

async function dirAt(root: MemDir, path: string): Promise<MemDir> {
  let d = root;
  for (const seg of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(seg, { create: true });
  return d;
}

async function put(root: MemDir, path: string, body = path): Promise<MemFile> {
  const parts = path.split('/');
  const name = parts.pop()!;
  const d = await dirAt(root, parts.join('/'));
  const fh = await d.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(body);
  await w.close();
  return fh;
}

/** Все папки медиа под rel, которые лежат вне разрешённых мест. / Media folders outside the allowed places. */
function strayMediaDirs(root: MemDir, allowed: (segs: string[]) => boolean): string[] {
  const out: string[] = [];
  const walk = (d: MemDir, segs: string[]) => {
    for (const [name, e] of d.entries) {
      if (!(e instanceof MemDir)) continue;
      const next = [...segs, name];
      if (MEDIA_DIR_NAMES.has(name.toLowerCase()) && !allowed(next)) out.push(next.join('/'));
      walk(e, next);
    }
  };
  walk(root, []);
  return out;
}

const ALIASES: Record<string, string> = { nes: 'nes', snes: 'snes', psx: 'psx' };
const GEN: Record<string, string> = { nes: '1_8bit', snes: '2_16bit', psx: '4_32_64bit' };

function registerLibrary(romsRoot: MemDir, byGen: boolean) {
  setLibraryResolvers({
    romsRoot: () => romsRoot,
    consoleDir: async (code, create) => {
      let d: any = romsRoot;
      for (const seg of byGen ? [GEN[code], code] : [code]) d = await d.getDirectoryHandle(seg, create ? { create: true } : undefined);
      return d;
    },
    consoleOfDirName: (n) => ALIASES[n] || null,
  });
}

function reset() {
  setActiveStorageLayout(null);
  setSeparateMediaResolvers(null, null);
  setLibraryResolvers(null);
}

/** Все пути записи ядра и инструменты, которые через них пишут. / Every core write path and its tools. */
async function runEveryWriter(romsRoot: MemDir, romDir: MemDir, src: MemDir) {
  await mediaWriteDirFor(romDir);
  await mediaHomeFor(romDir, { create: true });
  await mediaMirrorDirFor(romDir, true);
  await put(romDir, 'Contra (USA).nes');
  await put(src, 'boxes/Contra (USA).png');
  await put(src, 'videos/Contra (USA).mp4');
  // Переименование рома: медиа едет за ним. / ROM rename: media follows.
  await carryMediaWithRom(src, romDir, 'Contra (USA)', 'Contra (USA) [!]');
  // «Упорядочить медиа» из чужой папки. / Tidy from a source folder.
  const t = await mediaTargetForSource(null, ['F:', 'BDRoms', 'nes', 'media']);
  if ('targetDir' in t) await put(t.targetDir as MemDir, 'boxes/Contra (USA).png');
  // «Разбор доп. файлов». / Extras sort.
  const boxHandle = await put(src, 'extras/boxes/Contra (USA).png');
  const plan: ExtrasPlan = {
    items: [
      {
        rel: 'boxes/Contra (USA).png',
        name: 'Contra (USA).png',
        size: 22,
        handle: boxHandle,
        parent: null,
        category: 'covers',
        mediaKind: 'boxart',
        rom: { id: 'r1', consoleCode: 'nes', stem: 'Contra (USA)', title: 'Contra', relativePath: 'Contra (USA).nes' },
        consoleCode: 'nes',
        matchBy: 'name',
        target: { base: 'media', segs: ['boxes'], name: 'Contra (USA).png' },
      },
    ],
    stats: [],
    files: 1,
    bytes: 22,
  };
  await applyExtrasSort(plan, {
    romDirFor: async () => romDir,
    consoleDirFor: async () => romDir,
    mediaHomeFor: (rd, create) => mediaMirrorDirFor(rd, create),
    serviceDir: () => null,
  }, { categories: new Set(['covers']), policy: 'keep_old', move: false });
  void romsRoot;
}

test('папки рядом (единая), режим включён: ничего не пишется вне media/<битность>/<консоль>', async () => {
  reset();
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'gen_then_console');
  setActiveStorageLayout(layout);
  registerLibrary(layout.dirs.roms, true);
  try {
    const romDir = await dirAt(layout.dirs.roms, '1_8bit/nes');
    const src = await dirAt(new MemDir('F:'), 'BDRoms/nes/media');
    await runEveryWriter(layout.dirs.roms, romDir, src);
    assert.deepEqual(strayMediaDirs(layout.dirs.roms, () => false), []);
    assert.ok((await dirAt(layout.dirs.media, '1_8bit/nes/boxes')).entries.has('Contra (USA).png'));
  } finally {
    reset();
  }
});

test('папки рядом, единая папка НЕ включилась в сеансе: компоновка по метке базы, не roms/<консоль>/images', async () => {
  reset();
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'gen_then_console');
  // Сеанс думает, что это «отдельные папки» с корнем roms/ (причина задвоения в 0.7.4-dev).
  // The session thinks these are separate folders rooted at roms/ (the cause of the duplicates).
  setSeparateMediaResolvers(() => layout.dirs.roms, (n) => ALIASES[n] || null);
  registerLibrary(layout.dirs.roms, true);
  try {
    const romDir = await dirAt(layout.dirs.roms, '1_8bit/nes');
    assert.deepEqual((await layoutRootOfDir(romDir))?.segs, ['1_8bit', 'nes']);
    const src = await dirAt(new MemDir('F:'), 'BDRoms/nes/media');
    await runEveryWriter(layout.dirs.roms, romDir, src);
    assert.deepEqual(strayMediaDirs(layout.dirs.roms, () => false), []);
    assert.ok((await dirAt(layout.dirs.media, '1_8bit/nes/boxes')).entries.has('Contra (USA).png'));
  } finally {
    reset();
  }
});

test('консоль: ромы + медиа (отдельные папки): только <консоль>/media/<вид>', async () => {
  reset();
  const lib = new MemDir('Roms');
  setSeparateMediaResolvers(() => lib, (n) => ALIASES[n] || null);
  registerLibrary(lib, false);
  try {
    const romDir = await dirAt(lib, 'nes');
    const src = await dirAt(new MemDir('F:'), 'BDRoms/nes/media');
    await runEveryWriter(lib, romDir, src);
    // Разрешено: nes/media и всё внутри. / Allowed: nes/media and below.
    assert.deepEqual(strayMediaDirs(lib, (segs) => segs.length >= 2 && segs[1] === 'media'), []);
    assert.ok((await dirAt(lib, 'nes/media/boxes')).entries.has('Contra (USA).png'));
  } finally {
    reset();
  }
});

test('ром вне базы при включённой единой папке: писать некуда, рядом с ромом ничего', async () => {
  reset();
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'gen_then_console');
  setActiveStorageLayout(layout);
  try {
    const old = await dirAt(new MemDir('F:'), 'BDRoms/nes');
    assert.equal(await mediaWriteDirFor(old), null);
    assert.equal(await mediaHomeFor(old, { create: true }), null);
    assert.equal(await mediaMirrorDirFor(old, true), null);
    assert.deepEqual(strayMediaDirs(old, () => false), []);
  } finally {
    reset();
  }
});

test('восстановление: копии в roms/<консоль>/images находит «Чистка дублей», остаётся копия в media, папка рядом с ромом убирается', async () => {
  reset();
  const root = new MemDir('AegisROM');
  const { layout } = await ensureStorageLayout(root, 'gen_then_console');
  setActiveStorageLayout(layout);
  try {
    await put(layout.dirs.roms, '1_8bit/nes/1942 (World).nes');
    await put(layout.dirs.roms, '1_8bit/nes/images/1942 (World)-image.png', 'PIC');
    await put(layout.dirs.media, '1_8bit/nes/images/1942 (World)-image.png', 'PIC');
    const plan = await planMediaDedup({
      roots: [{ dir: root as any, label: 'AegisROM' }],
      games: [{ id: 'g1', console: 'nes', romDirRel: '1_8bit/nes', stems: ['1942 (World)'] }],
      homeDirFor: async () => mediaMirrorDirFor(await dirAt(layout.dirs.roms, '1_8bit/nes'), false),
      consoleOfDirName: (n) => ALIASES[n] || null,
    });
    assert.equal(plan.items.length, 1);
    assert.match(plan.items[0].file.display, /roms\/1_8bit\/nes\/images/);
    assert.match(plan.items[0].keep.display, /media\/1_8bit\/nes\/images/);
    const res = await applyMediaDedup(plan.items);
    assert.equal(res.removed, 1);
    assert.equal(res.prunedDirs, 1);
    assert.deepEqual(strayMediaDirs(layout.dirs.roms, () => false), []);
    assert.ok((await dirAt(layout.dirs.media, '1_8bit/nes/images')).entries.has('1942 (World)-image.png'));
  } finally {
    reset();
  }
});

// Статическая проверка: в коде библиотеки нет создания папок раскладок устройств. Сборка (buildMedia,
// движок сборок) и старое окно --legacy-window здесь не проверяются: там раскладка устройства и нужна.
// Static check: library code never creates device-layout folders. The build export is exempt.
test('код не создаёт images/marquees/videos (кроме выгрузки сборки)', () => {
  const EXEMPT = new Set(['buildMedia.ts', 'buildsAndConverterEngine.ts']);
  const bad: string[] = [];
  const re = /getDirectoryHandle\(\s*['"](images|marquees|videos)['"]\s*,\s*\{\s*create:\s*true/g;
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        walk(p);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(name) || name.endsWith('.test.ts') || EXEMPT.has(name)) continue;
      const text = readFileSync(p, 'utf8');
      for (const m of text.matchAll(re)) {
        const line = text.slice(0, m.index).split('\n').length;
        // Спасение картинок фантомных папок пишет в папку медиа по компоновке (rescueHome).
        // Phantom rescue writes into the layout media folder (rescueHome).
        const before = text.slice(Math.max(0, (m.index || 0) - 40), m.index);
        if (/rescueHome\.\s*$/.test(before)) continue;
        bad.push(`${p}:${line}`);
      }
    }
  };
  walk(join(import.meta.dirname, '..'));
  assert.deepEqual(bad, []);
});

// Тесты обновления сборки из библиотеки: `npm test`. / Build update from library tests: `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SavedBuildItem } from '../types/aegis';
import { parseGamelistEntries } from './gamelistXml.ts';
import { buildGamelistXml } from './buildMedia.ts';
import {
  type BuildUpdateLibRow,
  classifyBuildItem,
  collectNewRomCandidates,
  diffGamelistInfo,
  editionChanges,
  indexLibrary,
  knownIdsForBuild,
  libraryGameInfo,
  matchBuildItem,
  mergeBuildItems,
  mergeManifestItems,
  mergeWithCardEntry,
  newRomEntry,
  oldBuildFilesToRemove,
  pathInConsoleFolder,
  stemOfPath,
  summarizeBuildUpdate,
} from './buildUpdate.ts';

const item = (over: Partial<SavedBuildItem> = {}): SavedBuildItem => ({
  gameId: 'nes/Contra.nes_131088_7D0A2F3C',
  title: 'Contra',
  consoleShort: 'NES',
  cleanFile: 'Contra (USA).nes',
  oldFile: 'Contra (USA).nes',
  region: 'USA',
  crc32: '7D0A2F3C',
  sourceExt: '.nes',
  targetExt: '.nes',
  folderPath: 'nes',
  targetPath: 'nes/Contra.nes',
  ...over,
});

const lib = (over: Partial<BuildUpdateLibRow> = {}): BuildUpdateLibRow => ({
  id: 'nes/Contra.nes_131088_7D0A2F3C',
  title: 'Contra',
  consoleShort: 'NES',
  cleanFile: 'Contra (USA).nes',
  oldFile: 'Contra (USA).nes',
  region: 'USA',
  crc32: '7D0A2F3C',
  ...over,
});

test('matchBuildItem: по id, по исходному файлу, иначе по названию с приоритетом RUS', () => {
  const idx = indexLibrary([
    lib({ id: 'a', region: 'USA' }),
    lib({ id: 'b', region: 'RUS', cleanFile: 'Contra (RUS).nes', oldFile: 'Contra (RUS).nes' }),
  ]);
  assert.equal(matchBuildItem(item({ gameId: 'a' }), idx)?.id, 'a');
  assert.equal(matchBuildItem(item({ gameId: 'zzz' }), idx)?.id, 'a');
  assert.equal(matchBuildItem(item({ gameId: 'zzz', oldFile: 'Contra (Japan).nes' }), idx)?.id, 'b');
  assert.equal(matchBuildItem(item({ gameId: 'zzz', title: 'Other', cleanFile: 'Other.nes', oldFile: 'Other.nes' }), idx), undefined);
  // Файл тот же, а название и CRC поменялись. / Same file, new title and CRC.
  const idx2 = indexLibrary([lib({ id: 'c', title: 'Contra Rus Edition', crc32: 'FFFFFFFF' })]);
  assert.equal(matchBuildItem(item({ gameId: 'old-id' }), idx2)?.id, 'c');
});

test('editionChanges: регион, CRC, исходный файл; заглушки CRC не считаются', () => {
  assert.deepEqual(editionChanges(item(), lib()), []);
  const r = editionChanges(item(), lib({ region: 'RUS', crc32: 'AAAAAAAA', cleanFile: 'Contra (RUS).nes', oldFile: 'Contra (RUS).nes' }));
  assert.deepEqual(r.map((x) => x.code), ['region', 'crc', 'sourceFile']);
  assert.deepEqual(editionChanges(item({ crc32: 'A1B2C3D4' }), lib({ crc32: 'FFFFFFFF' })), []);
});

test('stemOfPath, pathInConsoleFolder, oldBuildFilesToRemove', () => {
  assert.equal(stemOfPath('psx/Final Fantasy VII (RUS)/Final Fantasy VII (RUS).m3u'), 'Final Fantasy VII (RUS)');
  assert.equal(stemOfPath('nes/Super Mario Bros. 3.nes'), 'Super Mario Bros. 3');
  assert.equal(pathInConsoleFolder('psx/A/A.m3u', 'psx'), 'A/A.m3u');
  assert.deepEqual(oldBuildFilesToRemove(item()), { kind: 'file', path: 'nes/Contra.nes' });
  assert.deepEqual(
    oldBuildFilesToRemove(item({ folderPath: 'psx', targetPath: 'psx/FF7/FF7.m3u', m3uFileName: 'FF7.m3u' })),
    { kind: 'dir', path: 'psx/FF7' }
  );
});

test('libraryGameInfo: правки редактора важнее gamelist.xml рядом с ромом и экранируются', () => {
  const info = libraryGameInfo({ desc: 'old', genre: 'Shooter', players: '1' }, { desc: 'Run & gun', players: '2' });
  assert.deepEqual(info, { desc: 'Run &amp; gun', genre: 'Shooter', players: '2' });
});

test('diffGamelistInfo: только реально изменённые поля, пустое в библиотеке — не изменение', () => {
  const [card] = parseGamelistEntries(
    '<gameList><game><path>./Contra.nes</path><name>Contra</name><desc>Run &amp;  gun</desc><rating>0.8</rating><genre>Shooter</genre></game></gameList>'
  );
  assert.deepEqual(diffGamelistInfo({ desc: 'Run &amp; gun', rating: '0.80' }, 'Contra', card), []);
  assert.deepEqual(diffGamelistInfo({ desc: 'New text', developer: 'Konami' }, 'Contra (RUS)', card), ['name', 'desc', 'developer']);
  assert.deepEqual(diffGamelistInfo({ desc: 'x' }, 'Contra', undefined), []);
});

test('mergeWithCardEntry: недостающее берётся с флешки, медиа — только если файл есть', () => {
  const [card] = parseGamelistEntries(
    '<gameList><game><path>./Contra.nes</path><name>Contra</name><genre>Shooter</genre><image>./images/Contra-image.png</image><video>./videos/Contra-video.mp4</video></game></gameList>'
  );
  const r = mergeWithCardEntry({ desc: 'New' }, { thumbnail: 'images/Contra-thumb.png' }, card, (rel) => rel.startsWith('images/'));
  assert.deepEqual(r.info, { desc: 'New', genre: 'Shooter' });
  assert.deepEqual(r.media, { thumbnail: 'images/Contra-thumb.png', image: 'images/Contra-image.png' });
});

test('buildGamelistXml: dropPaths убирает старую запись, чужие сохраняются', () => {
  const existing =
    '<gameList><game><path>./Contra.nes</path><name>Contra</name></game><game><path>./Other.nes</path><name>Other</name></game></gameList>';
  const xml = buildGamelistXml([{ path: 'Contra (RUS).nes', name: 'Contra', media: {} }], existing, ['Contra.nes']);
  const paths = parseGamelistEntries(xml).map((e) => e.path);
  assert.deepEqual(paths, ['./Other.nes', './Contra (RUS).nes']);
});

test('collectNewRomCandidates: новые после записи, старые без галочки, чужие консоли и демо мимо', () => {
  const rows = [
    lib(),
    lib({ id: 'nes-new', title: 'Battletoads', cleanFile: 'Battletoads.nes', oldFile: 'Battletoads.nes' }),
    lib({ id: 'nes-old', title: 'Jackal', cleanFile: 'Jackal.nes', oldFile: 'Jackal.nes' }),
    lib({ id: 'snes-1', consoleShort: 'SNES', title: 'Contra III' }),
    lib({ id: 'b_nes_1', title: 'Demo' }),
  ];
  const build = { items: [item()], knownLibraryIds: [item().gameId, 'nes-old'] };
  const r = collectNewRomCandidates(build, rows, new Set([item().gameId]));
  assert.deepEqual(r.fresh.map((x) => x.id), ['nes-new']);
  assert.deepEqual(r.older.map((x) => x.id), ['nes-old']);
  // Без сохранённого списка новизну не проверить: всё в older.
  const legacy = collectNewRomCandidates({ items: [item()] }, rows, new Set([item().gameId]));
  assert.deepEqual(legacy.fresh, []);
  assert.deepEqual(legacy.older.map((x) => x.id), ['nes-new', 'nes-old']);
  assert.deepEqual(knownIdsForBuild(new Set(['NES']), rows), [item().gameId, 'nes-new', 'nes-old']);
});

test('classifyBuildItem: changed / missing / refresh / gone / без изменений', () => {
  const base = { itemIndex: 0, item: item(), lib: lib(), hasFile: true, onCard: true, newFolderPath: 'nes', newStem: 'Contra' };
  assert.equal(classifyBuildItem(base), null);

  const changed = classifyBuildItem({ ...base, lib: lib({ region: 'RUS' }), newStem: 'Contra (RUS)' })!;
  assert.equal(changed.group, 'changed');
  assert.equal(changed.apply, 'full');
  assert.deepEqual(changed.reasons.map((r) => r.code), ['region', 'rename']);

  const noFile = classifyBuildItem({ ...base, hasFile: false, onCard: false })!;
  assert.equal(noFile.group, 'missing');
  assert.equal(noFile.selected, false);

  const refresh = classifyBuildItem({ ...base, infoTags: ['desc'], mediaKinds: ['image'], mediaChanged: ['image'] })!;
  assert.equal(refresh.group, 'refresh');
  assert.equal(refresh.apply, 'refresh');
  assert.deepEqual(refresh.forceMedia, ['image']);
  assert.deepEqual(refresh.reasons.map((r) => r.code), ['info', 'media']);

  const gone = classifyBuildItem({ ...base, lib: undefined })!;
  assert.equal(gone.group, 'gone');
  assert.equal(gone.apply, 'none');
  assert.equal(classifyBuildItem({ ...base, lib: undefined, item: item({ gameId: 'b_nes_1' }) }), null);
});

test('summarizeBuildUpdate: счёт групп и выбранного', () => {
  const entries = [
    newRomEntry(lib({ id: 'n1' }), true, true),
    newRomEntry(lib({ id: 'n2' }), true, false),
    newRomEntry(lib({ id: 'o1' }), false, true),
    classifyBuildItem({ itemIndex: 0, item: item(), lib: lib(), hasFile: true, onCard: true, newStem: 'Contra', infoTags: ['desc'] })!,
  ];
  const s = summarizeBuildUpdate(entries);
  assert.equal(s.counts.new, 2);
  assert.equal(s.counts.older, 1);
  assert.equal(s.counts.refresh, 1);
  assert.equal(s.selectedFull, 1);
  assert.equal(s.selectedRefresh, 1);
});

test('mergeBuildItems и mergeManifestItems', () => {
  const a = item();
  const b = item({ gameId: 'x', title: 'Jackal', targetPath: 'nes/Jackal.nes' });
  const merged = mergeBuildItems([a, b], new Map([[0, { ...a, region: 'RUS', targetPath: 'nes/Contra (RUS).nes' }]]), [
    item({ gameId: 'y', targetPath: 'nes/Battletoads.nes' }),
    item({ gameId: 'dup', targetPath: 'nes/jackal.nes' }),
  ]);
  assert.deepEqual(merged.map((i) => i.targetPath), ['nes/Contra (RUS).nes', 'nes/Jackal.nes', 'nes/Battletoads.nes']);

  const m = mergeManifestItems(
    [{ targetPath: 'nes/Contra.nes', v: 1 }, { targetPath: 'nes/Jackal.nes', v: 1 }],
    [{ targetPath: 'nes/Contra (RUS).nes', v: 2 }, { targetPath: 'nes/Jackal.nes', v: 2 }],
    ['nes/Contra.nes']
  );
  assert.deepEqual(m, [{ targetPath: 'nes/Jackal.nes', v: 2 }, { targetPath: 'nes/Contra (RUS).nes', v: 2 }]);
});

// Простая «флешка» в памяти. / A tiny in-memory card.
function fakeDir(name: string, tree: Record<string, string | Record<string, any>>): any {
  return {
    kind: 'directory',
    name,
    async getDirectoryHandle(n: string) {
      const v = tree[n];
      if (!v || typeof v === 'string') throw new Error('NotFound');
      return fakeDir(n, v);
    },
    async *values() {
      for (const [n, v] of Object.entries(tree)) {
        if (typeof v === 'string') yield { kind: 'file', name: n, getFile: async () => new Blob([v]) as any };
        else yield fakeDir(n, v);
      }
    },
  };
}

test('CardFolderReader: размеры, регистр имён, запись gamelist.xml', async () => {
  const { CardFolderReader } = await import('./buildUpdate.ts');
  const card = new CardFolderReader(
    fakeDir('EASYROMS', {
      nes: {
        'Contra.nes': '12345',
        'gamelist.xml': '<gameList><game><path>./Contra.nes</path><name>Contra</name><desc>x</desc></game></gameList>',
        images: { 'Contra-image.png': 'png' },
      },
    })
  );
  assert.equal(await card.fileSize('nes/contra.NES'), 5);
  assert.equal(await card.fileSize('nes/Jackal.nes'), null);
  assert.equal(await card.fileSize('snes/x.sfc'), null);
  assert.equal(await card.has('nes/images/Contra-image.png'), true);
  assert.equal((await card.gamelistEntry('nes', 'Contra.nes'))?.fields.desc, 'x');
  assert.equal(await card.gamelistEntry('nes', 'Jackal.nes'), undefined);
  assert.equal(await card.hasGamelist('snes'), false);
});

test('companionFilesToRemove: дорожки только своего образа', async () => {
  const { companionFilesToRemove } = await import('./buildUpdate.ts');
  const names = ['Contra.cue', 'Contra.bin', 'Contra (Track 2).bin', 'Contra Force.bin', 'Contra Force.cue', 'readme.txt'];
  assert.deepEqual(companionFilesToRemove('Contra.cue', names), ['Contra.bin', 'Contra (Track 2).bin']);
  assert.deepEqual(companionFilesToRemove('Contra.chd', names), []);
});

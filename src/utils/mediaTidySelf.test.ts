// Страж (2026-12-10, жалоба Valentin): «Упорядочить медиа» с «Удалить одинаковые копии» стёр все
// медиа PS2, которые уже лежали в папке медиа базы. Папка базы и выбранная папка пришли разными
// handle'ами, isSameEntry ответил «нет», и каждый файл стал «одинаковой копией» самого себя.
// Источник = цель никогда не должен удалять файл. На старом коде эти тесты падают.
// Guard: "Tidy media" with "Delete identical copies" wiped media already in the library media
// folder, because each file became an "identical copy" of itself. Source = target must never delete.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyConsolePlan, findConsoleDirsWithMedia, planConsoleMedia, sameDirEntry } from './mediaNormalize.ts';

type Node = { dirs: Map<string, Node>; files: Map<string, string> };
function mk(paths: Record<string, string>): Node {
  const root: Node = { dirs: new Map(), files: new Map() };
  for (const [p, body] of Object.entries(paths)) {
    const parts = p.split('/');
    const file = parts.pop()!;
    let n = root;
    for (const d of parts) {
      if (!n.dirs.has(d)) n.dirs.set(d, { dirs: new Map(), files: new Map() });
      n = n.dirs.get(d)!;
    }
    n.files.set(file, body);
  }
  return root;
}
/** Handle без опознания: isSameEntry всегда «нет», как у handle'ов разного рода. / A handle that never recognizes itself. */
function blind(name: string, n: Node): any {
  const fh = (f: string) => ({
    kind: 'file',
    name: f,
    getFile: async () => new Blob([n.files.get(f) ?? '']),
    isSameEntry: async () => false,
    createWritable: async () => {
      let b = '';
      return {
        write: async (d: any) => {
          b = typeof d === 'string' ? d : await d.text();
        },
        close: async () => {
          n.files.set(f, b);
        },
      };
    },
  });
  return {
    kind: 'directory',
    name,
    isSameEntry: async () => false,
    async *values() {
      for (const [k, v] of [...n.dirs]) yield blind(k, v);
      for (const k of [...n.files.keys()]) yield fh(k);
    },
    getDirectoryHandle: async (d: string, o?: any) => {
      if (!n.dirs.has(d)) {
        if (!o?.create) throw new Error('NotFound');
        n.dirs.set(d, { dirs: new Map(), files: new Map() });
      }
      return blind(d, n.dirs.get(d)!);
    },
    getFileHandle: async (f: string, o?: any) => {
      if (!n.files.has(f)) {
        if (!o?.create) throw new Error('NotFound');
        n.files.set(f, '');
      }
      return fh(f);
    },
    removeEntry: async (f: string) => {
      if (n.files.has(f)) n.files.delete(f);
      else n.dirs.delete(f);
    },
  };
}
const at = (n: Node, path: string) => path.split('/').reduce((x, p) => x.dirs.get(p)!, n);
const countFiles = (n: Node): number => n.files.size + [...n.dirs.values()].reduce((s, d) => s + countFiles(d), 0);

const PS2 = {
  'roms/6_128bit/ps2/God of War (USA).iso': 'R',
  'media/6_128bit/ps2/boxes/God of War (USA).png': 'B',
  'media/6_128bit/ps2/screenshot/God of War (USA).png': 'S',
  'media/6_128bit/ps2/titlescreens/God of War (USA).png': 'T',
  'media/6_128bit/ps2/wheels/God of War (USA).png': 'W',
  'media/6_128bit/ps2/fanart/God of War (USA).jpg': 'F',
  'media/6_128bit/ps2/videos/God of War (USA).mp4': 'V',
  'media/6_128bit/ps2/manuals/God of War (USA).pdf': 'P',
  'media/6_128bit/ps2/images/God of War (USA).png': 'I',
};

test('sameDirEntry recognizes one folder behind two blind handles, and two folders as different', async () => {
  const t = mk(PS2);
  const a = await blind('r', t).getDirectoryHandle('media');
  const b = await blind('r', t).getDirectoryHandle('media');
  const roms = await blind('r', t).getDirectoryHandle('roms');
  assert.equal(await sameDirEntry(a, b), true);
  assert.equal(await sameDirEntry(a, roms), false);
  // Проба за собой не оставляет файлов. / The probe leaves no files behind.
  assert.equal(countFiles(t), Object.keys(PS2).length);
});

test('single folder: media already in media/<bit>/ps2 is in place, delete-duplicates removes nothing', async () => {
  const t = mk(PS2);
  const root = blind('AegisROM', t);
  const resolve = async () => ({
    targetDir: await (await (await root.getDirectoryHandle('media')).getDirectoryHandle('6_128bit')).getDirectoryHandle('ps2'),
    romDir: await (await (await root.getDirectoryHandle('roms')).getDirectoryHandle('6_128bit')).getDirectoryHandle('ps2'),
  });
  const found = await findConsoleDirsWithMedia(root, 4, { resolve });
  assert.ok(found.length > 0);
  for (const f of found) {
    const p = await planConsoleMedia(f.dir, f.path, { romDir: f.romDir, targetDir: f.targetDir, direct: f.direct });
    assert.deepEqual(p.actions, [], 'files in place get no action');
    await applyConsolePlan(p, { deleteDuplicates: true });
  }
  assert.equal(countFiles(t), Object.keys(PS2).length);
});

test('separate folders: <console>/media as source and target through different handles keeps every file', async () => {
  const t = mk({
    'ps2/God of War (USA).iso': 'R',
    'ps2/media/boxes/God of War (USA).png': 'B',
    'ps2/media/screenshot/God of War (USA).png': 'S',
    'ps2/media/videos/God of War (USA).mp4': 'V',
  });
  const root = blind('Roms', t);
  const resolve = async () => ({
    targetDir: await (await root.getDirectoryHandle('ps2')).getDirectoryHandle('media'),
    romDir: await root.getDirectoryHandle('ps2'),
  });
  for (const f of await findConsoleDirsWithMedia(root, 4, { resolve })) {
    const p = await planConsoleMedia(f.dir, f.path, { romDir: f.romDir, targetDir: f.targetDir, direct: f.direct });
    await applyConsolePlan(p, { deleteDuplicates: true });
  }
  assert.equal(countFiles(t), 4);
});

test('a hand-made plan that calls a file its own duplicate deletes nothing', async () => {
  const t = mk(PS2);
  const a = await blind('r', t).getDirectoryHandle('media');
  const b = await blind('r', t).getDirectoryHandle('media');
  const dir = await (await a.getDirectoryHandle('6_128bit')).getDirectoryHandle('ps2');
  const targetDir = await (await b.getDirectoryHandle('6_128bit')).getDirectoryHandle('ps2');
  const rel = 'boxes/God of War (USA).png';
  const r = await applyConsolePlan(
    {
      path: 'ps2',
      dir,
      targetDir,
      direct: true,
      actions: [
        { type: 'duplicate', from: rel, to: rel, slot: 'box' as any },
        { type: 'move', from: 'screenshot/God of War (USA).png', to: 'screenshot/God of War (USA).png', slot: 'screenshot' as any, renamed: false },
      ],
    },
    { deleteDuplicates: true }
  );
  assert.equal(r.deleted, 0);
  assert.equal(r.moved, 0);
  assert.equal(at(t, 'media/6_128bit/ps2/boxes').files.size, 1);
  assert.equal(at(t, 'media/6_128bit/ps2/screenshot').files.size, 1);
});

test('a real identical copy elsewhere is still found and removed', async () => {
  const t = mk({
    'ps2/God of War (USA).iso': 'R',
    'ps2/media/boxes/God of War (USA).png': 'B',
    'ps2/images/God of War (USA)-image.png': 'B',
  });
  const root = blind('Roms', t);
  const resolve = async () => ({
    targetDir: await (await root.getDirectoryHandle('ps2')).getDirectoryHandle('media'),
    romDir: await root.getDirectoryHandle('ps2'),
  });
  let deleted = 0;
  for (const f of await findConsoleDirsWithMedia(root, 4, { resolve })) {
    const p = await planConsoleMedia(f.dir, f.path, { romDir: f.romDir, targetDir: f.targetDir, direct: f.direct });
    deleted += (await applyConsolePlan(p, { deleteDuplicates: true })).deleted;
  }
  assert.equal(at(t, 'ps2/media/boxes').files.get('God of War (USA).png'), 'B');
  assert.equal(countFiles(t), 2);
  assert.equal(deleted, 1);
});

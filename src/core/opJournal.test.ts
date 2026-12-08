import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendEntry, lastUndoable, markUndone, parseJournal, readJournal, segsUnder, splitRel, writeJournal } from './opJournal.ts';
import { MemDir } from './memFs.ts';

test('журнал «Отменить»: запись, последняя операция, отметка, переживает чтение с диска', async () => {
  const base = new MemDir('base');
  let j = parseJournal(null);
  j = appendEntry(j, { id: 'a', op: 'sort', at: 'x', moves: [{ from: 'psx/a.chd', to: 'psx/hackroms/a.chd' }] });
  j = appendEntry(j, { id: 'b', op: 'rename', at: 'y', moves: [{ from: 'nes/1.nes', to: 'nes/Contra.nes' }] });
  await writeJournal(base, j);
  const back = await readJournal(base);
  assert.equal(lastUndoable(back)?.id, 'b');
  assert.equal(lastUndoable(markUndone(back, 'b'))?.id, 'a');
  assert.deepEqual(splitRel('psx/hackroms/a.chd'), { segs: ['psx', 'hackroms'], name: 'a.chd' });
  assert.equal(parseJournal('nope').entries.length, 0);
});

test('segsUnder: путь папки от корня ромов', async () => {
  const root = new MemDir('roms');
  const d = await (await root.getDirectoryHandle('psx', { create: true })).getDirectoryHandle('hackroms', { create: true });
  assert.deepEqual(await segsUnder(root, d), ['psx', 'hackroms']);
  assert.equal(await segsUnder(root, new MemDir('other')), null);
});

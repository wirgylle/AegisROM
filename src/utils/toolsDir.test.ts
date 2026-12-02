import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nativeDirPath, normalizeToolsStatus, rootToolsPathOf } from './toolsDirCore.ts';

const native = (path: string) => ({ __aegisNativeFs: true, kind: 'directory', path, name: path.split(/[\\/]/).pop() });

test('rootToolsPathOf: tools/ handle path, root fallback, browser handles', () => {
  assert.equal(rootToolsPathOf(null), '');
  const layout: any = { root: native('D:\\Aegis'), dirs: { tools: native('D:\\Aegis\\tools') } };
  assert.equal(rootToolsPathOf(layout), 'D:\\Aegis\\tools');
  assert.equal(rootToolsPathOf({ root: native('D:\\Aegis\\'), dirs: {} } as any), 'D:\\Aegis\\tools');
  assert.equal(rootToolsPathOf({ root: native('/Users/v/Aegis'), dirs: { tools: null } } as any), '/Users/v/Aegis/tools');
  assert.equal(rootToolsPathOf({ root: { name: 'Aegis' }, dirs: { tools: { name: 'tools' } } } as any), '');
  assert.equal(nativeDirPath({ path: '/x' }), '');
});

test('normalizeToolsStatus fills defaults and rejects junk', () => {
  assert.equal(normalizeToolsStatus(null), null);
  assert.equal(normalizeToolsStatus({ ok: true }), null);
  const st = normalizeToolsStatus({ ok: true, chdmanAvailable: true, chdmanPath: 'D:\\Aegis\\tools\\chdman.exe', chdmanSource: 'rootTools' });
  assert.equal(st?.chdmanSource, 'rootTools');
  assert.equal(st?.chdmanExe, 'chdman');
  assert.equal(st?.toolsDir, '');
});

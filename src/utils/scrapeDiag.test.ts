import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diagVerdictKey, distinctNetworkReasons, hostCheckLine, type HostCheck } from './scrapeDiag.ts';

const tf = (k: string, v: Record<string, string | number> = {}) => `${k}|${Object.entries(v).map(([a, b]) => `${a}=${b}`).join(',')}`;

test('вердикт: всё недоступно, Libretro закрыт, лимит GitHub', () => {
  const h = (id: string, ok: boolean, extra: Partial<HostCheck> = {}): HostCheck => ({ id, host: id, ok, ms: 1, ...extra });
  assert.equal(diagVerdictKey([h('github-api', false), h('github-raw', false), h('libretro', false)]), 'scrape.diag.verdict.offline');
  assert.equal(diagVerdictKey([h('github-api', true), h('github-raw', false), h('libretro', false), h('screenscraper', true)]), 'scrape.diag.verdict.libretroBlocked');
  assert.equal(diagVerdictKey([h('github-api', true, { remaining: 0 }), h('github-raw', true), h('libretro', false)]), 'scrape.diag.verdict.ghQuota');
  assert.equal(diagVerdictKey([h('github-api', true, { remaining: 40 }), h('github-raw', true), h('libretro', true)]), '');
});

test('строка адреса', () => {
  assert.match(hostCheckLine({ id: 'libretro', host: 'x', ok: false, ms: 5, error: 'таймаут' }, tf), /hostFail.*error=таймаут/);
  assert.match(hostCheckLine({ id: 'github-api', host: 'x', ok: true, ms: 5, remaining: 0, reset: '15:04' }, tf), /ghQuota.*reset=15:04/);
  assert.match(hostCheckLine({ id: 'github-raw', host: 'x', ok: true, ms: 5 }, tf), /hostOk/);
});

test('разные причины сети, не больше трёх', () => {
  const r = distinctNetworkReasons([
    { reasonCode: 'network', reason: 'a' },
    { reasonCode: 'not-in-db', reason: 'b' },
    { reasonCode: 'network', reason: 'a' },
    { reasonCode: 'network', reason: 'c' },
    undefined,
    { reasonCode: 'network', reason: 'd' },
    { reasonCode: 'network', reason: 'e' },
  ]);
  assert.deepEqual(r, ['a', 'c', 'd']);
});

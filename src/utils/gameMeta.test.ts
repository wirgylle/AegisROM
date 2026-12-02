import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isUnknownGenre, knownGenre } from './gameMeta.ts';

test('заглушки старых версий — жанр неизвестен / old placeholders mean unknown genre', () => {
  assert.equal(isUnknownGenre(undefined), true);
  assert.equal(isUnknownGenre(''), true);
  assert.equal(isUnknownGenre('  '), true);
  assert.equal(isUnknownGenre('Action / Экшен'), true);
  assert.equal(isUnknownGenre("Экшен / Beat 'em up"), true);
  assert.equal(isUnknownGenre("Action / Beat 'em up"), true);
  assert.equal(knownGenre('Action / Экшен'), '');
});

test('настоящий жанр остаётся / a real genre is kept', () => {
  assert.equal(isUnknownGenre("Beat'em Up"), false);
  assert.equal(isUnknownGenre('Action'), false);
  assert.equal(isUnknownGenre('Fighting / Файтинг'), false);
  assert.equal(knownGenre(' Sports / Спорт '), 'Sports / Спорт');
});

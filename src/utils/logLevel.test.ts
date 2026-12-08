import test from 'node:test';
import assert from 'node:assert/strict';
import { countErrorLines, describeAppError, logLevelOf } from './logLevel.ts';

test('logLevelOf: ошибки RU/EN', () => {
  assert.equal(logLevelOf('[10:00:01] Ошибка при умном скрапинге: TypeError'), 'error');
  assert.equal(logLevelOf('[10:00:01] ❌ Tekken 3: не записано — image'), 'error');
  assert.equal(logLevelOf('[10:00:01] Scrape failed: HTTP 500'), 'error');
  assert.equal(logLevelOf('[10:00:01] Занято: идёт «Скан ромов».'), 'warn');
  assert.equal(logLevelOf('[10:00:01] ✔ Умный скрапер завершён!'), 'info');
  assert.equal(logLevelOf('Не найдено: 5. Имя — номер: 0; нет в базе: 5; ошибка сети: 0; консоль: 0.'), 'info');
  assert.equal(logLevelOf('Not found: 3. network error: 2; console not supported: 0.'), 'error');
});

test('countErrorLines', () => {
  assert.equal(countErrorLines(['ok', 'Ошибка сети', 'error: x', 'готово']), 2);
});

test('describeAppError', () => {
  assert.equal(describeAppError(new Error('boom')), 'boom');
  assert.equal(describeAppError('x'), 'x');
  assert.equal(describeAppError({ a: 1 }), '{"a":1}');
});

test('итог записи с нулём — не ошибка', () => {
  assert.equal(logLevelOf('Записано на диск: файлы у 4 ромов. Добавить нечего: 2. Найдено, но не записано: 0.'), 'info');
  assert.equal(logLevelOf('Written to disk: files for 4 ROMs. Found, but not written: 3.'), 'error');
});

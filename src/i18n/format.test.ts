import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillVars, localizeSizeUnits } from './format.ts';

const RU = '{count} {count:one=игра|few=игры|many=игр|other=игры}';
const EN = '{count} {count:one=game|other=games}';

test('формы слова по числу / plural word forms', () => {
  assert.equal(fillVars(RU, { count: 1 }, 'ru-RU'), '1 игра');
  assert.equal(fillVars(RU, { count: 3 }, 'ru-RU'), '3 игры');
  assert.equal(fillVars(RU, { count: 11 }, 'ru-RU'), '11 игр');
  assert.equal(fillVars(RU, { count: 21 }, 'ru-RU'), '21 игра');
  assert.equal(fillVars(EN, { count: 1 }, 'en-US'), '1 game');
  assert.equal(fillVars(EN, { count: 2 }, 'en-US'), '2 games');
});

test('разделитель разрядов только у счётчиков / digit grouping only for counters', () => {
  assert.equal(fillVars(EN, { count: 14177 }, 'en-US'), '14,177 games');
  assert.equal(fillVars(RU, { count: 14177 }, 'ru-RU').replace(/\s/g, ' '), '14 177 игр');
  assert.equal(fillVars('{year}', { year: 1994 }, 'en-US'), '1994');
  assert.equal(fillVars('{name}', { name: 'a$&b' }, 'en-US'), 'a$&b');
});

test('единицы размера / size units', () => {
  const t = (k: string) => ({ 'size.kb': 'KB', 'size.mb': 'MB', 'size.gb': 'GB' } as Record<string, string>)[k];
  assert.equal(localizeSizeUnits('851.0 КБ', t), '851.0 KB');
  assert.equal(localizeSizeUnits('22.78 МБ', t), '22.78 MB');
  assert.equal(localizeSizeUnits('1.2 ГБ', t), '1.2 GB');
});

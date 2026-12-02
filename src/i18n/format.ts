// Подстановка переменных в строки перевода: формат чисел по языку и формы слова по числу.
// Variable substitution in translation strings: locale number format and plural word forms.
//
// {count}                      — число; для счётчиков (count, total, games, dats) с разделителем
//                                разрядов по языку: 14 177 / 14,177 (QA B14).
// {count:one=игра|few=игры|many=игр|other=игры}
//                              — слово в форме по числу count (Intl.PluralRules): «1 игра»,
//                                «2 игры», «5 игр» (QA B13). Неуказанная форма берётся из other.
//
// {count}  — a number; counters (count, total, games, dats) get the locale digit grouping.
// {count:one=game|other=games} — the word in the plural form for count (Intl.PluralRules).

/** Переменные-счётчики: их числа форматируем. Год и номера не трогаем. / Counter vars get number formatting; years and ids do not. */
const COUNT_VARS = new Set(['count', 'total', 'games', 'dats']);

const numberFormats = new Map<string, Intl.NumberFormat>();
const pluralRules = new Map<string, Intl.PluralRules>();

export function formatCount(n: number, locale: string): string {
  let f = numberFormats.get(locale);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale);
    } catch {
      f = new Intl.NumberFormat('en-US');
    }
    numberFormats.set(locale, f);
  }
  return f.format(n);
}

export function pluralCategory(n: number, locale: string): string {
  let r = pluralRules.get(locale);
  if (!r) {
    try {
      r = new Intl.PluralRules(locale);
    } catch {
      r = new Intl.PluralRules('en-US');
    }
    pluralRules.set(locale, r);
  }
  return r.select(n);
}

export function fillVars(
  template: string,
  vars: Record<string, string | number> | undefined,
  locale: string
): string {
  if (!vars) return template;
  // 1. Формы слова. / 1. Word forms.
  let txt = template.replace(/\{(\w+):((?:\w+=[^|{}]*\|?)+)\}/g, (whole, name: string, body: string) => {
    if (!(name in vars)) return whole;
    const n = Number(vars[name]);
    if (!Number.isFinite(n)) return whole;
    const forms: Record<string, string> = {};
    for (const part of body.split('|')) {
      const eq = part.indexOf('=');
      if (eq > 0) forms[part.slice(0, eq)] = part.slice(eq + 1);
    }
    return forms[pluralCategory(n, locale)] ?? forms.other ?? whole;
  });
  // 2. Значения. / 2. Values.
  for (const [k, v] of Object.entries(vars)) {
    const text = typeof v === 'number' && COUNT_VARS.has(k) ? formatCount(v, locale) : String(v);
    txt = txt.split(`{${k}}`).join(text);
  }
  return txt;
}

/**
 * Размер, сохранённый строкой в старой базе («851.0 КБ»), с единицами текущего языка (QA B11).
 * A size saved as text in an older database ("851.0 КБ") with the current language's units.
 */
export function localizeSizeUnits(text: string | undefined, t: (k: string) => string): string {
  if (!text) return '';
  return text.replace(/(\d)\s*(КБ|МБ|ГБ|KB|MB|GB|Ko|Mo|Go)(?![\p{L}])/gu, (_w, d: string, u: string) => {
    const k = /^[КK]/.test(u) ? 'size.kb' : /^[МM]/.test(u) ? 'size.mb' : 'size.gb';
    return `${d} ${t(k)}`;
  });
}

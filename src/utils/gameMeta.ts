// Жанр и возраст, когда данных о них нет (QA B6).
// Раньше пустой жанр подменялся на «Action / Экшен» (догадка по названию) или «Экшен / Beat 'em up»
// (загрузка базы из файла), а возраст на «10+». Из-за этого 92 % игр попадали в «Экшен», 96 % в «10+»,
// и подборки по жанру и возрасту ничего не отбирали. Теперь такие игры считаются «неизвестно».
// Genre and age when there is no data (QA B6).
// An empty genre used to become "Action / Экшен" (title guess) or "Action / Beat 'em up" (database
// file load), and the age "10+". 92 % of games landed in Action and 96 % in 10+, so genre and age
// picks selected nothing. Such games are now "unknown".

/** Значения-заглушки, которые старые версии писали вместо пустого жанра. / Placeholders older versions wrote instead of an empty genre. */
const LEGACY_DEFAULT_GENRES = new Set(
  [
    'Action / Экшен',
    // t('genre.action') во всех языках / in every language
    "Action / Beat 'em up",
    'Action / Beat ’em up',
    'Экшен / Beat \'em up',
    'Acción / Yo contra el barrio',
    'Azione / Picchiaduro a scorrimento',
    'アクション / ベルトスクロール',
    'Akcija / Beat ’em up',
    '动作 / 清版格斗',
  ].map((s) => s.toLowerCase())
);

/** Жанр неизвестен: пусто или заглушка старых версий. / Genre unknown: empty or an old placeholder. */
export function isUnknownGenre(raw: string | undefined | null): boolean {
  const g = (raw || '').trim().toLowerCase();
  return !g || g === 'unknown' || LEGACY_DEFAULT_GENRES.has(g);
}

/** Жанр без заглушек: '' если неизвестен. / Genre without placeholders: '' when unknown. */
export function knownGenre(raw: string | undefined | null): string {
  return isUnknownGenre(raw) ? '' : (raw || '').trim();
}

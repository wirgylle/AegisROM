// Разбор буфера (Комбайн): итоги, полный список и выбор при совпадении с библиотекой.
// Buffer sorting (Combine): totals, the full list and the choice when a ROM is already in the library.
// EN и RU; остальные языки показывают английский. / EN and RU; other languages fall back to English.

type Dict = Record<string, string>;

const EN: Dict = {
  'buf.kind.sort': 'Rename and sort',
  'buf.kind.junk_delete': 'Delete (junk/clone)',
  'buf.kind.junk_move': 'To _BadDumps_Junk',
  'buf.kind.quarantine': 'To _Duplicates_1G1R',
  'buf.kind.copy_rename': 'Rename as a copy',
  'buf.kind.keep_old': 'Keep the old one',
  'buf.kind.replace': 'Replace the old one',
  'buf.kind.keep_both': 'Keep both',
  'buf.existingLabel': 'If the game is already in the library:',
  'buf.policy.keep_old': 'Keep the old one, skip the new one',
  'buf.policy.replace': 'Replace the old one with the new one',
  'buf.policy.keep_both': 'Keep both (new one as "Name (2)")',
  'buf.existingHint':
    'Replace: the new file is written first, the old one is deleted only after that. Skipped files stay in the buffer.',
  'buf.inLibrary': 'In library: {path}',
  'buf.filterAll': 'All ({count})',
  'buf.filterConflicts': 'Already in library ({count})',
  'buf.search': 'Search by name…',
  'buf.nothingFound': 'Nothing matches the search.',
  'buf.confirmReplace':
    'Games to replace in the library: {count}. The new file is written first, then the old file is deleted. Continue?',
  'buf.confirmYes': 'Replace and start',
  'buf.confirmNo': 'Cancel',
  'buf.log.keptOld': '↩ Already in the library, kept the old one: {file} (library: {old})',
  'buf.log.replaced': '♻ Replaced in the library: {old} → {dst}',
  'buf.log.replaceOldMissing': '⚠ New file written ({dst}), but the old one was not found to delete: {old}',
  'buf.log.replaceOldFailed': '⚠ New file written ({dst}), but the old one could not be deleted: {old} ({err})',
  'buf.log.keptBoth': '➕ Already in the library, put next to it: {dst}',
  'buf.doneExtra': 'Kept old: {kept}, replaced: {replaced}, kept both: {both}.',
};

const RU: Dict = {
  'buf.kind.sort': 'Переименовать и разложить',
  'buf.kind.junk_delete': 'Удалить (мусор/клон)',
  'buf.kind.junk_move': 'В _BadDumps_Junk',
  'buf.kind.quarantine': 'В карантин _Duplicates_1G1R',
  'buf.kind.copy_rename': 'Переименовать как копию',
  'buf.kind.keep_old': 'Оставить старый',
  'buf.kind.replace': 'Заменить старый',
  'buf.kind.keep_both': 'Оставить оба',
  'buf.existingLabel': 'Если игра уже есть в библиотеке:',
  'buf.policy.keep_old': 'Оставить старый, новый пропустить',
  'buf.policy.replace': 'Заменить старый новым',
  'buf.policy.keep_both': 'Оставить оба (новый как «Имя (2)»)',
  'buf.existingHint':
    'Замена: сначала пишется новый файл, старый удаляется только после этого. Пропущенные файлы остаются в буфере.',
  'buf.inLibrary': 'В библиотеке: {path}',
  'buf.filterAll': 'Все ({count})',
  'buf.filterConflicts': 'Уже есть в библиотеке ({count})',
  'buf.search': 'Поиск по имени…',
  'buf.nothingFound': 'По поиску ничего нет.',
  'buf.confirmReplace':
    'Будет заменено игр в библиотеке: {count}. Сначала пишется новый файл, потом удаляется старый. Продолжить?',
  'buf.confirmYes': 'Заменить и запустить',
  'buf.confirmNo': 'Отмена',
  'buf.log.keptOld': '↩ Уже есть в библиотеке, оставлен старый: {file} (в библиотеке: {old})',
  'buf.log.replaced': '♻ Заменён в библиотеке: {old} → {dst}',
  'buf.log.replaceOldMissing': '⚠ Новый файл записан ({dst}), но старый для удаления не найден: {old}',
  'buf.log.replaceOldFailed': '⚠ Новый файл записан ({dst}), но старый удалить не удалось: {old} ({err})',
  'buf.log.keptBoth': '➕ Уже есть в библиотеке, положен рядом: {dst}',
  'buf.doneExtra': 'Оставлено старых: {kept}, заменено: {replaced}, оставлено оба: {both}.',
};

export const BUFFER_STRINGS: Record<string, Dict> = { en: EN, ru: RU };

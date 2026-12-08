// Тексты про занятость и параллельные задачи (src/utils/taskConflicts.ts). Остальные языки берут английский.
// Busy and parallel-task strings (src/utils/taskConflicts.ts). Other languages fall back to English.

type Dict = Record<string, string>;

const EN: Dict = {
  'task.busy': 'Busy: {task} is running. Wait for it to finish or press Stop.',
  'task.name.scan': 'ROM scan',
  'task.name.organize': 'ROM file operation',
  'task.name.rename': 'renaming',
  'task.name.applyXml': 'applying XML mappings',
  'task.name.scrape': 'media scraper',
  'task.name.cleanMedia': 'media cleanup',
  'task.name.checkRoms': 'ROM check',
  'task.name.sdRepair': 'SD card repair',
  'task.name.buffer': 'buffer sorting',
  'task.name.libraryPick': 'library folder choice',
  'task.name.bufferPick': 'buffer folder choice',
  'bios.scan.unreadable': 'BIOS check: {count} files could not be read (first: {file}).',
  'journal.filter.all': 'All ({count})',
  'journal.filter.errors': 'Errors ({count})',
  'journal.noErrors': 'No errors in this session.',
  'journal.err.app': '❌ App error: {msg}',
  'scrape.write.failedRom': '❌ {title}: not written — {slots}',
  'scrape.write.failedMore': '❌ …and {count} more ROMs with write errors (see the summary below).',
  'scrape.write.why.link-broken': 'broken link',
  'scrape.write.why.rejected': 'file rejected (stub or wrong type)',
  'scrape.write.why.io-error': 'download or write error',
};

const RU: Dict = {
  'task.busy': 'Занято: идёт «{task}». Дождитесь окончания или нажмите «Стоп».',
  'task.name.scan': 'Скан ромов',
  'task.name.organize': 'Операция с файлами ромов',
  'task.name.rename': 'Переименование',
  'task.name.applyXml': 'Применение XML-сопоставлений',
  'task.name.scrape': 'Скраппер медиа',
  'task.name.cleanMedia': 'Очистка медиа',
  'task.name.checkRoms': 'Проверка ромов',
  'task.name.sdRepair': 'Починка флешки',
  'task.name.buffer': 'Разбор буфера',
  'task.name.libraryPick': 'Выбор папки библиотеки',
  'task.name.bufferPick': 'Выбор папки буфера',
  'bios.scan.unreadable': 'Проверка BIOS: не удалось прочитать файлов: {count} (первый: {file}).',
  'journal.filter.all': 'Все ({count})',
  'journal.filter.errors': 'Ошибки ({count})',
  'journal.noErrors': 'Ошибок в этом сеансе нет.',
  'journal.err.app': '❌ Ошибка приложения: {msg}',
  'scrape.write.failedRom': '❌ {title}: не записано — {slots}',
  'scrape.write.failedMore': '❌ …и ещё ромов с ошибками записи: {count} (итог ниже).',
  'scrape.write.why.link-broken': 'битая ссылка',
  'scrape.write.why.rejected': 'файл отклонён (заглушка или не тот тип)',
  'scrape.write.why.io-error': 'ошибка скачивания или записи',
};

export const TASK_STRINGS: Record<'en' | 'ru', Dict> = { en: EN, ru: RU };

// Тексты раздела «Инструменты» в виде карточек (ToolsHub.tsx). Лежат отдельно, как sdRepairStrings.ts,
// чтобы не конфликтовать с параллельными ветками. Остальные языки берут английский текст.
// Strings of the card-based Tools section (ToolsHub.tsx). Kept apart like sdRepairStrings.ts;
// other languages fall back to English.

type Dict = Record<string, string>;

// [id, title, subtitle, description]
type ToolText = [string, string, string, string];

const EN_TOOLS: ToolText[] = [
  ['scan', 'Folder & scan', 'Scan, import, export', 'Pick the library folder, run a full scan, add one more folder without clearing the library, and import or export the DB/XML database.'],
  ['gameData', 'Game data', 'CSV or XML table', 'Export titles, genres, years and descriptions to a table, fix them in Excel and load them back. Every change is shown before it is applied.'],
  ['scraper', 'Covers & videos', 'Smart scraper', 'Checks covers and videos: keeps real files, downloads again empty cover placeholders (~1.5 KB) and missing media. Sources: Skraper/ES-DE folder, Libretro, ScreenScraper.'],
  ['mediaFolders', 'Media in folders', 'Find and tidy', 'Finds covers, videos and manuals next to the ROMs and in Skraper media/ folders without rescanning. "Tidy" keeps one folder per kind like Skraper and returns files merged earlier to their kind folders, in the background.'],
  ['extrasSort', 'Sort and tidy files', 'From a folder or in the library', 'Two modes. "From another folder": analyses any folder (old library, Skraper, ES-DE), every file by kind, tied to library ROMs, copies or moves the chosen kinds into the library layout after a preview. "Library order": files merged earlier go back to kind folders, media duplicates go to the Recycle Bin.'],
  ['screenscraper', 'ScreenScraper', 'Fallback media source', 'Your screenscraper.fr login. The scraper asks it when a game is missing in Libretro; it searches by CRC, file name and size.'],
  ['romCheck', 'ROM check', 'Integrity and BIOS', 'Checks that files are in place and not truncated, .cue/.m3u point to existing files, archives open, CHDs are whole and the BIOS is present.'],
  ['dat', 'DAT files', 'No-Intro and Redump', 'Reference lists for exact titles by file hash. Download DATs for your consoles or add your own.'],
  ['onlineRename', 'Online rename', 'Official titles', 'Looks up official titles online and renames files with the Naming rules.'],
  ['xmlRename', 'Rename via XML', 'Your own title list', 'Renames files with titles from your XML and the Naming rules. You can download an XML template in the window.'],
  ['nameBuilder', 'Naming rules', 'File name template', 'Sets what a file name is made of: title, year, region, bitness, console. Renaming and sorting into folders use it.'],
  ['g1r', '1G1R duplicates', 'One game, one ROM', 'Keeps one best copy of each game by region priority; the rest count as duplicates. Shows the list first, nothing is removed until you confirm.'],
  ['multiDisc', 'Multi-disc games', 'Subfolders and .M3U', 'Puts multi-disc games into their own subfolders and creates .M3U playlists.'],
  ['sortRules', 'Sort into folders', 'Catalog and region priority', 'Sorts the library into console folders: catalog mode, region priority, renaming and scraping after sorting. Shows what will change first.'],
  ['cleanup', 'Clean up leftovers', 'Empty folders and media', 'Removes empty folders and media files that no longer belong to any game. Shows the list first.'],
  ['patcher', 'Patcher', 'IPS, UPS, BPS, xdelta', 'Applies an IPS, UPS, BPS or xdelta patch to a clean ROM and tags it. The result goes to hackroms/, the patch to patch/.'],
  ['sdCard', 'Card & scan', 'Pick, scan, compare', 'Pick a flash drive or a console folder, scan it and compare it with the library.'],
  ['sdRepair', 'Card repair', 'Firmware system folders', 'Checks the system folders the firmware needs (BIOS, themes, tools, saves…) and the console folders. Shows a plan first; nothing is deleted.'],
  ['buffer', 'Sort the buffer', 'New ROMs into folders', 'Takes new, unsorted ROMs from a buffer folder, renames them, keeps 1G1R and puts them into the target folder. Preview first.'],
  ['mass', 'Batch actions', 'Delete, move, split', 'Delete, move or split a whole group of ROMs (by console, region, year…) together with their media.'],
];

const RU_TOOLS: ToolText[] = [
  ['scan', 'Папка и сканирование', 'Скан, импорт, экспорт', 'Выбор папки библиотеки, полное сканирование, добавление ещё одной папки без обнуления, импорт и экспорт базы DB/XML.'],
  ['gameData', 'Данные игр', 'Таблица CSV или XML', 'Выгрузите названия, жанры, годы и описания в таблицу, поправьте в Excel и загрузите обратно. Перед применением видно каждое изменение.'],
  ['scraper', 'Обложки и видео', 'Умный скраппер', 'Проверяет обложки и видео: настоящие оставляет, пустые заглушки обложек (~1.5 КБ) и отсутствующие медиа качает заново. Источники: папка Skraper/ES-DE, Libretro, ScreenScraper.'],
  ['mediaFolders', 'Медиа в папках', 'Найти и упорядочить', 'Находит обложки, видео и мануалы рядом с ромами и в папках media/ Skraper без пересканирования. «Упорядочить» в фоне держит папку на каждый вид, как у Skraper, и возвращает слитые раньше файлы в папки видов.'],
  ['extrasSort', 'Разбор и порядок файлов', 'Из папки или в базе', 'Два режима. «Из другой папки»: разбирает любую папку (старая база, Skraper, ES-DE), каждый файл по видам, привязка к ромам библиотеки, копирует или переносит выбранные виды в схему библиотеки после предпросмотра. «Порядок в базе»: слитые раньше файлы возвращаются в папки видов, дубли медиа — в корзину.'],
  ['screenscraper', 'ScreenScraper', 'Запасной источник медиа', 'Логин к screenscraper.fr. Скраппер обращается к нему, когда игры нет в Libretro; ищет по CRC, имени файла и размеру.'],
  ['romCheck', 'Проверка ромов', 'Целостность и BIOS', 'Проверяет, что файлы на месте и не обрезаны, .cue/.m3u ссылаются на существующие файлы, архивы открываются, CHD целые, а BIOS на месте.'],
  ['dat', 'DAT-файлы', 'No-Intro и Redump', 'Справочники для точных названий по хешу файла. Скачайте DAT для своих консолей или добавьте свои.'],
  ['onlineRename', 'Онлайн-переименование', 'Официальные названия', 'Ищет официальные названия онлайн и переименовывает файлы по Правилам имён.'],
  ['xmlRename', 'Переименование по XML', 'Свой список названий', 'Переименовывает файлы по названиям из вашего XML и Правилам имён. Шаблон XML можно скачать в окне.'],
  ['nameBuilder', 'Правила имён', 'Шаблон имени файла', 'Задаёт, из чего собирается имя файла: название, год, регион, битность, консоль. Его используют переименование и раскладка по папкам.'],
  ['g1r', '1G1R: дубли', 'Одна игра, один ром', 'Оставляет одну лучшую копию каждой игры по приоритету регионов, остальные считаются дублями. Сначала показывает список, без подтверждения ничего не убирает.'],
  ['multiDisc', 'Многодисковые игры', 'Подпапки и .M3U', 'Раскладывает многодисковые игры по своим подпапкам и создаёт плейлисты .M3U.'],
  ['sortRules', 'Раскладка по папкам', 'Каталог и приоритет регионов', 'Раскладывает библиотеку по папкам консолей: режим каталога, приоритет регионов, переименование и скраппер после раскладки. Сначала показывает, что изменится.'],
  ['cleanup', 'Чистка лишнего', 'Пустые папки и медиа', 'Удаляет пустые папки и медиафайлы, которые больше не относятся ни к одной игре. Сначала показывает список.'],
  ['patcher', 'Патчер', 'IPS, UPS, BPS, xdelta', 'Накладывает патч IPS, UPS, BPS или xdelta на чистый ром и ставит тег. Результат кладётся в hackroms/, патч в patch/.'],
  ['sdCard', 'Флешка и скан', 'Выбор, скан, сверка', 'Выберите флешку или папку консоли, отсканируйте её и сравните с библиотекой.'],
  ['sdRepair', 'Починка флешки', 'Системные папки прошивки', 'Проверяет системные папки, которые нужны прошивке (BIOS, темы, тулзы, сохранения…), и папки консолей. Сначала показывает план, ничего не удаляет.'],
  ['buffer', 'Разбор буфера', 'Новые ромы по папкам', 'Берёт новые неразобранные ромы из папки-буфера, переименовывает, отбирает 1G1R и кладёт в папку назначения. Сначала предпросмотр.'],
  ['mass', 'Пакетные действия', 'Удалить, перенести, разделить', 'Удаляет, переносит или делит целую группу ромов (по консоли, региону, году…) вместе с медиа.'],
];

function expand(rows: ToolText[]): Dict {
  const out: Dict = {};
  for (const [id, title, sub, desc] of rows) {
    out[`hub.tool.${id}.title`] = title;
    out[`hub.tool.${id}.sub`] = sub;
    out[`hub.tool.${id}.desc`] = desc;
    // Правая колонка показывает описание по data-tool. / The right column reads the description by data-tool.
    out[`ctx.tool.hub.${id}`] = desc;
  }
  return out;
}

const EN: Dict = {
  ...expand(EN_TOOLS),
  'hub.mode.library.desc': 'Your main collection: scan, media, titles, order',
  'hub.mode.sd.desc': 'A flash drive or console folder: scan, compare, repair',
  'hub.mode.combine.desc': 'New ROMs from a buffer folder, format converter, batch actions, hacks and patches',
  'hub.tools': '{n} tools',
  'hub.group.base': 'Database',
  'hub.group.base.desc': 'Where the collection lives and what is in it',
  'hub.group.media': 'Media',
  'hub.group.media.desc': 'Covers, videos, manuals',
  'hub.group.names': 'Checks & titles',
  'hub.group.names.desc': 'Whole files and correct names',
  'hub.group.order': 'Order & cleanup',
  'hub.group.order.desc': 'Duplicates, multi-disc games, folders',
  'hub.group.hacks': 'Hacks & patches',
  'hub.group.hacks.desc': 'Patched ROMs and translations',
  'hub.group.card': 'Flash drive',
  'hub.group.card.desc': 'Pick, scan, compare with the library, repair',
  'hub.group.service': 'Maintenance',
  'hub.group.service.desc': 'The same tools as for the library, on the card',
  'hub.group.sdMedia': 'Card media',
  'hub.group.sdMedia.desc': 'Covers and videos on the flash drive',
  'hub.group.sdNames': 'Card titles',
  'hub.group.sdNames.desc': 'Correct ROM names on the flash drive',
  'hub.group.sdOrder': 'Card cleanup',
  'hub.group.sdOrder.desc': 'Duplicates and leftovers on the flash drive',
  'hub.group.combine': 'File work',
  'hub.group.combine.desc': 'New ROMs into the library, format conversion and work with many ROMs at once',
  'hub.group.buffer': 'Buffer',
  'hub.group.buffer.desc': 'New ROMs from a buffer folder into the library',
  'hub.group.mass': 'Batch actions',
  'hub.group.mass.desc': 'Delete, move or split a group of ROMs',
  'hub.badge.buffer': 'BUFFER',
  'hub.badge.mass': 'BATCH',
  'hub.badge.base': 'BASE',
  'hub.badge.media': 'MEDIA',
  'hub.badge.names': 'NAMES',
  'hub.badge.order': 'ORDER',
  'hub.badge.hacks': 'PATCH',
  'hub.badge.card': 'CARD',
  'hub.badge.service': 'CARD',
  'hub.badge.combine': 'FILES',
  'hub.open': 'Click to open these tools',
  'hub.close': 'Close',
  'hub.back': 'Tools',
  'hub.crumbs': 'Where you are',
  'buf.step.folders': 'Folders and mode',
  'buf.step.names': 'Naming rules',
  'buf.step.run': 'Preview and run',
  'buf.next': 'Next',
  'buf.prev': 'Back',
  'buf.stepOf': 'Step {n} of 3',
  'hub.undo': 'Undo last operation',
};

const RU: Dict = {
  ...expand(RU_TOOLS),
  'hub.mode.library.desc': 'Основная коллекция: скан, медиа, названия, порядок',
  'hub.mode.sd.desc': 'Флешка или папка консоли: скан, сверка, починка',
  'hub.mode.combine.desc': 'Новые ромы из папки-буфера, конвертер форматов, пакетные действия, хаки и патчи',
  'hub.tools': 'инструментов: {n}',
  'hub.group.base': 'База',
  'hub.group.base.desc': 'Где лежит коллекция и что в ней',
  'hub.group.media': 'Медиа',
  'hub.group.media.desc': 'Обложки, видео, мануалы',
  'hub.group.names': 'Проверка и названия',
  'hub.group.names.desc': 'Целые файлы и правильные имена',
  'hub.group.order': 'Порядок и чистка',
  'hub.group.order.desc': 'Дубли, многодисковые игры, папки',
  'hub.group.hacks': 'Хаки и патчи',
  'hub.group.hacks.desc': 'Пропатченные ромы и переводы',
  'hub.group.card': 'Флешка',
  'hub.group.card.desc': 'Выбор, скан, сверка с библиотекой, починка',
  'hub.group.service': 'Обслуживание',
  'hub.group.service.desc': 'Те же инструменты, что для библиотеки, но на флешке',
  'hub.group.sdMedia': 'Медиа на флешке',
  'hub.group.sdMedia.desc': 'Обложки и видео на флешке',
  'hub.group.sdNames': 'Названия на флешке',
  'hub.group.sdNames.desc': 'Правильные имена ромов на флешке',
  'hub.group.sdOrder': 'Чистка флешки',
  'hub.group.sdOrder.desc': 'Дубли и лишние файлы на флешке',
  'hub.group.combine': 'Работа с файлами',
  'hub.group.combine.desc': 'Новые ромы в библиотеку, смена формата и работа сразу с большим числом ромов',
  'hub.group.buffer': 'Буфер',
  'hub.group.buffer.desc': 'Новые ромы из папки-буфера в библиотеку',
  'hub.group.mass': 'Пакетные действия',
  'hub.group.mass.desc': 'Удалить, перенести или разделить группу ромов',
  'hub.badge.buffer': 'БУФЕР',
  'hub.badge.mass': 'ПАКЕТ',
  'hub.badge.base': 'БАЗА',
  'hub.badge.media': 'МЕДИА',
  'hub.badge.names': 'ИМЕНА',
  'hub.badge.order': 'ПОРЯДОК',
  'hub.badge.hacks': 'ПАТЧИ',
  'hub.badge.card': 'ФЛЕШКА',
  'hub.badge.service': 'ФЛЕШКА',
  'hub.badge.combine': 'ФАЙЛЫ',
  'hub.open': 'Нажмите, чтобы открыть эти инструменты',
  'hub.close': 'Закрыть',
  'hub.back': 'Инструменты',
  'hub.crumbs': 'Где вы',
  'buf.step.folders': 'Папки и режим',
  'buf.step.names': 'Правила имён',
  'buf.step.run': 'Предпросмотр и запуск',
  'buf.next': 'Далее',
  'buf.prev': 'Назад',
  'buf.stepOf': 'Шаг {n} из 3',
  'hub.undo': 'Отменить последнюю операцию',
};

// Правая колонка: описание группы по data-tool="hubg.<id>". / Right column: group text by data-tool="hubg.<id>".
for (const d of [EN, RU]) {
  for (const k of Object.keys(d)) {
    const m = /^hub\.group\.([A-Za-z]+)\.desc$/.exec(k);
    if (m) d[`ctx.tool.hubg.${m[1]}`] = d[k];
  }
}

export const TOOLS_HUB_STRINGS: Record<string, Dict> = { en: EN, ru: RU };

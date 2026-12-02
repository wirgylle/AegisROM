// Тексты режима хранения «Единая папка» (настройки и мастер). EN и RU; остальные языки — английский.
// Strings for the "Single folder" storage mode (settings and wizard). EN and RU; other languages use English.

type Dict = Record<string, string>;

const EN: Dict = {
  'settings.tab.storage': 'Storage',
  'storage.mode': 'How files are stored',
  'storage.mode.separate': 'Separate folders',
  'storage.mode.separateDesc':
    'As before: you pick the library file folder, the ROM folder, BIOS and the rest one by one. Media sits next to the ROMs.',
  'storage.mode.unified': 'Single folder',
  'storage.mode.unifiedDesc':
    'One root folder that AegisROM lays out itself: roms, media, bios, emuls, base, data, export, themes.',
  'storage.root': 'Root folder',
  'storage.root.pick': 'Choose root folder',
  'storage.root.change': 'Change',
  'storage.root.none': 'Not chosen yet',
  'storage.root.selected': 'Folder: {name}',
  'storage.create': 'Create structure',
  'storage.created': 'Structure is ready. New folders: {list}.',
  'storage.createdNone': 'Structure is ready. All folders were already there.',
  'storage.error': 'Could not create the structure: {err}',
  'storage.naming': 'Console folder names inside roms',
  'storage.naming.hint': 'media repeats the same tree, for example roms/snes → media/snes.',
  'storage.dirs.title': 'What goes where',
  'storage.dir.roms': 'ROMs. Scanning reads only this folder.',
  'storage.dir.media': 'Box art, screenshots, logos and videos, in the same folders as in roms.',
  'storage.dir.bios': 'BIOS files. Not scanned as games.',
  'storage.dir.emuls': 'Emulators.',
  'storage.dir.base': 'Library file aegisrom_db.json.',
  'storage.dir.data': 'Hash files (No-Intro / Redump DAT). Loaded from here on start.',
  'storage.dir.export': 'Default folder for build exports.',
  'storage.dir.themes': 'Downloaded console themes, so they are copied instead of downloaded again.',
  'storage.migrate.hint':
    'Existing folders are not moved. Moving an old library into this structure is a separate step (see docs/storage-layout.md).',
  'storage.needRoot': 'Choose the root folder and create the structure to use this mode.',
  'storage.recommended': 'Recommended',
  'storage.safeNote': 'Nothing is deleted or moved: AegisROM only creates empty folders and the aegisrom-layout.json marker.',
  'storage.useOwn': 'Use my existing ROM folder',
  'storage.useOwnDesc': 'ROMs stay where they are: switches to "Separate folders", and on the next steps you point to your folder.',
  'storage.activatedLog': '📁 Single folder: {name}. ROMs: {name}/roms, media: {name}/media.',
  'storage.offLog': '📁 Storage mode: separate folders.',
  'storage.redirectLog': '📁 {name} is a single-folder root: using {name}/roms for ROMs.',
  'storage.datSyncLog': '📁 data: loaded {count} hash file(s).',

  'setup.mode.title': 'How to store files',
  'setup.mode.desc': 'You can change this later in Settings → Storage.',
  'setup.root.title': 'Root folder',
  'setup.root.desc':
    'AegisROM creates roms, media, bios, emuls, base, data, export and themes inside it. Existing files stay where they are.',
  'setup.summary.mode': 'Storage',
  'setup.summary.root': 'Root folder',
  'setup.summary.naming': 'Console folders',
};

const RU: Dict = {
  'settings.tab.storage': 'Хранение',
  'storage.mode': 'Как хранить файлы',
  'storage.mode.separate': 'Отдельные папки',
  'storage.mode.separateDesc':
    'Как раньше: папку файла библиотеки, ромов, BIOS и остальное выбираешь по отдельности. Медиа лежит рядом с ромами.',
  'storage.mode.unified': 'Единая папка',
  'storage.mode.unifiedDesc':
    'Одна корневая папка, которую AegisROM раскладывает сам: roms, media, bios, emuls, base, data, export, themes.',
  'storage.root': 'Корневая папка',
  'storage.root.pick': 'Выбрать корневую папку',
  'storage.root.change': 'Изменить',
  'storage.root.none': 'Пока не выбрана',
  'storage.root.selected': 'Папка: {name}',
  'storage.create': 'Создать структуру',
  'storage.created': 'Структура готова. Новые папки: {list}.',
  'storage.createdNone': 'Структура готова. Все папки уже были.',
  'storage.error': 'Не удалось создать структуру: {err}',
  'storage.naming': 'Имена папок консолей внутри roms',
  'storage.naming.hint': 'media повторяет то же дерево, например roms/snes → media/snes.',
  'storage.dirs.title': 'Что где лежит',
  'storage.dir.roms': 'Ромы. Скан читает только эту папку.',
  'storage.dir.media': 'Обложки, скриншоты, логотипы и видео, в тех же папках, что и в roms.',
  'storage.dir.bios': 'Файлы BIOS. Как игры не сканируются.',
  'storage.dir.emuls': 'Эмуляторы.',
  'storage.dir.base': 'Файл библиотеки aegisrom_db.json.',
  'storage.dir.data': 'Файлы хешей (DAT No-Intro / Redump). Подхватываются при запуске.',
  'storage.dir.export': 'Папка по умолчанию для выгрузки сборок.',
  'storage.dir.themes': 'Скачанные темы для консолей: потом копируются, а не качаются заново.',
  'storage.migrate.hint':
    'Существующие папки не переносятся. Перенос старой библиотеки в эту структуру — отдельный шаг (docs/storage-layout.md).',
  'storage.needRoot': 'Чтобы включить режим, выбери корневую папку и создай структуру.',
  'storage.recommended': 'Рекомендуется',
  'storage.safeNote': 'Ничего не удаляется и не перемещается: AegisROM только создаёт пустые папки и файл-метку aegisrom-layout.json.',
  'storage.useOwn': 'Использовать мою папку с ромами',
  'storage.useOwnDesc': 'Ромы остаются на месте: включится режим «Отдельные папки», и дальше укажешь свою папку.',
  'storage.activatedLog': '📁 Единая папка: {name}. Ромы: {name}/roms, медиа: {name}/media.',
  'storage.offLog': '📁 Режим хранения: отдельные папки.',
  'storage.redirectLog': '📁 {name} — корень единой папки: ромы берутся из {name}/roms.',
  'storage.datSyncLog': '📁 data: загружено файлов хешей: {count}.',

  'setup.mode.title': 'Как хранить файлы',
  'setup.mode.desc': 'Потом можно поменять в «Настройки → Хранение».',
  'setup.root.title': 'Корневая папка',
  'setup.root.desc':
    'AegisROM создаст в ней roms, media, bios, emuls, base, data, export и themes. То, что там уже лежит, останется на месте.',
  'setup.summary.mode': 'Хранение',
  'setup.summary.root': 'Корневая папка',
  'setup.summary.naming': 'Папки консолей',
};

export const STORAGE_STRINGS: Record<string, Dict> = { en: EN, ru: RU };

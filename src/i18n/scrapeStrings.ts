// Тексты скраппера медиа (источники, выбор типов, ScreenScraper по логину). Отдельно, как
// saveStrings.ts, чтобы не конфликтовать с параллельными ветками. Остальные языки берут английский.
// Media scraper strings (sources, type choice, ScreenScraper login). Kept apart like saveStrings.ts;
// other languages fall back to English.

type Dict = Record<string, string>;

const EN: Dict = {
  'scrape.opts.title': 'Download media',
  'scrape.opts.types': 'What to download',
  'scrape.opts.slot.image': 'Box art',
  'scrape.opts.slotHint.image': 'Game box cover → images/<rom>-image.png',
  'scrape.opts.slot.thumb': 'Screenshot',
  'scrape.opts.slotHint.thumb': 'In-game screen → images/<rom>-thumb.png',
  'scrape.opts.slot.marquee': 'Logo / banner',
  'scrape.opts.slotHint.marquee': 'Game logo (title screen if there is no logo) → marquees/',
  'scrape.opts.slot.video': 'Video',
  'scrape.opts.slotHint.video': 'Short gameplay clip → videos/ (archive.org, ScreenScraper)',
  'scrape.opts.retry': 'Search again for ROMs that had no media last time',
  'scrape.opts.retryHint':
    'Off: such ROMs are skipped, the run is faster. They are searched anyway after a network error or once ScreenScraper is connected.',
  'scrape.opts.start': 'Start',
  'scrape.opts.cancel': 'Cancel',
  'scrape.skippedKnownMisses': 'Skipped {count} ROMs: no media was found for them last time (tick “Search again” to retry).',
  'tools.ss.desc':
    'The scraper uses it when a game is not in Libretro. ScreenScraper matches by CRC, file name and size, so it finds ROMs with bad names too. Your login and password are stored only on this computer.',
  'tools.ss.loginOnly': 'Your screenscraper.fr login and password are enough (free registration on screenscraper.fr).',
  'tools.ss.needDevKey':
    'This build has no ScreenScraper developer key built in, so enter devid and devpassword as well (issued on the ScreenScraper forum). Official AegisROM builds include it.',
  'tools.ss.advanced': 'Advanced: my own developer key',
  'scrape.src.title': 'Where to get media (top to bottom)',
  'scrape.src.local.name': 'Ready-made media from another program',
  'scrape.src.local.hint':
    'A folder where Skraper (skraper.net), ES-DE, Batocera, RetroBat or another scraper already saved gamelist.xml and images/videos. Nothing is downloaded and no limits apply: files are copied next to your ROMs.',
  'scrape.src.local.none': 'Folder not chosen.',
  'scrape.src.local.folder': 'Folder: {folder}',
  'scrape.src.local.pick': 'Choose folder',
  'scrape.src.local.change': 'Change folder',
  'scrape.src.local.grant': 'Allow access',
  'scrape.src.libretro.name': 'Libretro thumbnails',
  'scrape.src.libretro.hint': 'Free, no account. Box art, screenshot and title screen; searched by name. No video.',
  'scrape.src.libretro.detail': 'Ready, no login needed.',
  'scrape.src.screenscraper.name': 'ScreenScraper',
  'scrape.src.screenscraper.hint':
    'Login and password from screenscraper.fr. Matches by CRC, file name and size; box art, screenshot, logo, video. The daily request limit depends on your account level.',
  'scrape.src.ss.checking': 'Checking the account…',
  'scrape.src.ss.noLogin': 'Not connected: enter your login in Tools → ScreenScraper.',
  'scrape.src.ss.badLogin': 'ScreenScraper rejected the login or password.',
  'scrape.src.ss.ready': 'Connected as {user}.',
  'scrape.src.ss.quota': 'Connected as {user}. Requests left today: {left} of {max}.',
  'scrape.src.ss.quotaOut': 'Daily limit used up ({max}). Will be skipped until tomorrow.',
  'scrape.src.ss.setup': 'Enter login',
  'scrape.src.offline': 'The app server is not responding.',
  'scrape.src.state.ready': 'ready',
  'scrape.src.state.no-folder': 'no folder',
  'scrape.src.state.no-login': 'no login',
  'scrape.src.state.quota': 'limit reached',
  'scrape.src.state.offline': 'unavailable',
  'scrape.src.up': 'Move up',
  'scrape.src.down': 'Move down',
  'scrape.src.fallback': 'If a source finds nothing, try the next one',
  'scrape.src.fallbackHint':
    'Off: only the first available source in the list is used. Sources that are unavailable (no folder, no login, limit reached) are always skipped.',
  'scrape.src.noneOn': 'Turn on at least one source.',
  'scrape.src.reportLocal': 'From the ready-made media folder: {count}.',
  'scrape.src.runPlan': 'Sources for this run: {list}.',
  'scrape.src.runSkipped': 'Skipped: {name} ({state}).',
  'scrape.src.nothingToRun': 'No source is available: choose a folder, connect ScreenScraper or turn on Libretro.',
  'scrape.src.localStart': 'Ready-made media: looking in “{folder}” for {count} ROMs…',
  'scrape.src.localNoConsole': 'Ready-made media: no folder for “{console}” in “{folder}”.',
  'scrape.src.localFound': 'Ready-made media: new files for {count} ROMs.',
  'scrape.src.localFoundNothingNew':
    'Ready-made media: {count} more ROMs are in the folder, but only with types they already have (for example box art, while a video or logo is missing). They go on to the next source.',
  'scrape.src.localNothingNew': 'Ready-made media: only types the ROM already has',
  'scrape.src.localExtras': 'Ready-made media: fan art, maps, manuals and other kinds from “{folder}”… {i} of {total}',
  'scrape.src.localExtrasDone': 'Ready-made media, other kinds (fan art, maps, manuals, 3D boxes, cartridges, Steam grid…): copied {files} files for {games} ROMs, already in place {same}.',
  'scrape.src.localExtrasHint': 'Saves, cheats, patches, hacks and BIOS from this folder: Tools → “Extras sort”.',
  'scrape.write.summary': 'Written to disk: files for {written} ROMs. Title found, but nothing new to add: {nothingNew}. Found, but not written: {failed}.',
  'scrape.write.nothingNew':
    'Nothing new for {count} ROMs: they already had the other media, the source has none of the missing types. Missing: {lacked}. Untick those types in the start dialog to skip such ROMs.',
  'scrape.write.failed':
    'Not written for {count} ROMs: symlink file whose target is missing — {link}; placeholder or broken file (too small or not an image) — {rejected}; read/write or download error — {io}.',
  'scrape.write.viaLink': 'Read through symlink files (libretro-thumbnails git clone): {count}.',
  'scrape.write.toSearch':
    'Searching media for {count} ROMs: without box art — {noCover}; with box art but missing a chosen type (logo, video) — {hasCover}.',
  'scrape.src.localNoAccess': 'Ready-made media: no access to the folder. Open the media window and press “Allow access”.',
};

const RU: Dict = {
  'scrape.opts.title': 'Скачать медиа',
  'scrape.opts.types': 'Что качать',
  'scrape.opts.slot.image': 'Боксарт',
  'scrape.opts.slotHint.image': 'Обложка коробки → images/<ром>-image.png',
  'scrape.opts.slot.thumb': 'Скриншот',
  'scrape.opts.slotHint.thumb': 'Кадр из игры → images/<ром>-thumb.png',
  'scrape.opts.slot.marquee': 'Логотип / баннер',
  'scrape.opts.slotHint.marquee': 'Логотип игры (если его нет, титульный экран) → marquees/',
  'scrape.opts.slot.video': 'Видео',
  'scrape.opts.slotHint.video': 'Короткий ролик игры → videos/ (archive.org, ScreenScraper)',
  'scrape.opts.retry': 'Искать заново ромы, для которых медиа не нашлось в прошлый раз',
  'scrape.opts.retryHint':
    'Выключено: такие ромы пропускаются, запуск быстрее. После сетевой ошибки или подключения ScreenScraper они всё равно ищутся заново.',
  'scrape.opts.start': 'Начать',
  'scrape.opts.cancel': 'Отмена',
  'scrape.skippedKnownMisses': 'Пропущено ромов: {count}, для них медиа не нашлось в прошлый раз (включите «Искать заново», чтобы повторить).',
  'tools.ss.desc':
    'Скраппер обращается к нему, когда игры нет в Libretro. ScreenScraper ищет по CRC, имени файла и размеру, поэтому находит ромы и с плохими именами. Логин и пароль хранятся только на этом компьютере.',
  'tools.ss.loginOnly': 'Достаточно логина и пароля screenscraper.fr (бесплатная регистрация на screenscraper.fr).',
  'tools.ss.needDevKey':
    'В эту сборку не вшит ключ разработчика ScreenScraper, поэтому укажите ещё devid и devpassword (их выдают на форуме ScreenScraper). В официальных сборках AegisROM ключ есть.',
  'tools.ss.advanced': 'Дополнительно: свой ключ разработчика',
  'scrape.src.title': 'Откуда брать медиа (сверху вниз)',
  'scrape.src.local.name': 'Готовые медиа из другой программы',
  'scrape.src.local.hint':
    'Папка, куда Skraper (skraper.net), ES-DE, Batocera, RetroBat или другой скраппер уже сохранил gamelist.xml и картинки/видео. Ничего не скачивается и лимитов нет: файлы копируются к вашим ромам.',
  'scrape.src.local.none': 'Папка не выбрана.',
  'scrape.src.local.folder': 'Папка: {folder}',
  'scrape.src.local.pick': 'Выбрать папку',
  'scrape.src.local.change': 'Другая папка',
  'scrape.src.local.grant': 'Разрешить доступ',
  'scrape.src.libretro.name': 'Libretro thumbnails',
  'scrape.src.libretro.hint': 'Бесплатно, без учётной записи. Боксарт, скриншот и титульный экран, поиск по названию. Видео нет.',
  'scrape.src.libretro.detail': 'Готов, логин не нужен.',
  'scrape.src.screenscraper.name': 'ScreenScraper',
  'scrape.src.screenscraper.hint':
    'Логин и пароль screenscraper.fr. Ищет по CRC, имени файла и размеру; боксарт, скриншот, логотип, видео. Дневной лимит запросов зависит от уровня вашей учётной записи.',
  'scrape.src.ss.checking': 'Проверяю учётную запись…',
  'scrape.src.ss.noLogin': 'Не подключён: введите логин в «Инструменты» → ScreenScraper.',
  'scrape.src.ss.badLogin': 'ScreenScraper не принял логин или пароль.',
  'scrape.src.ss.ready': 'Подключён как {user}.',
  'scrape.src.ss.quota': 'Подключён как {user}. Осталось запросов сегодня: {left} из {max}.',
  'scrape.src.ss.quotaOut': 'Дневной лимит исчерпан ({max}). До завтра будет пропускаться.',
  'scrape.src.ss.setup': 'Ввести логин',
  'scrape.src.offline': 'Сервер приложения не отвечает.',
  'scrape.src.state.ready': 'готов',
  'scrape.src.state.no-folder': 'нет папки',
  'scrape.src.state.no-login': 'нет логина',
  'scrape.src.state.quota': 'лимит',
  'scrape.src.state.offline': 'недоступен',
  'scrape.src.up': 'Выше',
  'scrape.src.down': 'Ниже',
  'scrape.src.fallback': 'Если источник ничего не нашёл, пробовать следующий',
  'scrape.src.fallbackHint':
    'Выключено: берётся только первый доступный источник из списка. Недоступные (нет папки, нет логина, лимит) пропускаются всегда.',
  'scrape.src.noneOn': 'Включите хотя бы один источник.',
  'scrape.src.reportLocal': 'Из папки готовых медиа: {count}.',
  'scrape.src.runPlan': 'Источники этого запуска: {list}.',
  'scrape.src.runSkipped': 'Пропущен: {name} ({state}).',
  'scrape.src.nothingToRun': 'Нет доступного источника: выберите папку, подключите ScreenScraper или включите Libretro.',
  'scrape.src.localStart': 'Готовые медиа: ищу в «{folder}» для {count} ромов…',
  'scrape.src.localNoConsole': 'Готовые медиа: в «{folder}» нет папки для «{console}».',
  'scrape.src.localFound': 'Готовые медиа: новые файлы для {count} ромов.',
  'scrape.src.localFoundNothingNew':
    'Готовые медиа: ещё {count} ромов есть в папке, но только с теми типами, что у них уже есть (например, обложка, а не хватает видео или логотипа). Они идут к следующему источнику.',
  'scrape.src.localNothingNew': 'Готовые медиа: есть только типы, которые у рома уже есть',
  'scrape.src.localExtras': 'Готовые медиа: фоны, карты, мануалы и прочие виды из «{folder}»… {i} из {total}',
  'scrape.src.localExtrasDone': 'Готовые медиа, прочие виды (фоны, карты, мануалы, 3D-коробки, картриджи, Steam grid…): скопировано {files} файлов для {games} ромов, уже на месте {same}.',
  'scrape.src.localExtrasHint': 'Сейвы, читы, патчи, хаки и BIOS из этой папки — Инструменты → «Разбор доп. файлов».',
  'scrape.write.summary': 'Записано на диск: файлы у {written} ромов. Название найдено, но добавить нечего: {nothingNew}. Найдено, но не записано: {failed}.',
  'scrape.write.nothingNew':
    'Нечего добавить у {count} ромов: остальное медиа у них уже было, а нужных типов у источника нет. Не хватало: {lacked}. Снимите эти типы в окне запуска, чтобы такие ромы не искались.',
  'scrape.write.failed':
    'Не записано у {count} ромов: файл-ссылка (симлинк) без цели — {link}; заглушка или битый файл (слишком маленький или не картинка) — {rejected}; ошибка чтения/записи или скачивания — {io}.',
  'scrape.write.viaLink': 'Прочитано через файлы-ссылки (git-клон libretro-thumbnails): {count}.',
  'scrape.write.toSearch':
    'Ищу медиа для {count} ромов: без обложки — {noCover}; обложка есть, но не хватает выбранного типа (логотип, видео) — {hasCover}.',
  'scrape.src.localNoAccess': 'Готовые медиа: нет доступа к папке. Откройте окно медиа и нажмите «Разрешить доступ».',
};

export const SCRAPE_STRINGS: Record<string, Dict> = { en: EN, ru: RU };

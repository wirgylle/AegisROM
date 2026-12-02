# Режим хранения «Единая папка» / "Single folder" storage mode

## RU

Два режима, выбор в «Настройки → Хранение» и на втором шаге мастера первоначальной настройки:

- **Отдельные папки** (по умолчанию, как было раньше). Папка файла библиотеки, папка ромов, BIOS, выгрузка и прочее выбираются по отдельности. Медиа лежит рядом с ромами (`<консоль>/images`, `videos`, `marquees`, Skraper `media/*`).
- **Единая папка.** Одна корневая папка, внутри которой AegisROM создаёт:

| Папка | Что лежит | Кто пользуется |
|---|---|---|
| `roms/` | ромы; внутри по консолям или «битность → консоль» (настройка «Схема каталогов», `catalogMode`) | скан, сортировка, комбайн, переименование |
| `media/` | медиа с той же иерархией, что `roms/`: `roms/16bit/snes/x.sfc` → `media/16bit/snes/images/x-image.png` | скраппер пишет сюда, скан и загрузка базы читают отсюда |
| `bios/` | BIOS | папка раздела BIOS по умолчанию; скан игр её не трогает |
| `emuls/` | эмуляторы | пока только создаётся (выбор exe идёт через Go-диалог) |
| `base/` | `aegisrom_db.json` | сохранение и чтение файла библиотеки |
| `data/` | DAT No-Intro / Redump | при включении режима DAT из `data/` загружаются в приложение, загруженные и скачанные DAT копируются в `data/` |
| `export/` | выгрузка сборок | окно выбора папки при выгрузке и синхронизации сборки открывается здесь |
| `themes/` | архивы скачанных тем (`Название.ключ.zip`) | «Скачать темы» и «Загрузить на флешку» сначала берут тему отсюда, скачанная кладётся сюда |
| `tools/` | внешние утилиты (`chdman.exe` / `chdman`) | конвертер и «Проверка ромов» ищут chdman здесь первым делом (см. ниже) |

### Поиск chdman / chdman lookup

Порядок: `<корень>/tools` единой папки → папка tools, указанная вручную в «Настройки → Хранение» (режим «Отдельные папки») → файл, выбранный кнопкой в «Сборки и Конвертер» (`chdman_path.txt`) → папка `tools` приложения (AppData\AegisROM\tools, на macOS папка данных) → рядом с exe → известные места (RetroArch, MAME, Homebrew) → PATH. Путь `tools/` фронтенд отправляет в Go (`POST /api/native/tools/dir {"kind":"root"|"manual","path"}`), Go хранит его в `<appTools>/tools_dirs.json`. `/api/native/converter/status` возвращает `chdmanPath`, `chdmanSource` (откуда взят) и `toolsDir` (куда класть, если нет). Код: `aegisapi/tools.go`, `src/utils/toolsDir.ts`, `src/components/ToolsFolderSetting.tsx`.

Order: single-folder `<root>/tools` → the tools folder set by hand in Settings → Storage (separate-folders mode) → the file picked in Builds & Converter → the app's own `tools` folder → next to the exe → known places → PATH. Only chdman is looked up today; other tools (maxcso etc.) are not called by the app yet.

В корне лежит метка `aegisrom-layout.json` (`app`, `layout: 1`, `catalogMode`, `createdAt`). По ней приложение узнаёт корень: если выбрать корень как папку библиотеки или скана, используется его `roms/`.

### Как устроено в коде

- `src/utils/storageLayout.ts` — создание структуры (`ensureStorageLayout`), открытие (`openStorageLayout`), активная раскладка (`setActiveStorageLayout` / `getActiveStorageLayout`) и функции, которые без активной раскладки возвращают исходную папку: `mediaHomeFor`, `scanRootFor`, `libraryDbDirFor`, `pickerStartIn`, кеш тем `readThemeCache` / `writeThemeCache`.
- Корень хранится в IndexedDB под ключом `aegis_root`, режим — в настройках (`storageMode`). При запуске корень включается, только если в настройках выбран «Единая папка».
- При включении `library_root`, `scan_root`, `sort_target`, `combine_target` указывают на `roms/`, `bios_root` — на `bios/` (если свой ещё не выбран). При восстановлении на старте уже сохранённые папки не перезаписываются.
- `GET /api/dat/file?name=` (Go) отдаёт DAT из папки приложения, чтобы фронт положил копию в `data/`.

### Ограничения

- `gamelist.xml` в папках `roms/` пишется как раньше, пути `./images/...` в нём указывают рядом с ромом. Сборки для устройств делают свой `gamelist.xml` при выгрузке.
- Старое медиа рядом с ромами внутри `roms/` по-прежнему находится, пока для папки нет зеркала в `media/`.
- Мастер настройки переносит из своей папки ромы → `roms/`, их медиа → `media/`, BIOS → `bios/`, папки тем → `themes/`, эмуляторов → `emuls/` ([setup-wizard.md](setup-wizard.md)). `export/` и `data/` он не наполняет: они заполняются при работе (выгрузка сборок, DAT).

### Миграция (отдельный шаг, не сделан)

Перенос существующей библиотеки из «Отдельных папок» в единую папку:

1. Пользователь выбирает корень, создаётся структура.
2. План до применения (как у починки флешки): ромы из папки хранения → `roms/` с выбранной схемой; медиа из `<консоль>/images|videos|marquees` и Skraper `media/*` → `media/<тот же путь>`; папка BIOS → `bios/`; `aegisrom_db.json` → `base/`; DAT приложения → `data/`; кеш тем → `themes/`.
3. Перенос с проверкой места и возможностью копирования вместо перемещения, затем пересохранение базы с новыми путями (`relativePath` от `roms/`).

## EN

Two modes, chosen in Settings → Storage and on the second step of the setup wizard:

- **Separate folders** (default, the old behaviour): every folder is picked on its own, media sits next to the ROMs.
- **Single folder**: one root with `roms/`, `media/` (mirrors the `roms/` tree), `bios/`, `emuls/`, `base/` (`aegisrom_db.json`), `data/` (DAT files, synced with the app DAT folder), `export/` (default for build export pickers), `themes/` (cache of downloaded themes), `tools/` (external tools such as chdman, looked up first). The root carries `aegisrom-layout.json`; picking the root as the library or scan folder uses its `roms/`.

Code: `src/utils/storageLayout.ts`; the root handle is saved under the IndexedDB key `aegis_root`, the mode in settings (`storageMode`). Without an active layout every helper returns the folder it was given, so the separate-folders mode is unchanged.

Migration of an existing library into the single folder is a separate step (plan above, not implemented yet).

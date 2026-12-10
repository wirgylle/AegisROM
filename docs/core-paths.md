# Ядро путей и файл библиотеки / Path core and library file

## RU

Где лежат ромы, медиа, файл библиотеки и служебные папки, решает одно место: `src/core/`.
Кнопки, мастер, скан, скраппер, сборки и перенос не собирают пути сами, а вызывают ядро.

| Функция (`src/core/storage.ts`) | Что отвечает |
| --- | --- |
| `romsRootFor(папка)` | Корень ромов: `roms/` единой папки, иначе данная папка |
| `libraryDbDirFor(папка)` | Папка файла библиотеки: `base/` единой папки, иначе папка библиотеки |
| `mediaHomeFor(папка рома)` | Папка медиа рома: `media/<путь от roms/>` (единая папка) или `<консоль>/media/<путь>` (отдельные папки). Для чтения без папки медиа — папка рома; с `create` — только папка по компоновке или `null`, никогда папка рома |
| `mediaSearchDirsFor(папка рома)` | Где искать медиа: зеркало в `media/`, затем рядом с ромом (старые базы) |
| `mediaWriteDirFor(папка рома)` | Куда писать медиа (та же папка, создаётся). `null`, если места по компоновке нет (ром вне `roms/`, консоль не понять): не пишем. Запасного места «рядом с ромом» нет. Если ром лежит в `<корень>/roms/…`, а у корня метка `aegisrom-layout.json`, медиа идёт в `<корень>/media/…`, даже когда единая папка в сеансе не включилась (`layoutRootOfDir`) |
| `resolvePickedFolder(папка)` | Выбранная папка: корень единой папки (есть `aegisrom-layout.json`) → её `roms/`, раскладка включается |
| `isInsideActiveLayout(папка)` | Внутри ли папка активной единой папки |
| `serviceDirFor` / `serviceDirWithLegacy` | Служебные данные приложения: `base/saves-history/<путь>` (история сохранений), `base/media-versions/<путь>` (версии медиа). Старые `.aegis-saves`/`.aegis-media` в `roms/` и `media/` переносятся туда при первом обращении. Вне единой папки — старые имена |
| `mediaTargetForSource` (`src/core/mediaTarget.ts`) | Куда класть медиа из папки-источника: папка внутри базы → её папка медиа; вне базы → папка консоли базы по схеме (консоль по пути источника). Консоль не понять — пропуск, на месте не раскладывается |
| `carryMediaWithRom` (`src/core/mediaCarry.ts`) | Медиа едет за ромом при переименовании/переносе: из всех мест (`mediaSearchDirsFor`, включая `media/<вид>` Skraper рядом с ромом) только в `mediaWriteDirFor` назначения. Существующий файл не затирается |
| `catalogSegments` (`src/utils/catalogLayout.ts`) | Путь папки консоли по схеме (по консолям / битность → консоль) |

То же для Go (десктоп): `aegisapi.LayoutMediaDirForRomDir` (зеркало `media/`), `siblingMediaRoot`.

### Правило для всех инструментов

Файлы **ищутся только там, куда указал пользователь** (папка-источник), а **кладутся по выбранной схеме в месте базы**.
Пишет только ядро: `mediaWriteDirFor`, `mediaTargetForSource`, `carryMediaWithRom`, `serviceDirFor`, `libraryDbDirFor`.
Папки `images/`, `marquees/`, `videos/` и любые папки медиа рядом с ромами библиотеки не создаются (раскладки устройств — только в выгрузке сборки). Страж: `src/core/noMediaNextToRoms.test.ts`.

Only the core writes. No `images/`, `marquees/`, `videos/` or any media folder is ever created next to library ROMs; `src/core/noMediaNextToRoms.test.ts` fails if a tool does.

Где лежит медиа по схеме:

- **Единая папка** (пример `H:\AegisROM`): `H:\AegisROM\media\<путь консоли от roms\>\<вид>\…`, путь консоли по `catalogMode`
  (`битность → консоль`: `media\4_32_64bit\psx\boxes\Игра.png`; папка = вид, имя = имя рома, как у Skraper — `docs/skraper-media.md`). Ром вне `roms\` — медиа не пишется вообще.
- **Отдельные папки** (пример `D:\Roms`): `D:\Roms\psx\media\<вид>\…`; вложенные папки ромов (hackroms, папка
  многодисковой игры) — `D:\Roms\psx\media\hackroms\<вид>\…` (`separateMediaHome` в `storage.ts`).
- Схема базы **не зависит от прошивок** (решение Valentin, 2026-12-08). Раскладки устройств (`images/`, `marquees/`,
  `covers/`, `Imgs/` рядом с ромами, `gamelist.xml` для ArkOS/ES и др.) делает только **выгрузка сборки**
  (`src/utils/buildMedia.ts`, `planMediaTargets`), она берёт медиа через `mediaSearchDirsFor`.
- Старые `images/ marquees/ videos/ manuals/` рядом с ромами читаются; «Упорядочить медиа», переименование и перенос
  переносят их в папку медиа базы.

| Инструмент | Откуда берёт | Куда пишет |
| --- | --- | --- |
| Скан | выбранная папка (корень единой папки → `roms\`) | только файл библиотеки `base\aegisrom_db.json` (`libraryDbDirFor`); BIOS — не в базу |
| Скраппер (сеть, Libretro/ScreenScraper) | ромы базы | `mediaWriteDirFor(папка рома)`; ром вне `roms\` — пропуск |
| Скраппер: дозагрузка из папки Skraper/ES-DE | указанная папка источника | `mediaWriteDirFor(папка рома)`; вне базы — пропуск |
| Разобрать медиа («Упорядочить медиа») | только выбранная папка | `mediaTargetForSource`: внутри базы — её папка медиа, вне базы — папка консоли базы по схеме; консоль не понять — пропуск (список в окне) |
| Дубли медиа (окно «Упорядочить медиа и дубли», `src/utils/mediaDedup.ts`) | только выбранная папка (по умолчанию `roms\` и `media\` базы) | ничего не пишет; удаляет в корзину копии, у которых есть файл на своём месте (`mediaMirrorDirFor` папки рома + имя по `gameMediaTargetPath`). Сравнение: размер, затем байты на диске через Go (`/api/native/vfs/same`). Другие версии того же вида и файлы не из базы — только по галочке; последняя копия вида у игры без своего места остаётся |
| Разобрать доп. файлы | только выбранная папка | медиа — `mediaMirrorDirFor` рома базы; сохранения — рядом с ромом; патчи/хаки — `<консоль>\patch`, `<консоль>\hackroms`; BIOS/темы/эмуляторы — `bios\`, `themes\`, `emuls\` |
| Комбайн (разбор буфера) и мастер (перенос в базу) | папка буфера / папки шага мастера | ромы — `roms\<схема>`, медиа — `mediaWriteDirFor` той папки; ром уже в базе — медиа к нему только если он внутри `roms\`, иначе по схеме |
| Сортировка по правилам, 1G1R, хаки → hackroms, перенос рома, раскладка каталога | ромы базы | ромы — по схеме; медиа — `carryMediaWithRom` (все места → папка медиа назначения) |
| Переименование (нумерованные, по XML, онлайн, кнопка у рома) | ромы базы | на месте; медиа — `carryMediaWithRom` (раньше только `images/marquees/videos` с фиксированными суффиксами и одно место) |
| «Добавить медиа» у рома | файл от пользователя | `mediaWriteDirFor`; ром вне базы — ошибка, рядом с ромом не пишется |
| Сохранения | эмулятор / флешка / WebDAV | рядом с ромом (так ищут эмуляторы); история — `base\saves-history\<путь>` |
| Версии медиа | — | `base\media-versions\<путь от media>` |
| Патчер | ром + патч | `<папка рома>\hackroms`, патч в `<папка рома>\patch` |
| Сборки, Конвертер | ромы базы, медиа через `mediaSearchDirsFor` | выбранная папка выгрузки / флешка, по схеме прошивки (единственное место, где она есть) |
| Починка флешки, фантомные папки | флешка | флешка, по схеме прошивки |

Не через ядро (известно): классический Win32-интерфейс `cmd/aegis-gui/main.go` (веб-интерфейс его не использует);
`gamelist.xml` в `roms\` единой папки пишется со старыми путями `./images/…`.

### Порты PortMaster (`src/utils/portsFolder.ts`)

Порты всегда лежат в `roms/ports` (единая папка) или `<папка библиотеки>/ports` (отдельные папки): в корне ромов,
без папки битности и `Organized`, в любой схеме (`catalogSegments('…', 'ports')` → `['ports']`). Установка порта
берёт корень ромов (`layoutDir('roms')`), а не последнюю сканированную папку; если сохранена папка консоли, `ports/`
или `base/`, поднимается к родителю (`portsParentFor`) или просит выбрать корень. Игра порта — только `.sh` прямо в
`ports/`; README/LICENSE (`.md`, `.txt`) и `gamelist.xml` — не игры. «Порядок в папке портов» (каталог PortMaster):
находит папки `ports/` в `roms/` (до 3 уровней), `base/` и `media/`, показывает план и переносит в `roms/ports` без
удаления (совпавший файл — исходный убирается, другой — «оставить оба» или на месте); заметки — в корзину по галочке.

Запуск порта на ПК (`aegisapi/portlaunch.go`, `/api/native/ports/launch`): по `GAMEDIR=…/ports/<папка>` в скрипте ищется
`.pck` (Godot, `--main-pack`) или `.love`/`main.lua` (LÖVE). Нет — ответ «только приставка» и «Открыть папку порта»,
окна выбора файла нет. Порты PortMaster собраны для ARM Linux, остальные на ПК не запускаются.
Где ищется скрипт: сначала абсолютный путь, записанный при установке (`portMasterScriptPath`), затем файл скана и
корни базы (`roms/` единой папки, папка библиотеки, сохранённый корень) — `portLaunchCandidates` (`src/utils/portsFolder.ts`);
Go добавляет `<библиотека>/<путь из базы>` и `<библиотека>/roms/ports/<скрипт>`. Не нашёл — `not-found` со списком проверенных путей.
Script lookup: the absolute path saved at install, then the scanned file and library roots; Go adds library-relative paths
and `<library>/roms/ports/<script>`. Not found → `not-found` with the checked paths.

### Файл библиотеки (`src/core/libraryFile.ts`)

- Библиотека = `aegisrom_db.json` в папке из `libraryDbDirFor`: в единой папке это `base/aegisrom_db.json`.
  В файле игры (`rows`), ручные правки, коллекции и серии, состояние (`state`).
- Кеш приложения (IndexedDB профиля окна и `aegisrom-v5-db.json` в папке данных) — только копия.
  Пока нет доступа к папке, на экране копия из кеша, в журнале об этом есть строка.
  Как только доступ есть, библиотека читается из файла папки, и дальше изменения базы папки
  (`db_scanned_live`) пишутся в этот файл с задержкой 4 с. Пока файл не прочитан, в него ничего не пишется.
- Старые файлы (только `records`, без игр) читаются как состояние; игры туда допишутся.
- При включении единой папки `tidyLayoutRoot` убирает следы старых ошибок: `aegisrom_db.json` из корня
  уезжает в `base/` (или `base/aegisrom_db.from-root.json`, если там уже есть файл), пустые
  `images/ marquees/ videos/` в корне и в `roms/`, пустая `roms/roms` удаляются. Непустые не трогаются.
- Сохранённые папки (`library_root`, `scan_root`, `sort_target`, `combine_target`), которые указывают
  вне единой папки, при запуске переводятся на её `roms/`.

### Где данные приложения и какая база открывается (`src/core/dataLocation.ts`)

- Установленная версия: `%APPDATA%\AegisROM`. Портабельная (в имени exe есть `portable`, или рядом
  лежит `portable.txt`, или уже есть папка `AegisROM-data`): `AegisROM-data` рядом с exe, свой порт и
  профиль окна, установленную версию не закрывает и не трогает. `--data-dir` сильнее. Go: `winsetup.DataDirOverride`,
  `DataDirMode`; `/api/native/status` отдаёт `dataMode` и `appDir`.
- Индикатор: под выбором базы в Библиотеке (режим + путь файла) и в «Настройки → Хранение».
- При запуске открывается последняя открытая база (`aegisrom_last_active_db`), иначе база папки, иначе
  первая своя; демо-базы — только когда своих нет.

### Проверка

- `npm test` — `src/core/core.test.ts`, `src/core/storage.test.ts`, `src/core/mediaPaths.test.ts` (правило путей для инструментов).
- `go test ./aegisapi/` — `TestGameMediaSingleFolderMirror`.
- `npx vite --port 5179`, затем `node scripts/core-paths-check.cjs` (OPFS): выбор корня, файл в `base/`,
  чистый корень, «Медиа игры» из `media/`, загрузка библиотеки из файла после перезапуска.

### Чего ядро пока не покрывает

- Скан, 1G1R, сортировка и мастер всё ещё получают папку из состояния App, но эта папка теперь
  проходит через `scanRootFor`/`romsRootFor`. Дальнейший шаг — убрать отдельные handle-состояния
  (`rootDirHandle`, `libraryDirHandle`, `sortTargetDirHandle`, `combineTargetDirHandle`) в единой папке совсем.
- Классический Win32-интерфейс (`cmd/aegis-gui/main.go`) собирает пути сам; веб-интерфейс его не использует.
- `tools/` есть в раскладке (утилиты вроде chdman), путь к ней — `layoutDir('tools')`.

## EN

One place decides where ROMs, media, the library file and the service folders live: `src/core/`.
Buttons, the wizard, scan, scraper, builds and moves call the core instead of building paths.
The table above lists the functions. Go side: `aegisapi.LayoutMediaDirForRomDir`, `siblingMediaRoot`.

The library is `aegisrom_db.json` in the folder from `libraryDbDirFor` (`base/` in single-folder mode)
and holds games, manual edits, groups and state. The app cache is only a copy shown until folder access
exists; with access the library loads from the folder file and changes to the folder database are
written back (4 s delay, never before the file was read). Switching on a single folder tidies old bug
traces (a stray root `aegisrom_db.json` goes to `base/`, empty `images/ marquees/ videos/` and `roms/roms`
are removed) and relinks saved folders that point outside it to its `roms/`.

Rule for every tool: files are **read only where the user pointed** and **written by the chosen layout at the library
location**. Single folder: `<root>/media/<console path under roms/>/<kind>/…`; a ROM outside `roms/` gets no media.
Separate folders: `<console>/media/<kind>/…` (`D:\Roms\psx\media`). The library layout never depends on firmware: device
layouts (`images/`, `marquees/` next to ROMs, `gamelist.xml`) are produced only by the build export.
`mediaTargetForSource` (`src/core/mediaTarget.ts`) maps a source folder to the library (unknown console: skipped, never
tidied in place); `carryMediaWithRom` (`src/core/mediaCarry.ts`) moves a ROM's media from every place into the
destination's media folder on rename and move. The per-tool table is in the RU section above.
Media duplicates (`src/utils/mediaDedup.ts`, "Tidy media and duplicates" window): 1G1R for media. Only the chosen
folder is read (default: the library `roms/` and `media/`); a copy goes into the plan when the game already has a file
of that kind at its place (`mediaMirrorDirFor` + `gameMediaTargetPath` name). Equality is size, then bytes on disk via
Go (`/api/native/vfs/same`). Other versions of a kind and files not tied to a library game are deleted only when ticked;
the last copy of a kind for a game without a place stays. Deletion goes to the Recycle Bin.

PortMaster ports always live in `roms/ports` (single folder) or `<library>/ports` (separate folders): at the ROM root,
with no generation or `Organized` folder, in every layout (`src/utils/portsFolder.ts`). Installing a port uses the ROM
root, never the last scanned folder; a saved console, `ports/` or `base/` folder climbs to its parent or asks for the
root. Only a `.sh` directly in `ports/` is a port game; README/LICENSE notes and `gamelist.xml` are not. "Tidy the ports
folder" (PortMaster catalog) finds `ports/` folders in `roms/`, `base/` and `media/`, shows a plan and moves them into
`roms/ports` without deleting; notes go to the Recycle Bin when ticked. Running a port on the PC
(`aegisapi/portlaunch.go`): the script's `GAMEDIR` folder is searched for a `.pck` (Godot, `--main-pack`) or a
`.love`/`main.lua` (LÖVE); otherwise the answer is "handheld only" with "Open the port folder", never a file picker.

The library layout is a property of the library: `aegisrom_db.json` stores `layout` (`unified`/`separate`, root,
catalog scheme). When the library uses a single folder that is not switched on in the session (no access to the root),
file operations are refused with a message (`layoutWriteBlocked`), instead of silently running as separate folders.
SD card scans and scans of folders outside the library go into a separate base (`db_scan_*`); the folder base and its
file are not changed. No orphan cleanup runs after sorting. "Clean leftovers" (`src/utils/strayMedia.ts`) removes only
exact copies of files already in the layout media folder (and empty media folders next to ROMs); kind folders under
`media/` are never touched, files without a copy stay; Recycle Bin when available.

Компоновка — свойство базы: `aegisrom_db.json` хранит `layout`. Нет доступа к корню единой папки — файловые операции
не выполняются. Скан флешки и чужой папки — в отдельную базу. Чистка сирот после раскладки не запускается. «Чистка
лишнего» удаляет только точные копии медиа, которое уже лежит в папке медиа по компоновке, и пустые папки медиа рядом с
ромами; `media/` не трогает.

Checks: `npm test`, `go test ./aegisapi/`, `node scripts/core-paths-check.cjs`, `node scripts/media-dedup-check.cjs` (vite on :5179).

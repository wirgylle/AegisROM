# Ядро путей и файл библиотеки / Path core and library file

## RU

Где лежат ромы, медиа, файл библиотеки и служебные папки, решает одно место: `src/core/`.
Кнопки, мастер, скан, скраппер, сборки и перенос не собирают пути сами, а вызывают ядро.

| Функция (`src/core/storage.ts`) | Что отвечает |
| --- | --- |
| `romsRootFor(папка)` | Корень ромов: `roms/` единой папки, иначе данная папка |
| `libraryDbDirFor(папка)` | Папка файла библиотеки: `base/` единой папки, иначе папка библиотеки |
| `mediaHomeFor(папка рома)` | Где лежит медиа рома: `media/<путь от roms/>` или рядом с ромом |
| `mediaSearchDirsFor(папка рома)` | Где искать медиа: зеркало в `media/`, затем рядом с ромом (старые базы) |
| `mediaWriteDirFor(папка рома)` | Куда писать медиа. `null`, если ром вне `roms/` единой папки: в старое место не пишем |
| `resolvePickedFolder(папка)` | Выбранная папка: корень единой папки (есть `aegisrom-layout.json`) → её `roms/`, раскладка включается |
| `isInsideActiveLayout(папка)` | Внутри ли папка активной единой папки |
| `serviceDirFor` / `serviceDirWithLegacy` | Служебные данные приложения: `base/saves-history/<путь>` (история сохранений), `base/media-versions/<путь>` (версии медиа). Старые `.aegis-saves`/`.aegis-media` в `roms/` и `media/` переносятся туда при первом обращении. Вне единой папки — старые имена |
| `catalogSegments` (`src/utils/catalogLayout.ts`) | Путь папки консоли по схеме (по консолям / битность → консоль) |

То же для Go (десктоп): `aegisapi.LayoutMediaDirForRomDir` (зеркало `media/`), `siblingMediaRoot`.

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

- `npm test` — `src/core/core.test.ts`, `src/core/storage.test.ts`.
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

Checks: `npm test`, `go test ./aegisapi/`, `node scripts/core-paths-check.cjs` (vite on :5179).

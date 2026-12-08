# 1. Хранение данных, ядро путей, правило путей

## 1.1. Где лежит библиотека (список игр)

Одновременно существует несколько копий. Главная по замыслу — файл в папке библиотеки.

| Хранилище | Что в нём | Кто пишет | Код |
|---|---|---|---|
| `aegisrom_db.json` в папке из `libraryDbDirFor` (единая папка: `<корень>/base/`, иначе сама папка библиотеки) | `rows` (игры), `manualEdits`, `manualGroups`, `state` (записи `records`) | только база с id `db_scanned_live`, через 4 с после изменения, и только после того как файл этой папки прочитан | `src/core/libraryFile.ts`, `writeLibraryFileNow` / `scheduleLibraryFileWrite` в `App.tsx` |
| Список баз окна (`savedDatabases`) | все открытые базы: `db_scanned_live`, `db_file_*` (открытые из файла), демо `db_master_full`, `db_portable_retro` | Studio, `persistDatabasesSafely` | IndexedDB + `localStorage aegisrom_v0_5_multi_dbs`, зеркало на диск `idb_multi_dbs` (`src/utils/nativeStorage.ts`) |
| Состояние `PersistentDbState` (`records`, пути) | старая модель записей | `handleUpdateDbState`, `syncScannedRomsIntoDb` | `localStorage aegisrom_v0_5_db` + Go `appDir/aegisrom-v5-db.json` (`/api/db/state`, `aegisapi/library.go`) |
| Ручные правки | `aegis.manualEdits.v1` (localStorage) | Редактор, импорт данных игр | `src/utils/manualEdits.ts` |
| Ручные группы | `aegis.manualGroups.v1` (localStorage) | окно коллекций/серий | `src/utils/manualGroups.ts` |

- При старте открывается последняя открытая база (`aegisrom_last_active_db`), иначе база папки, иначе первая своя; демо — только когда своих нет (`pickStartDb`, `src/core/dataLocation.ts`).
- Пока нет доступа к папке, показывается копия из кеша. Когда доступ есть, `loadLibraryFromFolder` читает файл и **заменяет** `db_scanned_live` его строками, ромы сеанса сбрасываются.
- ⚠ Ручные правки и группы из файла применяются функцией `importManualEdits`: добавляются **только ключи, которых ещё нет в localStorage**. Локальная правка побеждает правку из файла. `aegis.manualEdits.v1` и `aegis.manualGroups.v1` не входят в `MIRRORED_LOCAL_KEYS` (на диск в папку данных не зеркалятся), на диск они попадают только внутри `aegisrom_db.json`.
- ⚠ В файл пишется только `db_scanned_live`. База, открытая кнопкой «Открыть базу (.json)» (`db_file_*`), и база после «Добавить папку» в такую базу в `aegisrom_db.json` не попадают.
- ⚠ «Полное сканирование» любой папки и «Скан флешки» заменяют строки `db_scanned_live` (подробно в 04, 03). Через 4 с это уходит в `aegisrom_db.json` той папки библиотеки, которая уже была прочитана в сеансе. По коду: скан флешки перезапишет файл библиотеки содержимым флешки. ❗ См. 99-issues №1.

## 1.2. Где лежат данные приложения

- Установленная версия: `%APPDATA%\AegisROM` (macOS — папка данных приложения). Портабельная (в имени exe есть `portable`, рядом `portable.txt` или уже есть `AegisROM-data`): `AegisROM-data` рядом с exe. `--data-dir` / `AEGISROM_DATA_DIR` сильнее. Код: `src/core/dataLocation.ts`, `cmd/winsetup` (`DataDirOverride`, `DataDirMode`), `/api/native/status` (`dataMode`, `appDir`).
- Там: `aegisrom-v5-db.json`, `aegisrom-v5-builds.json`, `portmaster-info-cache.json`, `cache/libretro-thumbs`, `cache/extras`, DAT, `tools/`, `native-api.token`, профиль окна WebView2 (`WebView2\EBWebView`).
- Индикатор «где база»: под выбором базы в Библиотеке и в «Настройки → Хранение» (`DataLocationInfo.tsx`).

## 1.3. Режимы хранения

Выбор: «Настройки → Хранение» и шаг мастера. Настройка `storageMode`: `separate` (по умолчанию) или `unified`. Корень единой папки — ключ IndexedDB `aegis_root`, метка `aegisrom-layout.json` (`app`, `layout: 1`, `catalogMode`, `createdAt`).

**Единая папка** (`src/core/storage.ts`, `ensureStorageLayout`):

| Папка | Что лежит |
|---|---|
| `roms/` | ромы по схеме каталога |
| `media/` | медиа, повторяет путь консоли из `roms/`: `media/<путь консоли>/<вид>/<имя рома>.<расш>` |
| `bios/` | BIOS; скан игр сюда не заходит |
| `emuls/` | эмуляторы (создаётся, наполняет мастер) |
| `base/` | `aegisrom_db.json`, `saves-history/`, `media-versions/` |
| `data/` | DAT No-Intro/Redump (синхронизируются с папкой DAT приложения) |
| `export/` | стартовая папка окна выбора при выгрузке сборки |
| `themes/` | кеш скачанных тем `Название.ключ.zip` |
| `tools/` | chdman и другие утилиты, ищутся первыми |

**Отдельные папки**: папки библиотеки, ромов, BIOS и прочее выбираются отдельно. Медиа консоли — `<папка консоли>/media/<вид>/`, для вложенных папок (hackroms, папка многодисковой игры) — `<папка консоли>/media/<подпапка>/<вид>/` (`separateMediaHome`).

- ❗ `docs/storage-layout.md` пишет, что в отдельных папках «медиа лежит рядом с ромами (`<консоль>/images` …)», и даёт пример `media/16bit/snes/images/x-image.png` для единой папки. Код после PR #149 пишет `media/…/boxes/x.png`. Там же: «Миграция … не сделана» — а мастер уже переносит своё в единую папку. Документ устарел.

## 1.4. Схема каталога консолей (`catalogMode`)

Код: `src/utils/catalogLayout.ts` (`catalogSegments`). Настройка по умолчанию `r36s_flat_console`.

| Значение | Путь папки консоли |
|---|---|
| `r36s_flat_console` | `<консоль>/` |
| `r36s_gen_direct` | `<битность>/<консоль>/` |
| `gen_then_console` | `Organized/<битность>/<консоль>/` в отдельных папках; в единой папке без `Organized` |

Хаки и переводы — `<консоль>/hackroms/`, патчи — `<консоль>/patch/` (`HACKROMS_DIR`). Дубли 1G1R — `_Duplicates_1G1R/`, плохие дампы — `_BadDumps_Junk/` (если не включено «удалять насовсем»).

## 1.5. Ядро путей (`src/core/`)

Функции и таблица «инструмент → куда пишет» уже описаны в [docs/core-paths.md](../core-paths.md); здесь только итог.

- `romsRootFor`, `libraryDbDirFor`, `mediaHomeFor`, `mediaSearchDirsFor` (где искать медиа: папка медиа базы, затем рядом с ромом), `mediaWriteDirFor` (куда писать; `null`, если ром вне `roms/` единой папки — медиа не пишется), `resolvePickedFolder` (корень единой папки → её `roms/`), `serviceDirFor` / `serviceDirWithLegacy` (`base/saves-history`, `base/media-versions`; в отдельных папках старые `.aegis-saves`, `.aegis-media`).
- `src/core/mediaTarget.ts` — `mediaTargetForSource`: папка-источник вне базы → папка консоли базы по схеме; консоль не понять → пропуск.
- `src/core/mediaCarry.ts` — `carryMediaWithRom`: при переименовании/переносе рома медиа из всех мест едет в папку медиа назначения, существующий файл не затирается.
- Go: `aegisapi.LayoutMediaDirForRomDir`, `siblingMediaRoot`.

## 1.6. Правило путей для всех инструментов (решение Valentin, 2026-12-08)

Файлы **ищутся только там, где указал пользователь**, **кладутся по выбранной схеме в месте базы**. Схема базы не зависит от прошивок; раскладки устройств (`images/`, `marquees/`, `covers/`, `Imgs/`, `gamelist.xml`) — только в выгрузке сборки.

Что в коде не следует правилу (подробно в 99-issues):
- ❗ `gamelist.xml` пишется в папки ромов библиотеки: «Раскладка по папкам», 1G1R, «Многодисковые игры», разбор буфера, мастер, перенос хаков, Редактор «Записать gamelist.xml», «Экспорт DB/XML» (`writeGamelistXmlToHandle`, `handleExportLibrary`). Пути в нём старые: `./images/<имя>-image.png`.
- ❗ `handleOrganizeCatalog` (раскладка и 1G1R) создаёт пустые `images/`, `marquees/`, `videos/` в папке медиа каждой консоли — это старая раскладка, а не «папка = вид».
- ❗ «Пакетные действия → Разделить по папкам» раскладывает в `<консоль>/A-F/…` и т. п. без схемы каталога.
- Классический Win32-интерфейс (`cmd/aegis-gui/main.go`) собирает пути сам; веб-интерфейс его не использует.

## 1.7. Доступ к папкам

- Браузер/Edge: File System Access API, хендлы в IndexedDB (`library_root`, `scan_root`, `sort_target`, `combine_target`, `buffer_source`, `sd_target`, `bios_root`, `aegis_root`). Код: `src/utils/persistentHandles.ts`.
- Своё окно (Wails) и Edge с Go: папки через Go VFS (`/api/native/vfs/*`, `src/utils/nativeFs.ts`), копирование и сравнение на диске (`/vfs/copy`, `/vfs/same`), CRC в Go (`/vfs/crc`). Причина: blob_storage WebView2 разрастался (PR #141).
- Кнопка «Восстановить доступ в 1 клик» в Библиотеке — повторный запрос прав к сохранённым папкам (`handleRestoreSavedFolderPermissions`).
- Локальный API защищён: Host/Origin/Sec-Fetch-Site и токен (`aegisapi/guard.go`).

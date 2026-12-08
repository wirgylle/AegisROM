# Хранение библиотеки / Library storage

## RU

У базы две компоновки, третьей нет. Выбор в «Настройки → Хранение» и в мастере первоначальной настройки.

| Компоновка | Ромы | Медиа |
|---|---|---|
| **Отдельные папки** («консоль: ромы + медиа») | `<библиотека>/<консоль>/<ром>` | `<библиотека>/<консоль>/media/<вид>/<имя рома>.<расш>` |
| **Единая папка** («папки рядом») | `<корень>/roms/<путь консоли>/<ром>` | `<корень>/media/<путь консоли>/<вид>/<имя рома>.<расш>` |

- `<путь консоли>` зависит от «Схемы каталогов» (`catalogMode`): `<консоль>` или `<битность>/<консоль>`.
- Вложенные папки ромов (`hackroms/`, папка многодисковой игры) повторяются под медиа: `<консоль>/media/hackroms/<вид>/…` или `media/<путь консоли>/hackroms/<вид>/…`.
- `<вид>` — папки видов, как у Skraper: `boxes`, `box3d`, `boxback`, `images`, `screenshot`, `titlescreens`, `wheels`, `screenmarquee`, `steamgrid`, `fanart`, `support`, `supporttexture`, `maps`, `bezels`, `videos`, `manuals`, `tipsandtricks`. Имя файла = имя рома, без суффиксов `-image`, `-thumb`.

### Что не лежит в базе

- Папок медиа рядом с ромами (`<консоль>/images`, `marquees`, `videos`, `boxes`…) приложение не создаёт и туда не пишет. Старые такие файлы читаются и переносятся «Упорядочить медиа» или переименованием.
- `gamelist.xml` в папках ромов не пишется. Раскладки устройств (`images/<ром>-image.png`, `marquees/`, `covers/`, `Imgs/`, `gamelist.xml`) создаёт только выгрузка сборки; компоновку медиа выбирают в диалоге выгрузки.
- Исключение — сохранения: они лежат рядом с ромом, так их ищут эмуляторы ([saves.md](saves.md)).

### Папки единой папки

| Папка | Что лежит |
|---|---|
| `roms/` | ромы |
| `media/` | медиа по схеме выше |
| `base/` | `aegisrom_db.json`, `aegisrom_undo.json` (журнал «Отменить»), `saves-history/`, `media-versions/` |
| `bios/` | BIOS; скан игр её не трогает |
| `emuls/` | эмуляторы |
| `data/` | DAT No-Intro / Redump |
| `export/` | выгрузка сборок |
| `themes/` | архивы скачанных тем |
| `tools/` | внешние утилиты (`chdman`) |

В корне лежит метка `aegisrom-layout.json` (`app`, `layout: 1`, `catalogMode`, `createdAt`). Выбор корня как папки библиотеки или скана использует его `roms/`.

В отдельных папках `aegisrom_db.json` и `aegisrom_undo.json` лежат в папке библиотеки, история сохранений — в `<папка рома>/.aegis-saves/`, версии медиа — в `<папка консоли>/.aegis-media/`.

### Правила записи

1. Компоновка — свойство базы: она записана в поле `layout` файла `aegisrom_db.json` (компоновка, корень, `catalogMode`).
2. Все пути считает ядро `src/core/storage.ts` (`mediaWriteDirFor`, `libraryDbDirFor`, `scanRootFor`) и `src/core/mediaTarget.ts`. Подробно: [core-paths.md](core-paths.md).
3. Если папку по компоновке определить нельзя (нет доступа к корню единой папки, ром вне `roms/`, консоль не распознана), файл не пишется, причина идёт в журнал и итог операции. Запасного места «рядом с ромом» нет. Пока корень базы не открыт, файловые операции отключены.
4. Источник (откуда брать файлы) указывает пользователь, поиск идёт только там.
5. Перед любой файловой операцией показывается план: переместить или скопировать, при совпадении — заменить или оставить оба. Удаление — только в корзину. Последние 20 операций можно отменить по журналу `aegisrom_undo.json`.
6. Скан флешки или чужой папки создаёт отдельную базу и не меняет основную.

### Поиск chdman

Порядок: `<корень>/tools` единой папки → папка tools из «Настройки → Хранение» → файл, выбранный в «Сборки и Конвертер» (`chdman_path.txt`) → папка `tools` приложения → рядом с exe → известные места (RetroArch, MAME, Homebrew) → PATH. Код: `aegisapi/tools.go`, `src/utils/toolsDir.ts`, `src/components/ToolsFolderSetting.tsx`.

## EN

The library has two layouts, no third one.

| Layout | ROMs | Media |
|---|---|---|
| **Separate folders** ("console: ROMs + media") | `<library>/<console>/<rom>` | `<library>/<console>/media/<kind>/<rom name>.<ext>` |
| **Single folder** ("folders side by side") | `<root>/roms/<console path>/<rom>` | `<root>/media/<console path>/<kind>/<rom name>.<ext>` |

- `<console path>` follows the catalog scheme: `<console>` or `<bitness>/<console>`. Nested ROM folders (`hackroms/`, multi-disc folders) repeat under media.
- `<kind>` folders match Skraper (`boxes`, `screenshot`, `wheels`, `videos`, `manuals`…). The file name is the ROM name with no suffix.
- No media folders next to ROMs and no `gamelist.xml` in library ROM folders. Device layouts and `gamelist.xml` are produced only by build export, where the media layout is chosen. Saves are the exception: they stay next to the ROM.
- Single-folder subfolders: `roms/`, `media/`, `base/` (`aegisrom_db.json`, `aegisrom_undo.json`, `saves-history/`, `media-versions/`), `bios/`, `emuls/`, `data/`, `export/`, `themes/`, `tools/`. The root carries `aegisrom-layout.json`.

Write rules: the layout is stored in `aegisrom_db.json` (`layout`). All paths come from `src/core/storage.ts` and `src/core/mediaTarget.ts` ([core-paths.md](core-paths.md)). If the layout gives no folder, nothing is written and the reason is logged; there is no fallback next to the ROM. File operations are disabled until the library root is open. Every file operation shows a plan first (move or copy, replace or keep both); deletes go to the Recycle Bin; the last 20 operations can be undone from `aegisrom_undo.json`. Scanning an SD card or a foreign folder creates a separate database.

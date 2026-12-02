# Мастер первоначальной настройки / First-run setup wizard

Пункт роудмапа 0.5.8. Код: `src/components/SetupWizard.tsx` (мастер, панель прогресса, тур), конвейер `runInitialSetupPipeline` в `src/App.tsx`, тексты на 9 языках в `src/i18n/locales/setup.ts`.

Roadmap item 0.5.8. Code: `src/components/SetupWizard.tsx` (wizard, progress panel, tour), the `runInitialSetupPipeline` pipeline in `src/App.tsx`, strings for all 9 languages in `src/i18n/locales/setup.ts`.

## Когда открывается / When it opens

- При первом запуске, если в `localStorage` нет ключа `aegisrom_setup_v1`.
- Старые установки (есть сохранённые папки в IndexedDB или записи БД в `aegisrom_v0_5_db`) мастер не видят: ключ ставится молча.
- Повторно: кнопка с волшебной палочкой в верхней панели.

- On first launch, when `localStorage` has no `aegisrom_setup_v1` key.
- Existing installs (saved folder handles in IndexedDB or DB records in `aegisrom_v0_5_db`) skip it: the key is set silently.
- Again at any time: the wand button in the top bar.

## Шаги / Steps

1. Язык / language.
2. Тип установки «Клиент» / «Клиент + сервер». Скрыт флагом `SERVER_MODE_AVAILABLE = false` в `SetupWizard.tsx`; когда сервер будет в релизе, поставить `true`. Выбор пишется в `aegisrom_install_mode`. / Installation type, hidden behind `SERVER_MODE_AVAILABLE = false`; flip it when the server ships. Stored in `aegisrom_install_mode`.
3. Режим хранения: «Отдельные папки» или «Единая папка» ([storage-layout.md](storage-layout.md)). Для единой папки шаги 4–5 заменяет один шаг «Корневая папка» со схемой папок консолей: структура создаётся сразу, ромы и библиотека → `roms/`, файл библиотеки → `base/`. / Storage mode: separate folders or single folder; for the single folder steps 4–5 become one "Root folder" step.
4. Папка файла библиотеки (`aegisrom_db.json`) → handle `library_root`. / Library file folder.
5. Хранилище ромов → `scan_root`, `sort_target`, `combine_target`. / ROM storage.
6. Свои ромы (можно пропустить), копировать или переместить → `buffer_source`. Папка, совпадающая с хранилищем, вложенная в него или содержащая его, не принимается. / Own ROMs (optional), copy or move. A folder that equals, sits inside or contains the storage is rejected.
7. Шаблон имени из `FILENAME_CONSTRUCTOR_PRESETS` (можно пропустить). / Naming preset (optional).
8. Сводка → «Собрать библиотеку». / Summary → "Build library".

## Фоновый конвейер / Background pipeline

Использует существующие инструменты, а не новые копии. / Reuses the existing tools.

| Этап / stage | Что вызывает / calls |
|---|---|
| library | `handleUpdateDbState`, создаёт `aegisrom_db.json`, если его нет |
| scanStorage | `scanDirectoryHandleRecursively(storage, 'replace')` |
| scanOwn | `walkBufferDirHandle` + `inspectBufferEntries` (вынесены из Комбайна / extracted from Combain) |
| transfer | `handleRunBufferAutoProcess({ sourceList, targetHandle, moveMode, filenameConfig, carryMedia: true, resume: true })`: раскладка по консолям, переименование, дубли в `_Duplicates_1G1R`, битые в `_BadDumps_Junk`; медиа рома из своей папки → папка медиа назначения; затем BIOS → `bios/` (единая папка) |
| save | пишет `aegisrom_db.json` в папку библиотеки / writes the library file |

Стоп в панели прогресса вызывает общий `handleEmergencyStop`. / Stop calls the shared `handleEmergencyStop`.

`syncScannedRomsIntoDb` теперь читает `dbStateRef`, а не замыкание: иначе этапы одной цепочки затирали бы друг другу записи. / `syncScannedRomsIntoDb` now reads `dbStateRef` instead of a stale closure, so chained stages do not overwrite each other's records.

## Тур / Tour

Шаги в `TOUR_STEPS` (`SetupWizard.tsx`): `{ id, target? }`, где `target` — раздел (`library | tools | builds | env`) и вкладка Инструментов. Тексты: `tour.<id>.title` и `tour.<id>.body` в `setup.ts`. Чтобы добавить раздел (BIOS, хаки), допишите шаг и два ключа во все 9 языков.

Steps live in `TOUR_STEPS`: `{ id, target? }`. Strings: `tour.<id>.title` / `tour.<id>.body` in `setup.ts`. To add a section (BIOS, hacks), add a step and both keys for all 9 languages.

## Ограничения / Limits

- Работает через File System Access API (Edge, Chrome, окно приложения). В браузерах без него мастер показывает только выбор языка. Когда выбор папок переедет в Go (Wails, этап 3), достаточно заменить `handleSetupPickFolder`.
- Ромы, которые уже лежат в хранилище, не переименовываются и не перемещаются: мастер только добавляет их в библиотеку.

- Relies on the File System Access API (Edge, Chrome, the app window). Without it the wizard shows only the language step. When folder picking moves to Go (Wails stage 3), only `handleSetupPickFolder` needs replacing.
- ROMs already in the storage are not renamed or moved; the wizard only adds them to the library.

## Медиа, BIOS и повторный запуск / Media, BIOS and re-runs

Код: `src/utils/setupCarry.ts` (+ тесты), группировка по папке `src/utils/dirGroups.ts`. Проверка целиком: `npx vite --port 5179`, затем `node scripts/setup-wizard-check.cjs 3000 [папка скриншотов]` (OPFS, единая папка, свои ромы с медиа и BIOS, два запуска подряд).

- **Медиа.** Для каждой исходной папки один раз строится индекс `buildLocalConsoleIndex` (images/, marquees/, videos/, Skraper `media/*`, gamelist.xml). Файлы рома копируются в папку медиа назначения (`mediaHomeFor`, в единой папке `media/<путь консоли>`) с именами скраппера: `<имя>-image`, `-thumb`, `-marquee`, `-video`. Для многодисковых имя — папка игры. В режиме «Переместить» медиа копируется, исходники не удаляются.
- **BIOS, темы, эмуляторы.** `planServiceCarry` / `applyServiceCarry`: папки BIOS (`isBiosDirName`) → `bios/`, `themes`/`es-themes` → `themes/`, `emulators`/`emuls` → `emuls/` (со структурой), отдельные известные BIOS-файлы (имя + размер из базы libretro) → `bios/`. Только в единой папке.
- **Уже есть в хранилище.** После скана своей папки ромы сверяются со сканом хранилища (`countLibraryMatches`, `isSameRomContent`: CRC без заголовка и размер, у многодисковых все диски), служебные файлы — по размеру и содержимому. Одинаковые не копируются (у рома докладывается недостающее медиа). Если есть отличающиеся, в панели прогресса один раз спрашивается: «Заменить» / «Не трогать» (по умолчанию) / «Сделать копию» («Имя (2)»). Ответ действует на ромы, медиа (копия для медиа = не трогать) и служебные файлы.
- **Повторный запуск.** На время переноса `streamWriteFileToDir` пропускает файл, если в папке назначения уже есть файл с тем же именем и размером (FS API записывает файл только при `close`, поэтому оборванная копия не выглядит целой). То же для медиа и BIOS. В журнале: «Уже на месте с прошлого запуска…».
- **После последнего файла** (90→99 %): gamelist.xml по папкам `[i/N]`, «Добавление игр в библиотеку», «Поиск обложек в сети». Каждый шаг пишет в журнал время, у каждого предел (gamelist: минута на папку + секунда на 20 ромов; библиотека 10 мин; обложки 3 мин). Не уложился — предупреждение «нет ответа N мин, шаг пропущен» и переход дальше.
- **Причина зависания на 90 % (декабрь 2026).** Папку консоли получали заново на каждый ром (`getDirectoryHandle` → новый объект), а gamelist.xml группировали `Map` по объекту. Получалась группа на каждый ром: gamelist.xml переписывался по разу на ром и каждый раз проверял наличие всех прошлых записей. На 3000 ромах это 1400 перезаписей и 3,5 мин, на 13 400 — часы. Теперь папки кешируются по пути, а группы собираются `groupByDirHandle` (`isSameEntry`).

- **Media.** One `buildLocalConsoleIndex` per source folder; a ROM's files are copied into the destination media home with scraper names (`-image`, `-thumb`, `-marquee`, `-video`); multi-disc games use the game folder name. Move mode copies media and leaves the source media alone.
- **BIOS, themes, emulators.** BIOS folders, `themes`, `emulators` (with structure) and loose known BIOS files → `bios/`, `themes/`, `emuls/`, single-folder mode only.
- **Already in the storage.** Own ROMs are matched against the storage scan (headerless CRC + size, every disc), service files by size and bytes. Identical ones are not copied. If some differ, the progress panel asks once: Replace / Leave as is (default) / Make a copy.
- **Re-run.** During the transfer `streamWriteFileToDir` skips a file already present with the same name and size (FS API commits only on `close`, so a cut copy never looks complete). Same for media and BIOS.
- **After the last file** (90→99 %): per-folder gamelist.xml `[i/N]`, adding to the library, online cover lookup; each logs its time and has a limit, after which it is skipped with a warning.
- **Why it hung at 90 %.** Console folder handles were fetched per ROM (a new object each time) and gamelist.xml was grouped by a `Map` keyed by the object, so it was rewritten once per ROM, each time checking all earlier entries: 1,400 rewrites and 3.5 min on 3,000 ROMs, hours on 13,400. Folders are now cached by path and grouped with `groupByDirHandle` (`isSameEntry`).

## Что перенести из старой базы / What to carry from the old library

RU: после скана своей папки мастер обходит её целиком (все подпапки) и показывает список всего найденного с количеством и размером: ромы, хаки и переводы, патчи, обложки и коробки, скриншоты, логотипы и баннеры, фоны, видео, карты, мануалы, сейвы, читы, BIOS, темы, эмуляторы, прочее. У строк галочки, сверху наборы «Только ромы», «Ромы + медиа», «+ карты и мануалы», «Всё найденное» (по умолчанию). Ромы переносятся всегда.

- Медиа едет с ромом, к имени которого подходит, и кладётся по раскладке проекта (`images/<игра>-map.png`, `manuals/<игра>.pdf` и т. д., см. [skraper-media.md](skraper-media.md)) в media-папку консоли выбранной схемы.
- Хаки и переводы — в `<консоль>/hackroms/`, патчи — в `<консоль>/patch/`, читы — в `<консоль>/cheats/`. Консоль патча и чита определяется по ромам той же папки; если ромов рядом нет, файл не переносится и попадает в журнал.
- Сейвы — рядом с ромом с его новым именем (из папки рома и её подпапок `saves/`, `states/`).
- BIOS, темы, эмуляторы — только в режиме «Единая папка».
- «Прочие файлы» (.nfo, .txt и т. п.) только показываются: в базе для них нет места.
- Патчи, читы, BIOS, темы и эмуляторы копируются и в режиме «Переместить» (исходники не удаляются).

Код: `src/utils/sourceInventory.ts` (обход и виды), `src/utils/setupCarry.ts` (`buildExtraMediaIndex`, `carryExtraMedia`, `carryOneFile`), окно `src/components/SetupCarryPick.tsx`. Проверка: `scripts/carry-pick-check.cjs`.

EN: after scanning the user's folder the wizard walks all of it and lists everything found with count and size; checkboxes and presets ("ROMs only", "ROMs + media", "+ maps and manuals", "Everything found", the default). ROMs are always carried. Media goes with the ROM whose name it matches, in the project layout. Hacks go to `<console>/hackroms/`, patches to `<console>/patch/`, cheats to `<console>/cheats/` (console taken from the ROMs in the same folder; otherwise the file is skipped and logged). Saves go next to the ROM. BIOS, themes and emulators only in the single-folder mode. "Other files" are shown but not carried. Patches, cheats, BIOS, themes and emulators are copied even in move mode.
